import { useEffect, useState, type FormEvent } from 'react';
import { Bookmark, ExternalLink, Search, Trash2 } from 'lucide-react';
import { db, type SavedBookRecord } from '../../core/db/lifehubDb';
import { createId } from '../../core/utils/id';
import { safeExternalHref } from '../../core/security/sanitize';
import { StatusBadge } from '../../shared/components/StatusBadge';
import styles from './LibraryPage.module.css';

interface GutendexBook {
  id: number;
  title: string;
  authors: { name: string }[];
  subjects: string[];
  formats: Record<string, string>;
}

export function BooksTab() {
  const [query, setQuery] = useState('cozy');
  const [results, setResults] = useState<GutendexBook[]>([]);
  const [shelf, setShelf] = useState<SavedBookRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    };
  }, []);

  const handleSearch = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `https://gutendex.com/books/?search=${encodeURIComponent(trimmed)}`,
      );
      if (!res.ok) throw new Error('Book catalog returned an error.');
      const data = (await res.json()) as { results?: GutendexBook[] };
      setResults(Array.isArray(data.results) ? data.results.slice(0, 12) : []);
    } catch {
      setError('Could not reach the free Project Gutenberg catalog right now (needs internet). Your saved bookshelf still works offline.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveBook = async (book: GutendexBook) => {
    const existing = shelf.find((b) => b.gutenbergId === book.id);
    if (existing) return;

    const cover = safeExternalHref(book.formats['image/jpeg'] ?? '') ?? undefined;
    const readUrl =
      safeExternalHref(
        book.formats['text/html'] ??
          book.formats['text/plain; charset=utf-8'] ??
          `https://www.gutenberg.org/ebooks/${book.id}`,
      ) ?? undefined;

    await db.savedBooks.add({
      id: createId(),
      gutenbergId: book.id,
      title: book.title,
      authors: book.authors.map((a) => a.name).slice(0, 3),
      subjects: book.subjects.slice(0, 3),
      ...(cover ? { coverUrl: cover } : {}),
      ...(readUrl ? { readUrl } : {}),
      savedAt: new Date().toISOString(),
    });
    await loadShelf();
  };

  const handleRemoveBook = async (id: string) => {
    await db.savedBooks.delete(id);
    await loadShelf();
  };

  const savedIds = new Set(shelf.map((b) => b.gutenbergId));

  return (
    <div className={styles.stack}>
      <form className={styles.card} onSubmit={(event) => void handleSearch(event)}>
        <h3 className={styles.cardTitle}>Discover Legally Free Books (Project Gutenberg)</h3>
        <p className={styles.hint}>
          Powered by the free, open-source Gutendex catalog (no API key, zero ads). Save favorites
          to your offline bookshelf below.
        </p>
        <div className={styles.buttonRow}>
          <input
            type="search"
            className={styles.input}
            style={{ flex: 1, minWidth: '200px' }}
            placeholder="Search classics, science, fairy tales, Sherlock..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" className={styles.primaryBtn} disabled={loading}>
            <Search size={15} aria-hidden="true" />
            {loading ? 'Searching...' : 'Search Books'}
          </button>
        </div>
        {error && <p className={`${styles.alert} ${styles.alertWarning}`} role="alert">{error}</p>}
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
              const saved = savedIds.has(book.id);

              return (
                <article key={book.id} className={styles.bookCard}>
                  {cover && <img src={cover} alt="" className={styles.bookCover} loading="lazy" />}
                  <div className={styles.bookInfo}>
                    <strong>{book.title}</strong>
                    <span className={styles.hint}>
                      {book.authors.map((a) => a.name).join(', ') || 'Unknown author'}
                    </span>
                    <div className={styles.buttonRow} style={{ marginTop: 'auto' }}>
                      <button
                        type="button"
                        className={saved ? styles.secondaryBtn : styles.primaryBtn}
                        disabled={saved}
                        onClick={() => void handleSaveBook(book)}
                      >
                        <Bookmark size={14} aria-hidden="true" />
                        {saved ? 'Saved' : 'Save'}
                      </button>
                      {readUrl && (
                        <a href={readUrl} target="_blank" rel="noopener noreferrer" className={styles.secondaryBtn}>
                          Read <ExternalLink size={13} aria-hidden="true" />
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
        <strong>My Saved Bookshelf ({shelf.length})</strong>
        {shelf.length === 0 ? (
          <div className={styles.emptyState}>
            <strong>No saved books yet</strong>
            <p>Search above to bookmark legally free classics to your private shelf.</p>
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
                    <StatusBadge tone="brand">Free Classic</StatusBadge>
                  </div>
                  <div className={styles.buttonRow} style={{ marginTop: 'auto' }}>
                    {book.readUrl && (
                      <a href={book.readUrl} target="_blank" rel="noopener noreferrer" className={styles.primaryBtn}>
                        Read <ExternalLink size={13} aria-hidden="true" />
                      </a>
                    )}
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      aria-label={`Remove "${book.title}"`}
                      onClick={() => void handleRemoveBook(book.id)}
                    >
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
