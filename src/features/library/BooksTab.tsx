import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  HardDrive,
  Quote,
  Search,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { db, type BookQuote, type SavedBookRecord } from '../../core/db/lifehubDb';
import { createId } from '../../core/utils/id';
import { safeExternalHref } from '../../core/security/sanitize';
import { formatBytes, sanitizeFileName, validateFile } from '../../core/validation/fileValidation';
import { StatusBadge } from '../../shared/components/StatusBadge';
import {
  estimateTextBytes,
  paginateBookText,
  trimGutenbergBoilerplate,
} from './bookReaderUtils';
import styles from './LibraryPage.module.css';

interface BookSearchItem {
  id: string;
  gutenbergId: number;
  title: string;
  authors: string[];
  subjects: string[];
  coverUrl?: string;
  readUrl?: string;
  textUrl?: string;
  sourceLabel: string;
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
  const uploadRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<BookSearchItem[]>([]);
  const [shelf, setShelf] = useState<SavedBookRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [importingBook, setImportingBook] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [autoFree, setAutoFree] = useState<boolean>(readAutoFree);

  // Built-in paginated offline reader state
  const [readingBook, setReadingBook] = useState<SavedBookRecord | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [fontSize, setFontSize] = useState(17);
  const [serifFont, setSerifFont] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [quoteDraft, setQuoteDraft] = useState('');
  const [showQuotesPanel, setShowQuotesPanel] = useState(false);

  const loadShelf = useCallback(async () => {
    const rows = await db.savedBooks.orderBy('savedAt').reverse().toArray();
    setShelf(rows);
  }, []);

  const searchCatalog = useCallback(async (searchTerm: string) => {
    setLoading(true);
    setError(null);
    setNotice(null);

    const trimmed = searchTerm.trim();
    const gutendexUrl = trimmed
      ? `https://gutendex.com/books/?search=${encodeURIComponent(trimmed)}`
      : 'https://gutendex.com/books/?sort=popular';

    try {
      const res = await fetch(gutendexUrl);
      if (res.ok) {
        const data = (await res.json()) as {
          results?: Array<{
            id: number;
            title: string;
            authors: { name: string }[];
            subjects: string[];
            formats: Record<string, string>;
          }>;
        };
        const items: BookSearchItem[] = (data.results ?? []).slice(0, 12).map((b) => ({
          id: `gut-${b.id}`,
          gutenbergId: b.id,
          title: b.title,
          authors: b.authors.map((a) => a.name).slice(0, 3),
          subjects: b.subjects.slice(0, 3),
          coverUrl: safeExternalHref(b.formats['image/jpeg'] ?? '') ?? undefined,
          readUrl:
            safeExternalHref(
              b.formats['text/html'] ??
                b.formats['text/plain; charset=utf-8'] ??
                `https://www.gutenberg.org/ebooks/${b.id}`,
            ) ?? undefined,
          textUrl:
            safeExternalHref(
              b.formats['text/plain; charset=utf-8'] ??
                b.formats['text/plain; charset=us-ascii'] ??
                b.formats['text/plain'] ??
                '',
            ) ?? undefined,
          sourceLabel: 'Project Gutenberg',
        }));

        if (items.length > 0) {
          setResults(items);
          setLoading(false);
          return;
        }
      }
    } catch {
      // Fall through to Open Library fallback
    }

    try {
      const olQuery = trimmed || 'classic literature';
      const res = await fetch(
        `https://openlibrary.org/search.json?q=${encodeURIComponent(olQuery)}&limit=12`,
      );
      if (!res.ok) throw new Error('Open Library failed');
      const data = (await res.json()) as {
        docs?: Array<{
          key: string;
          title: string;
          author_name?: string[];
          cover_i?: number;
        }>;
      };
      const items: BookSearchItem[] = (data.docs ?? []).map((doc, idx) => ({
        id: `ol-${doc.key || idx}`,
        gutenbergId: 0,
        title: doc.title,
        authors: (doc.author_name ?? []).slice(0, 2),
        subjects: [],
        coverUrl: doc.cover_i
          ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
          : undefined,
        readUrl: safeExternalHref(`https://openlibrary.org${doc.key}`) ?? undefined,
        sourceLabel: 'Open Library',
      }));
      setResults(items);
      if (items.length === 0) {
        setError('No books matched that search. Try a broader title or author.');
      }
    } catch {
      setError('Could not reach online catalogs (check internet). Your uploaded & downloaded books work 100% offline!');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadShelf();
    void searchCatalog('');
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [loadShelf, searchCatalog]);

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

  const handleUploadBook = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError(null);
    setNotice(null);

    const check = validateFile(file, {
      allowedExtensions: ['.pdf', '.txt', '.md'],
      maxBytes: 40 * 1024 * 1024,
    });
    if (!check.valid) {
      setError(check.error ?? 'Unsupported book file. Upload a PDF, TXT, or MD file.');
      return;
    }

    setImportingBook(true);
    try {
      let extractedText = '';
      if (check.extension === '.pdf') {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
        const buffer = await file.arrayBuffer();
        const doc = await pdfjs.getDocument({ data: buffer }).promise;
        const maxPages = Math.min(doc.numPages, 400);
        const chunks: string[] = [];
        for (let p = 1; p <= maxPages; p += 1) {
          const page = await doc.getPage(p);
          const tc = await page.getTextContent();
          const line = (tc.items as Array<{ str?: string; hasEOL?: boolean }>)
            .map((it) => (it.str ?? '') + (it.hasEOL ? '\n' : ' '))
            .join('');
          if (line.trim()) chunks.push(line.trim());
        }
        await (doc as unknown as { destroy?: () => Promise<void> }).destroy?.();
        extractedText = trimGutenbergBoilerplate(chunks.join('\n\n'));
      } else {
        extractedText = trimGutenbergBoilerplate(await file.text());
      }

      if (!extractedText) {
        setError(
          'This PDF appears to be scanned images with no selectable text. Open it in Doc Reader instead!',
        );
        return;
      }

      const cleanTitle = sanitizeFileName(file.name).replace(/\.(pdf|txt|md)$/i, '');
      const bytes = estimateTextBytes(extractedText);
      const record: SavedBookRecord = {
        id: createId(),
        gutenbergId: 0,
        title: cleanTitle,
        authors: ['Personal Upload'],
        subjects: ['My Library'],
        textContent: extractedText,
        textBytes: bytes,
        currentPage: 0,
        bookmarks: [],
        quotes: [],
        finished: false,
        savedAt: new Date().toISOString(),
      };

      await db.savedBooks.add(record);
      await loadShelf();
      setNotice(`Imported "${cleanTitle}" (${formatBytes(bytes)}) — ready for offline reading!`);
      setReadingBook(record);
      setPageIndex(0);
    } catch {
      setError('Could not import this book file. Make sure the PDF is not password-protected.');
    } finally {
      setImportingBook(false);
    }
  };

  const handleSearch = (event: FormEvent) => {
    event.preventDefault();
    void searchCatalog(query);
  };

  const handleSaveBook = async (book: BookSearchItem): Promise<SavedBookRecord> => {
    const existing = shelf.find(
      (b) => (book.gutenbergId > 0 && b.gutenbergId === book.gutenbergId) || b.title === book.title,
    );
    if (existing) return existing;

    const record: SavedBookRecord = {
      id: createId(),
      gutenbergId: book.gutenbergId,
      title: book.title,
      authors: book.authors,
      subjects: book.subjects,
      ...(book.coverUrl ? { coverUrl: book.coverUrl } : {}),
      ...(book.readUrl ? { readUrl: book.readUrl } : {}),
      ...(book.textUrl ? { textUrl: book.textUrl } : {}),
      currentPage: 0,
      bookmarks: [],
      quotes: [],
      finished: false,
      savedAt: new Date().toISOString(),
    };
    await db.savedBooks.add(record);
    await loadShelf();
    return record;
  };

  const handleDownloadOffline = async (target: SavedBookRecord) => {
    if (target.gutenbergId <= 0) {
      setNotice(`"${target.title}" is an Open Library entry — tap Open to view it online.`);
      return;
    }

    setError(null);
    setNotice(null);
    setDownloadingId(target.gutenbergId);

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
      setError(`Direct download failed for "${target.title}". Tap Open to view it in your browser.`);
      return;
    }

    const bytes = estimateTextBytes(downloadedText);
    const updated: SavedBookRecord = {
      ...target,
      textContent: downloadedText,
      textBytes: bytes,
      currentPage: target.currentPage ?? 0,
    };
    await db.savedBooks.update(target.id, {
      textContent: downloadedText,
      textBytes: bytes,
      currentPage: target.currentPage ?? 0,
    });
    await loadShelf();
    setNotice(`Downloaded "${target.title}" (${formatBytes(bytes)}) — opening reader!`);
    setReadingBook(updated);
    setPageIndex(updated.currentPage ?? 0);
  };

  const handleOpenReader = (book: SavedBookRecord) => {
    stopSpeech();
    setShowQuotesPanel(false);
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

  const handleToggleBookmark = async () => {
    if (!readingBook) return;
    const current = readingBook.bookmarks ?? [];
    const next = current.includes(pageIndex)
      ? current.filter((p) => p !== pageIndex)
      : [...current, pageIndex].sort((a, b) => a - b);

    await db.savedBooks.update(readingBook.id, { bookmarks: next });
    setReadingBook({ ...readingBook, bookmarks: next });
    await loadShelf();
  };

  const handleSaveQuote = async (event: FormEvent) => {
    event.preventDefault();
    if (!readingBook) return;
    const text = quoteDraft.trim();
    if (!text) return;

    const newQuote: BookQuote = {
      id: createId(),
      page: pageIndex + 1,
      text,
      createdAt: new Date().toISOString(),
    };
    const nextQuotes = [newQuote, ...(readingBook.quotes ?? [])];
    await db.savedBooks.update(readingBook.id, { quotes: nextQuotes });
    setReadingBook({ ...readingBook, quotes: nextQuotes });
    setQuoteDraft('');
    await loadShelf();
  };

  const handleDeleteQuote = async (quoteId: string) => {
    if (!readingBook) return;
    const nextQuotes = (readingBook.quotes ?? []).filter((q) => q.id !== quoteId);
    await db.savedBooks.update(readingBook.id, { quotes: nextQuotes });
    setReadingBook({ ...readingBook, quotes: nextQuotes });
    await loadShelf();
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
    setNotice(`Freed ${formatBytes(book.textBytes ?? 0)} from "${book.title}".`);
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
        `Finished "${book.title}"! Automatically freed ${formatBytes(book.textBytes ?? 0)}.`,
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

  const savedByTitle = new Map(shelf.map((b) => [b.title, b]));
  const progressPct = pages.length > 0 ? Math.round(((pageIndex + 1) / pages.length) * 100) : 0;
  const isBookmarked = readingBook ? (readingBook.bookmarks ?? []).includes(pageIndex) : false;

  return (
    <div className={styles.stack}>
      {readingBook && readingBook.textContent && (
        <article className={styles.readerBox} aria-label="Offline book reader">
          <div className={styles.buttonRow} style={{ justifyContent: 'space-between' }}>
            <div>
              <h3 style={{ fontSize: '1.22rem', fontWeight: 700 }}>{readingBook.title}</h3>
              <span className={styles.hint}>
                {readingBook.authors.join(', ')} · {progressPct}% read
              </span>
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

          <div
            style={{
              height: '6px',
              borderRadius: '999px',
              backgroundColor: 'var(--color-surface-muted)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${progressPct}%`,
                height: '100%',
                backgroundColor: 'var(--color-brand)',
              }}
            />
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
              <button
                type="button"
                className={isBookmarked ? styles.primaryBtn : styles.secondaryBtn}
                onClick={() => void handleToggleBookmark()}
              >
                <Bookmark size={14} aria-hidden="true" />
                {isBookmarked ? 'Bookmarked' : 'Bookmark'}
              </button>
              <button
                type="button"
                className={showQuotesPanel ? styles.primaryBtn : styles.secondaryBtn}
                onClick={() => setShowQuotesPanel((s) => !s)}
              >
                <Quote size={14} aria-hidden="true" />
                Quotes ({(readingBook.quotes ?? []).length})
              </button>
              <button type="button" className={styles.secondaryBtn} style={{ padding: '0.3rem 0.6rem' }} onClick={() => setSerifFont((s) => !s)}>
                {serifFont ? 'Sans' : 'Serif'}
              </button>
              <button type="button" className={styles.secondaryBtn} style={{ padding: '0.3rem 0.6rem' }} onClick={() => setFontSize((s) => Math.max(14, s - 2))}>A-</button>
              <button type="button" className={styles.secondaryBtn} style={{ padding: '0.3rem 0.6rem' }} onClick={() => setFontSize((s) => Math.min(24, s + 2))}>A+</button>
              <button type="button" className={styles.primaryBtn} onClick={handleToggleSpeak}>
                {speaking ? <Square size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
                {speaking ? 'Stop' : 'Listen'}
              </button>
              <button type="button" className={styles.secondaryBtn} onClick={() => void handleMarkFinished(readingBook)}>
                <Check size={14} aria-hidden="true" />
                Finish &amp; Free
              </button>
            </div>
          </div>

          {(readingBook.bookmarks ?? []).length > 0 && (
            <div className={styles.buttonRow}>
              <span className={styles.hint}>Bookmarks:</span>
              {(readingBook.bookmarks ?? []).map((bmPage) => (
                <button
                  key={bmPage}
                  type="button"
                  className={styles.secondaryBtn}
                  style={{ padding: '0.2rem 0.55rem', fontSize: '0.78rem' }}
                  onClick={() => void handlePageChange(bmPage)}
                >
                  p.{bmPage + 1}
                </button>
              ))}
            </div>
          )}

          {showQuotesPanel && (
            <div className={styles.card} style={{ padding: 'var(--space-4)' }}>
              <strong>Save a Quote or Note from Page {pageIndex + 1}</strong>
              <form className={styles.buttonRow} onSubmit={(e) => void handleSaveQuote(e)}>
                <input
                  type="text"
                  className={styles.input}
                  style={{ flex: 1, minWidth: '180px' }}
                  placeholder="Paste or type a favorite line from this page..."
                  value={quoteDraft}
                  onChange={(e) => setQuoteDraft(e.target.value)}
                />
                <button type="submit" className={styles.primaryBtn}>
                  Save Quote
                </button>
              </form>

              {(readingBook.quotes ?? []).length > 0 && (
                <div className={styles.stack}>
                  {(readingBook.quotes ?? []).map((q) => (
                    <div
                      key={q.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.5rem',
                        padding: '0.5rem 0.75rem',
                        borderLeft: '3px solid var(--color-brand)',
                        backgroundColor: 'var(--color-surface)',
                        borderRadius: '6px',
                      }}
                    >
                      <div>
                        <p style={{ fontStyle: 'italic', fontSize: '0.9rem' }}>&ldquo;{q.text}&rdquo;</p>
                        <button
                          type="button"
                          className={styles.hint}
                          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', textDecoration: 'underline' }}
                          onClick={() => void handlePageChange(q.page - 1)}
                        >
                          Jump to Page {q.page}
                        </button>
                      </div>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        style={{ padding: '0.25rem 0.45rem' }}
                        onClick={() => void handleDeleteQuote(q.id)}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div
            className={styles.readerContent}
            style={{
              fontSize: `${fontSize}px`,
              fontFamily: serifFont ? 'Georgia, "Times New Roman", serif' : 'var(--font-sans)',
              lineHeight: 1.85,
              padding: '0.5rem 0',
            }}
          >
            {pages[pageIndex]?.split('\n\n').map((para, i) => (
              <p key={i} style={{ marginBottom: '1.1rem' }}>
                {para}
              </p>
            ))}
          </div>
        </article>
      )}

      <form className={styles.card} onSubmit={handleSearch}>
        <div className={styles.buttonRow} style={{ justifyContent: 'space-between' }}>
          <h3 className={styles.cardTitle}>Books &amp; Offline E-Reader</h3>
          <StatusBadge tone="info">
            <HardDrive size={12} aria-hidden="true" />
            Offline: {formatBytes(totalOfflineBytes)}
          </StatusBadge>
        </div>

        <div className={styles.buttonRow}>
          <button
            type="button"
            className={styles.primaryBtn}
            disabled={importingBook}
            onClick={() => uploadRef.current?.click()}
          >
            <Upload size={15} aria-hidden="true" />
            {importingBook ? 'Importing Book...' : 'Upload PDF / TXT Book'}
          </button>
          <input
            ref={uploadRef}
            type="file"
            accept=".pdf,.txt,.md"
            style={{ display: 'none' }}
            onChange={(e) => void handleUploadBook(e)}
          />
          <label className={styles.hint} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={autoFree}
              onChange={(e) => handleToggleAutoFree(e.target.checked)}
            />
            Auto-free space on Finish
          </label>
        </div>

        <div className={styles.buttonRow}>
          <input
            type="search"
            className={styles.input}
            style={{ flex: 1, minWidth: '200px' }}
            placeholder="Search online classics (e.g. Sherlock, physics, Austen)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" className={styles.secondaryBtn} disabled={loading}>
            <Search size={15} aria-hidden="true" />
            {loading ? 'Searching...' : 'Search'}
          </button>
        </div>

        {error && <p className={`${styles.alert} ${styles.alertWarning}`} role="alert">{error}</p>}
        {notice && <p className={styles.alert} style={{ backgroundColor: 'var(--color-success-soft)', color: 'var(--color-success)' }} role="status">{notice}</p>}
      </form>

      <section className={styles.stack} aria-label="My bookshelf">
        <strong>My Bookshelf ({shelf.length})</strong>
        {shelf.length === 0 ? (
          <div className={styles.emptyState}>
            <strong>No books on your shelf yet</strong>
            <p>Upload your own PDF/TXT book above, or download a classic below for offline reading with bookmarks &amp; quotes.</p>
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
                      <StatusBadge tone="neutral">Bookmark</StatusBadge>
                    )}
                    {(book.quotes ?? []).length > 0 && (
                      <StatusBadge tone="info">{(book.quotes ?? []).length} quotes</StatusBadge>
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
                          Free
                        </button>
                      </>
                    ) : book.gutenbergId > 0 ? (
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        disabled={downloadingId === book.gutenbergId}
                        onClick={() => void handleDownloadOffline(book)}
                      >
                        <Download size={14} aria-hidden="true" />
                        Download
                      </button>
                    ) : null}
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

      {results.length > 0 && (
        <section className={styles.stack} aria-label="Book catalog">
          <strong>{query.trim() ? `Results (${results.length})` : 'Popular Free Classics'}</strong>
          <div className={styles.grid}>
            {results.map((book) => {
              const saved = savedByTitle.get(book.title);
              return (
                <article key={book.id} className={styles.bookCard}>
                  {book.coverUrl && <img src={book.coverUrl} alt="" className={styles.bookCover} loading="lazy" />}
                  <div className={styles.bookInfo}>
                    <strong>{book.title}</strong>
                    <span className={styles.hint}>
                      {book.authors.join(', ') || 'Unknown author'}
                    </span>
                    <div className={styles.metaRow}>
                      <StatusBadge tone="neutral">{book.sourceLabel}</StatusBadge>
                    </div>
                    <div className={styles.buttonRow} style={{ marginTop: 'auto' }}>
                      {saved?.textContent ? (
                        <button type="button" className={styles.primaryBtn} onClick={() => handleOpenReader(saved)}>
                          <BookOpen size={14} aria-hidden="true" />
                          Read Offline
                        </button>
                      ) : book.gutenbergId > 0 ? (
                        <button
                          type="button"
                          className={styles.primaryBtn}
                          disabled={downloadingId === book.gutenbergId}
                          onClick={() => {
                            void (async () => {
                              const rec = saved ?? (await handleSaveBook(book));
                              await handleDownloadOffline(rec);
                            })();
                          }}
                        >
                          <Download size={14} aria-hidden="true" />
                          {downloadingId === book.gutenbergId ? 'Saving...' : 'Download'}
                        </button>
                      ) : (
                        <button type="button" className={styles.secondaryBtn} onClick={() => void handleSaveBook(book)}>
                          <Bookmark size={14} aria-hidden="true" />
                          Save
                        </button>
                      )}
                      {book.readUrl && (
                        <a href={book.readUrl} target="_blank" rel="noopener noreferrer" className={styles.secondaryBtn}>
                          Open <ExternalLink size={13} aria-hidden="true" />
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
    </div>
  );
}
