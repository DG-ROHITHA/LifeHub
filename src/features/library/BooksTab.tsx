import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  HardDrive,
  Search,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { db, type SavedBookRecord } from '../../core/db/lifehubDb';
import { createId } from '../../core/utils/id';
import { safeExternalHref } from '../../core/security/sanitize';
import { formatBytes } from '../../core/validation/fileValidation';
import { StatusBadge } from '../../shared/components/StatusBadge';
import {
  estimateTextBytes,
  paginateBookText,
  trimGutenbergBoilerplate,
} from './bookReaderUtils';
import styles from './LibraryPage.module.css';

interface GutendexBook {
  id: number;
  title: string;
  authors: { name: string }[];
  subjects: string[];
  formats: Record<string, string>;
}

const AUTO_FREE_KEY = 'lifehub.books.autoFreeOnFinish';

function readAutoFree(): boolean {
  try {
    return window.localStorage.getItem(AUTO_FREE_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function BooksTab() {
  const [query, setQuery] = useState('cozy');
  const [results, setResults] = useState<GutendexBook[]>([]);
  const [shelf, setShelf] = useState<SavedBookRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [autoFree, setAutoFree] = useState<boolean>(readAutoFree);

  // Built-in paginated offline reader state
  const [readingBook, setReadingBook] = useState<SavedBookRecord | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [fontSize, setFontSize] = useState(16);
  const [speaking, setSpeaking] = useState(false);

  const loadShelf = async () => {
    const rows = await db.savedBooks.orderBy('savedAt').reverse().toArray();
    setShelf(rows);
  };

  useEffect(() => {
    let cancelled = false;
    db.savedBooks
      .orderBy('savedAt')
      .reverse()
      .toArray()
      .then((rows) => {
        if (!cancelled) setShelf(rows);
      })
      .catch(() => {
        if (!cancelled) setError('Could not load saved bookshelf.');
      });
    return () => {
      cancelled = true;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const totalOfflineBytes = useMemo(
    () => shelf.reduce((sum, b) => sum + (b.textBytes ?? 0), 0),
    [shelf],
  );

  const pages = useMemo(
    () => (readingBook?.textContent ? paginateBookText(readingBook.textContent) : []),
    [readingBook],
  );

  const stopSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

  const handleToggleAutoFree = (next: boolean) => {
    setAutoFree(next);
    try {
      window.localStorage.setItem(AUTO_FREE_KEY, String(next));
    } catch {
      // Ignore storage errors
    }
  };

  const handleSearch = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;

    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(
        `https://gutendex.com/books/?search=${encodeURIComponent(trimmed)}`,
      );
      if (!res.ok) throw new Error('Book catalog returned an error.');
      const data = (await res.json()) as { results?: GutendexBook[] };
      setResults(Array.isArray(data.results) ? data.results.slice(0, 12) : []);
    } catch {
      setError('Could not reach the free Project Gutenberg catalog right now (needs internet). Your downloaded books still work offline.');
    } finally {
      setLoading(false);
    }
  };

  const buildBookRecord = (book: GutendexBook): SavedBookRecord => {
    const cover = safeExternalHref(book.formats['image/jpeg'] ?? '') ?? undefined;
    const readUrl =
      safeExternalHref(
        book.formats['text/html'] ??
          book.formats['text/plain; charset=utf-8'] ??
          `https://www.gutenberg.org/ebooks/${book.id}`,
      ) ?? undefined;
    const textUrl =
      safeExternalHref(
        book.formats['text/plain; charset=utf-8'] ??
          book.formats['text/plain; charset=us-ascii'] ??
          book.formats['text/plain'] ??
          '',
      ) ?? undefined;

    return {
      id: createId(),
      gutenbergId: book.id,
      title: book.title,
      authors: book.authors.map((a) => a.name).slice(0, 3),
      subjects: book.subjects.slice(0, 3),
      ...(cover ? { coverUrl: cover } : {}),
      ...(readUrl ? { readUrl } : {}),
      ...(textUrl ? { textUrl } : {}),
      currentPage: 0,
      finished: false,
      savedAt: new Date().toISOString(),
    };
  };

  const handleSaveBook = async (book: GutendexBook) => {
    const existing = shelf.find((b) => b.gutenbergId === book.id);
    if (existing) return existing;
    const record = buildBookRecord(book);
    await db.savedBooks.add(record);
    await loadShelf();
    return record;
  };

  const handleDownloadOffline = async (target: SavedBookRecord) => {
    setError(null);
    setNotice(null);
    setDownloadingId(target.gutenbergId);

    // Note: Gutenberg mirrors sometimes block direct browser CORS; we try cleanly
    // and fall back to an honest message with the safe online reading link.
    const candidateUrls = [
      target.textUrl,
      `https://www.gutenberg.org/cache/epub/${target.gutenbergId}/pg${target.gutenbergId}.txt`,
    ].filter((u): u is string => Boolean(u));

    let downloadedText: string | null = null;
    for (const url of candidateUrls) {
      try {
        const res = await fetch(url);
        if (res.ok) {
          const raw = await res.text();
          if (raw.length > 100) {
            downloadedText = trimGutenbergBoilerplate(raw);
            break;
          }
        }
      } catch {
        // Try next mirror URL
      }
    }

    setDownloadingId(null);

    if (!downloadedText) {
      setError(
        `Your browser blocked direct download for "${target.title}" (CORS rule on Gutenberg's server). You can tap "Read Online" right now — or paste/drop the text file into Read Later / Reader for 100% offline reading! (Works directly on the Android APK too.)`,
      );
      return;
    }

    const bytes = estimateTextBytes(downloadedText);
    await db.savedBooks.update(target.id, {
      textContent: downloadedText,
      textBytes: bytes,
      currentPage: target.currentPage ?? 0,
    });
    await loadShelf();
    setNotice(`Downloaded "${target.title}" (${formatBytes(bytes)}) for offline reading!`);
  };

  const handleOpenReader = (book: SavedBookRecord) => {
    stopSpeech();
    setReadingBook(book);
    setPageIndex(book.currentPage ?? 0);
  };

  const handlePageChange = async (nextPage: number) => {
    stopSpeech();
    const clamped = Math.max(0, Math.min(pages.length - 1, nextPage));
    setPageIndex(clamped);
    if (readingBook) {
      await db.savedBooks.update(readingBook.id, { currentPage: clamped });
      setReadingBook({ ...readingBook, currentPage: clamped });
    }
  };

  const handleFreeBookSpace = async (book: SavedBookRecord) => {
    stopSpeech();
    await db.savedBooks.update(book.id, {
      textContent: undefined,
      textBytes: 0,
      currentPage: 0,
    });
    if (readingBook?.id === book.id) {
      setReadingBook(null);
    }
    await loadShelf();
    setNotice(`Freed ${formatBytes(book.textBytes ?? 0)} from "${book.title}". Your bookmark stayed on your shelf.`);
  };

  const handleMarkFinished = async (book: SavedBookRecord) => {
    stopSpeech();
    if (autoFree && book.textContent) {
      await db.savedBooks.update(book.id, {
        finished: true,
        textContent: undefined,
        textBytes: 0,
        currentPage: 0,
      });
      if (readingBook?.id === book.id) setReadingBook(null);
      setNotice(
        `Finished "${book.title}"! Automatically freed ${formatBytes(book.textBytes ?? 0)} of offline storage.`,
      );
    } else {
      await db.savedBooks.update(book.id, { finished: !book.finished });
    }
    await loadShelf();
  };

  const handleRemoveBook = async (id: string) => {
    if (readingBook?.id === id) {
      stopSpeech();
      setReadingBook(null);
    }
    await db.savedBooks.delete(id);
    await loadShelf();
  };

  const handleToggleSpeak = () => {
    const currentText = pages[pageIndex];
    if (!currentText || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speaking) {
      stopSpeech();
      return;
    }
    stopSpeech();
    const utterance = new SpeechSynthesisUtterance(currentText);
    utterance.rate = 0.96;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const savedByGutenbergId = new Map(shelf.map((b) => [b.gutenbergId, b]));

  return (
    <div className={styles.stack}>
      {readingBook && readingBook.textContent && (
        <article className={styles.readerBox} aria-label="Offline book reader">
          <div className={styles.buttonRow} style={{ justifyContent: 'space-between' }}>
            <div>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>{readingBook.title}</h3>
              <span className={styles.hint}>{readingBook.authors.join(', ')}</span>
            </div>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => {
                stopSpeech();
                setReadingBook(null);
              }}
            >
              <X size={15} aria-hidden="true" />
              Close
            </button>
          </div>

          <div className={styles.buttonRow} style={{ justifyContent: 'space-between' }}>
            <div className={styles.buttonRow}>
              <button type="button" className={styles.secondaryBtn} disabled={pageIndex <= 0} onClick={() => void handlePageChange(pageIndex - 1)}>
                <ChevronLeft size={15} aria-hidden="true" />
                Prev
              </button>
              <span className={styles.hint}>
                Page {pageIndex + 1} / {pages.length}
              </span>
              <button type="button" className={styles.secondaryBtn} disabled={pageIndex >= pages.length - 1} onClick={() => void handlePageChange(pageIndex + 1)}>
                Next
                <ChevronRight size={15} aria-hidden="true" />
              </button>
            </div>

            <div className={styles.buttonRow}>
              <button type="button" className={styles.secondaryBtn} style={{ padding: '0.3rem 0.6rem' }} onClick={() => setFontSize((s) => Math.max(13, s - 2))}>A-</button>
              <button type="button" className={styles.secondaryBtn} style={{ padding: '0.3rem 0.6rem' }} onClick={() => setFontSize((s) => Math.min(24, s + 2))}>A+</button>
              <button type="button" className={styles.primaryBtn} onClick={handleToggleSpeak}>
                {speaking ? <Square size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
                {speaking ? 'Stop' : 'Listen'}
              </button>
              <button type="button" className={styles.secondaryBtn} onClick={() => void handleMarkFinished(readingBook)}>
                <Check size={14} aria-hidden="true" />
                Finish &amp; Free Space
              </button>
            </div>
          </div>

          <div className={styles.readerContent} style={{ fontSize: `${fontSize}px` }}>
            {pages[pageIndex]}
          </div>
        </article>
      )}

      <form className={styles.card} onSubmit={(event) => void handleSearch(event)}>
        <div className={styles.buttonRow} style={{ justifyContent: 'space-between' }}>
          <h3 className={styles.cardTitle}>Legally Free Books &amp; Offline Reader</h3>
          <StatusBadge tone="info">
            <HardDrive size={12} aria-hidden="true" />
            Offline used: {formatBytes(totalOfflineBytes)}
          </StatusBadge>
        </div>
        <p className={styles.hint}>
          Full plain-text books are tiny (a 300-page novel is usually under <strong>0.6 MB</strong>).
          When you finish a book, LifeHub can automatically clear the downloaded text to free up
          space while keeping your shelf bookmark.
        </p>

        <label className={styles.hint} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={autoFree}
            onChange={(e) => handleToggleAutoFree(e.target.checked)}
          />
          Automatically free offline book text when I mark a book Finished
        </label>

        <div className={styles.buttonRow}>
          <input
            type="search"
            className={styles.input}
            style={{ flex: 1, minWidth: '200px' }}
            placeholder="Search classics, science, Sherlock, Alice, philosophy..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" className={styles.primaryBtn} disabled={loading}>
            <Search size={15} aria-hidden="true" />
            {loading ? 'Searching...' : 'Search Books'}
          </button>
        </div>

        {error && <p className={`${styles.alert} ${styles.alertWarning}`} role="alert">{error}</p>}
        {notice && <p className={`${styles.alert}`} style={{ backgroundColor: 'var(--color-success-soft)', color: 'var(--color-success)' }} role="status">{notice}</p>}
      </form>

      {results.length > 0 && (
        <section className={styles.stack} aria-label="Search results">
          <strong>Search Results ({results.length})</strong>
          <div className={styles.grid}>
            {results.map((book) => {
              const cover = safeExternalHref(book.formats['image/jpeg'] ?? '');
              const readUrl = safeExternalHref(
                book.formats['text/html'] ?? `https://www.gutenberg.org/ebooks/${book.id}`,
              );
              const saved = savedByGutenbergId.get(book.id);

              return (
                <article key={book.id} className={styles.bookCard}>
                  {cover && <img src={cover} alt="" className={styles.bookCover} loading="lazy" />}
                  <div className={styles.bookInfo}>
                    <strong>{book.title}</strong>
                    <span className={styles.hint}>
                      {book.authors.map((a) => a.name).join(', ') || 'Unknown author'}
                    </span>
                    <div className={styles.buttonRow} style={{ marginTop: 'auto' }}>
                      {saved?.textContent ? (
                        <button type="button" className={styles.primaryBtn} onClick={() => handleOpenReader(saved)}>
                          <BookOpen size={14} aria-hidden="true" />
                          Read Offline
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={styles.primaryBtn}
                          disabled={downloadingId === book.id}
                          onClick={() => {
                            void (async () => {
                              const rec = saved ?? (await handleSaveBook(book));
                              await handleDownloadOffline(rec);
                            })();
                          }}
                        >
                          <Download size={14} aria-hidden="true" />
                          {downloadingId === book.id ? 'Saving...' : 'Download'}
                        </button>
                      )}
                      {!saved && (
                        <button type="button" className={styles.secondaryBtn} onClick={() => void handleSaveBook(book)}>
                          <Bookmark size={14} aria-hidden="true" />
                          Shelf
                        </button>
                      )}
                      {readUrl && (
                        <a href={readUrl} target="_blank" rel="noopener noreferrer" className={styles.secondaryBtn}>
                          Read Online <ExternalLink size={13} aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <section className={styles.stack} aria-label="My bookshelf">
        <strong>My Bookshelf ({shelf.length})</strong>
        {shelf.length === 0 ? (
          <div className={styles.emptyState}>
            <strong>Your shelf is empty</strong>
            <p>Search free classics above to save or download them for calm offline reading.</p>
          </div>
        ) : (
          <div className={styles.grid}>
            {shelf.map((book) => (
              <article key={book.id} className={styles.bookCard}>
                {book.coverUrl && <img src={book.coverUrl} alt="" className={styles.bookCover} loading="lazy" />}
                <div className={styles.bookInfo}>
                  <strong>{book.title}</strong>
                  <span className={styles.hint}>{book.authors.join(', ') || 'Unknown author'}</span>
                  <div className={styles.metaRow}>
                    {book.textContent ? (
                      <StatusBadge tone="success">{formatBytes(book.textBytes ?? 0)} offline</StatusBadge>
                    ) : (
                      <StatusBadge tone="neutral">Bookmark only</StatusBadge>
                    )}
                    {book.finished && <StatusBadge tone="brand">Finished</StatusBadge>}
                  </div>
                  <div className={styles.buttonRow} style={{ marginTop: 'auto' }}>
                    {book.textContent ? (
                      <>
                        <button type="button" className={styles.primaryBtn} onClick={() => handleOpenReader(book)}>
                          <BookOpen size={14} aria-hidden="true" />
                          Read
                        </button>
                        <button type="button" className={styles.secondaryBtn} onClick={() => void handleMarkFinished(book)}>
                          <Check size={14} aria-hidden="true" />
                          Finish
                        </button>
                        <button type="button" className={styles.secondaryBtn} onClick={() => void handleFreeBookSpace(book)}>
                          Free Space
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        disabled={downloadingId === book.gutenbergId}
                        onClick={() => void handleDownloadOffline(book)}
                      >
                        <Download size={14} aria-hidden="true" />
                        {downloadingId === book.gutenbergId ? 'Saving...' : 'Download'}
                      </button>
                    )}
                    {book.readUrl && (
                      <a href={book.readUrl} target="_blank" rel="noopener noreferrer" className={styles.secondaryBtn}>
                        <ExternalLink size={13} aria-hidden="true" />
                      </a>
                    )}
                    <button type="button" className={styles.secondaryBtn} aria-label={`Remove "${book.title}"`} onClick={() => void handleRemoveBook(book.id)}>
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
