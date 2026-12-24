import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Check,
  ExternalLink,
  Plus,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { db, type SavedArticleRecord } from '../../core/db/lifehubDb';
import { createId } from '../../core/utils/id';
import { safeExternalHref } from '../../core/security/sanitize';
import { StatusBadge } from '../../shared/components/StatusBadge';
import { estimateReadingMinutes } from './libraryUtils';
import styles from './LibraryPage.module.css';

export function ReadLaterTab() {
  const [articles, setArticles] = useState<SavedArticleRecord[]>([]);
  const [filter, setFilter] = useState<'unread' | 'read' | 'all'>('unread');
  const [search, setSearch] = useState('');
  const [reading, setReading] = useState<SavedArticleRecord | null>(null);
  const [fontSize, setFontSize] = useState(16);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [tags, setTags] = useState('');
  const [content, setContent] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadArticles = async () => {
    const rows = await db.savedArticles.orderBy('savedAt').reverse().toArray();
    setArticles(rows);
  };

  useEffect(() => {
    let cancelled = false;
    db.savedArticles
      .orderBy('savedAt')
      .reverse()
      .toArray()
      .then((rows) => {
        if (!cancelled) setArticles(rows);
      })
      .catch(() => {
        if (!cancelled) setError('Could not load saved articles.');
      });
    return () => {
      cancelled = true;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stopSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
  };

  const toggleSpeak = (article: SavedArticleRecord) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setError('Audio narration is not supported in this browser.');
      return;
    }
    if (speakingId === article.id) {
      stopSpeech();
      return;
    }
    stopSpeech();
    const utterance = new SpeechSynthesisUtterance(`${article.title}. ${article.content}`);
    utterance.rate = 0.98;
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(article.id);
    window.speechSynthesis.speak(utterance);
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();
    if (!trimmedTitle || !trimmedContent) {
      setError('Add both a title and article text (or notes) to save offline.');
      return;
    }

    const cleanUrl = url.trim() ? safeExternalHref(url.trim()) : null;
    if (url.trim() && !cleanUrl) {
      setError('Source URL must start with http:// or https://');
      return;
    }

    const record: SavedArticleRecord = {
      id: createId(),
      title: trimmedTitle,
      ...(cleanUrl ? { url: cleanUrl } : {}),
      content: trimmedContent,
      tags: tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 8),
      readingMinutes: estimateReadingMinutes(trimmedContent),
      isRead: false,
      savedAt: new Date().toISOString(),
    };

    try {
      await db.savedArticles.add(record);
      setTitle('');
      setUrl('');
      setTags('');
      setContent('');
      await loadArticles();
    } catch {
      setError('Could not save article locally.');
    }
  };

  const handleToggleRead = async (article: SavedArticleRecord) => {
    await db.savedArticles.update(article.id, { isRead: !article.isRead });
    await loadArticles();
    if (reading?.id === article.id) {
      setReading({ ...article, isRead: !article.isRead });
    }
  };

  const handleDelete = async (id: string) => {
    if (speakingId === id) stopSpeech();
    if (reading?.id === id) setReading(null);
    await db.savedArticles.delete(id);
    await loadArticles();
  };

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return articles.filter((a) => {
      const matchesFilter =
        filter === 'all' || (filter === 'read' ? a.isRead : !a.isRead);
      const matchesQuery =
        !q ||
        a.title.toLowerCase().includes(q) ||
        a.content.toLowerCase().includes(q) ||
        a.tags.some((t) => t.toLowerCase().includes(q));
      return matchesFilter && matchesQuery;
    });
  }, [articles, filter, search]);

  return (
    <div className={styles.stack}>
      {reading && (
        <article className={styles.readerBox} aria-label="Distraction-free reader">
          <div className={styles.buttonRow} style={{ justifyContent: 'space-between' }}>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 700 }}>{reading.title}</h3>
            <button type="button" className={styles.secondaryBtn} onClick={() => { stopSpeech(); setReading(null); }}>
              <X size={15} aria-hidden="true" />
              Close Reader
            </button>
          </div>
          <div className={styles.metaRow}>
            <StatusBadge tone="brand">{reading.readingMinutes} min read</StatusBadge>
            {reading.url && (
              <a href={reading.url} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', color: 'var(--color-brand)' }}>
                Source <ExternalLink size={13} aria-hidden="true" />
              </a>
            )}
            <button type="button" className={styles.secondaryBtn} style={{ padding: '0.28rem 0.6rem' }} onClick={() => setFontSize((s) => Math.max(13, s - 2))}>
              A-
            </button>
            <button type="button" className={styles.secondaryBtn} style={{ padding: '0.28rem 0.6rem' }} onClick={() => setFontSize((s) => Math.min(24, s + 2))}>
              A+
            </button>
            <button type="button" className={styles.primaryBtn} onClick={() => toggleSpeak(reading)}>
              {speakingId === reading.id ? <Square size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
              {speakingId === reading.id ? 'Stop Audio' : 'Listen (TTS)'}
            </button>
          </div>
          <div className={styles.readerContent} style={{ fontSize: `${fontSize}px` }}>
            {reading.content}
          </div>
        </article>
      )}

      <form className={styles.card} onSubmit={(event) => void handleSave(event)}>
        <h3 className={styles.cardTitle}>Save an Article for Offline Reading</h3>
        <div className={styles.row}>
          <div className={styles.field}>
            <label htmlFor="ril-title" className={styles.label}>Title</label>
            <input
              id="ril-title"
              type="text"
              className={styles.input}
              placeholder="e.g., How Sleep Affects Memory"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="ril-url" className={styles.label}>Original URL (optional)</label>
            <input
              id="ril-url"
              type="url"
              className={styles.input}
              placeholder="https://..."
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="ril-tags" className={styles.label}>Tags (comma-separated)</label>
            <input
              id="ril-tags"
              type="text"
              className={styles.input}
              placeholder="science, cozy, tech"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
            />
          </div>
        </div>
        <div className={styles.field}>
          <label htmlFor="ril-content" className={styles.label}>Article text / notes</label>
          <textarea
            id="ril-content"
            className={styles.textarea}
            placeholder="Paste any article, essay, or notes here to read or listen offline anytime..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />
        </div>
        {error && <p className={`${styles.alert} ${styles.alertError}`} role="alert">{error}</p>}
        <div>
          <button type="submit" className={styles.primaryBtn}>
            <Plus size={15} aria-hidden="true" />
            Save Offline
          </button>
        </div>
      </form>

      <div className={styles.buttonRow} style={{ justifyContent: 'space-between' }}>
        <div className={styles.buttonRow}>
          {(['unread', 'read', 'all'] as const).map((item) => (
            <button
              key={item}
              type="button"
              className={filter === item ? styles.primaryBtn : styles.secondaryBtn}
              onClick={() => setFilter(item)}
            >
              {item === 'unread' ? 'Unread' : item === 'read' ? 'Finished' : 'All'}
            </button>
          ))}
        </div>
        <input
          type="search"
          className={styles.input}
          style={{ maxWidth: '280px' }}
          placeholder="Search saved articles..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {visible.length === 0 ? (
        <div className={styles.emptyState}>
          <strong>Your reading list is clear</strong>
          <p>Paste any article or note above to read distraction-free or listen with built-in audio.</p>
        </div>
      ) : (
        <div className={styles.stack}>
          {visible.map((article) => (
            <article key={article.id} className={styles.articleCard}>
              <div className={styles.buttonRow} style={{ justifyContent: 'space-between' }}>
                <strong>{article.title}</strong>
                <StatusBadge tone={article.isRead ? 'success' : 'brand'}>
                  {article.isRead ? 'Read' : `${article.readingMinutes} min`}
                </StatusBadge>
              </div>
              <p className={styles.hint}>{article.content.slice(0, 180)}{article.content.length > 180 ? '…' : ''}</p>
              {article.tags.length > 0 && (
                <div className={styles.metaRow}>
                  {article.tags.map((tag) => (
                    <StatusBadge key={tag} tone="neutral">#{tag}</StatusBadge>
                  ))}
                </div>
              )}
              <div className={styles.buttonRow}>
                <button type="button" className={styles.primaryBtn} onClick={() => setReading(article)}>
                  <BookOpen size={14} aria-hidden="true" />
                  Read
                </button>
                <button type="button" className={styles.secondaryBtn} onClick={() => toggleSpeak(article)}>
                  {speakingId === article.id ? <Square size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
                  {speakingId === article.id ? 'Stop' : 'Listen'}
                </button>
                <button type="button" className={styles.secondaryBtn} onClick={() => void handleToggleRead(article)}>
                  <Check size={14} aria-hidden="true" />
                  {article.isRead ? 'Mark Unread' : 'Mark Read'}
                </button>
                <button type="button" className={styles.secondaryBtn} aria-label={`Delete "${article.title}"`} onClick={() => void handleDelete(article.id)}>
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
