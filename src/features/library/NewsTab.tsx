import { useEffect, useState, type FormEvent } from 'react';
import { ExternalLink, Plus, RefreshCw, Square, Trash2, Volume2 } from 'lucide-react';
import { db, type CachedNewsItemRecord, type NewsFeedRecord } from '../../core/db/lifehubDb';
import { createId } from '../../core/utils/id';
import { safeExternalHref } from '../../core/security/sanitize';
import { StatusBadge } from '../../shared/components/StatusBadge';
import { parseRssXml, STARTER_NEWS_FEEDS } from './libraryUtils';
import styles from './LibraryPage.module.css';

export function NewsTab() {
  const [feeds, setFeeds] = useState<NewsFeedRecord[]>([]);
  const [items, setItems] = useState<CachedNewsItemRecord[]>([]);
  const [loadingFeedId, setLoadingFeedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newCategory, setNewCategory] = useState('Tech');

  const loadAll = async () => {
    const [feedRows, itemRows] = await Promise.all([
      db.newsFeeds.orderBy('addedAt').toArray(),
      db.cachedNewsItems.orderBy('publishedAt').reverse().toArray(),
    ]);
    setFeeds(feedRows);
    setItems(itemRows);
  };

  useEffect(() => {
    let cancelled = false;
    db.newsFeeds.count().then(async (count) => {
      if (count === 0) {
        const now = new Date().toISOString();
        await db.newsFeeds.bulkPut(STARTER_NEWS_FEEDS.map((f) => ({ ...f, addedAt: now })));
      }
      if (!cancelled) {
        await loadAll();
      }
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

  const toggleSpeak = (item: CachedNewsItemRecord) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setNotice('Audio narration is not supported in this browser.');
      return;
    }
    if (speakingId === item.id) {
      stopSpeech();
      return;
    }
    stopSpeech();
    const utterance = new SpeechSynthesisUtterance(`${item.title}. ${item.summary}`);
    utterance.rate = 1;
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(item.id);
    window.speechSynthesis.speak(utterance);
  };

  const handleRefreshFeed = async (feed: NewsFeedRecord) => {
    setLoadingFeedId(feed.id);
    setNotice(null);
    try {
      const res = await fetch(feed.url);
      if (!res.ok) throw new Error('Feed returned an error.');
      const xmlText = await res.text();
      const parsed = parseRssXml(xmlText, feed.id, feed.name, 12);
      if (parsed.length === 0) {
        setNotice(`No readable items found in "${feed.name}".`);
      } else {
        await db.cachedNewsItems.bulkPut(parsed);
        await loadAll();
      }
    } catch {
      setNotice(
        `Could not fetch "${feed.name}" directly in this browser (most RSS sites block direct web requests via CORS). It works directly once packaged as the Android APK with CapacitorHttp, or you can open the feed link below.`,
      );
    } finally {
      setLoadingFeedId(null);
    }
  };

  const handleAddFeed = async (event: FormEvent) => {
    event.preventDefault();
    setNotice(null);
    const cleanUrl = safeExternalHref(newUrl.trim());
    if (!newName.trim() || !cleanUrl) {
      setNotice('Enter a feed name and a valid https:// RSS URL.');
      return;
    }

    await db.newsFeeds.add({
      id: createId(),
      name: newName.trim(),
      url: cleanUrl,
      category: newCategory,
      addedAt: new Date().toISOString(),
    });
    setNewName('');
    setNewUrl('');
    await loadAll();
  };

  const handleDeleteFeed = async (feedId: string) => {
    await db.transaction('rw', db.newsFeeds, db.cachedNewsItems, async () => {
      await db.cachedNewsItems.where('feedId').equals(feedId).delete();
      await db.newsFeeds.delete(feedId);
    });
    await loadAll();
  };

  return (
    <div className={styles.stack}>
      <section className={styles.card}>
        <h3 className={styles.cardTitle}>Your RSS Feeds ({feeds.length})</h3>
        <p className={styles.hint}>
          Zero tracking, zero algorithms. Cached headlines stay readable offline with built-in audio
          narration.
        </p>

        <div className={styles.stack}>
          {feeds.map((feed) => (
            <div key={feed.id} className={styles.buttonRow} style={{ justifyContent: 'space-between', padding: '0.5rem 0.7rem', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--color-bg)', border: '1px solid var(--color-border)' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                <strong>{feed.name}</strong>
                <span className={styles.hint}>{feed.category}</span>
              </div>
              <div className={styles.buttonRow}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  disabled={loadingFeedId === feed.id}
                  onClick={() => void handleRefreshFeed(feed)}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  {loadingFeedId === feed.id ? 'Fetching...' : 'Refresh'}
                </button>
                <a href={feed.url} target="_blank" rel="noopener noreferrer" className={styles.secondaryBtn} aria-label={`Open ${feed.name} RSS`}>
                  <ExternalLink size={14} aria-hidden="true" />
                </a>
                <button type="button" className={styles.secondaryBtn} aria-label={`Remove ${feed.name}`} onClick={() => void handleDeleteFeed(feed.id)}>
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <form className={styles.row} onSubmit={(event) => void handleAddFeed(event)}>
          <input type="text" className={styles.input} placeholder="Feed name" value={newName} onChange={(e) => setNewName(e.target.value)} />
          <input type="url" className={styles.input} placeholder="https://example.com/rss.xml" value={newUrl} onChange={(e) => setNewUrl(e.target.value)} />
          <select className={styles.select} value={newCategory} onChange={(e) => setNewCategory(e.target.value)}>
            <option value="Tech">Tech</option>
            <option value="World">World</option>
            <option value="Science">Science</option>
            <option value="Learning">Learning</option>
          </select>
          <button type="submit" className={styles.primaryBtn}>
            <Plus size={14} aria-hidden="true" />
            Add Feed
          </button>
        </form>

        {notice && <p className={`${styles.alert} ${styles.alertWarning}`} role="status">{notice}</p>}
      </section>

      <section className={styles.stack} aria-label="Cached news articles">
        <strong>Cached Headlines ({items.length})</strong>
        {items.length === 0 ? (
          <div className={styles.emptyState}>
            <strong>No cached headlines yet</strong>
            <p>Tap Refresh on any feed above to download clean, readable summaries for offline reading and listening.</p>
          </div>
        ) : (
          items.map((item) => (
            <article key={item.id} className={styles.newsCard}>
              <div className={styles.metaRow}>
                <StatusBadge tone="warning">{item.feedName}</StatusBadge>
                <span>{item.publishedAt.slice(0, 10)}</span>
              </div>
              <strong>{item.title}</strong>
              {item.summary && <p className={styles.hint}>{item.summary}</p>}
              <div className={styles.buttonRow}>
                <button type="button" className={styles.secondaryBtn} onClick={() => toggleSpeak(item)}>
                  {speakingId === item.id ? <Square size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
                  {speakingId === item.id ? 'Stop Audio' : 'Listen (TTS)'}
                </button>
                {item.link && (
                  <a href={item.link} target="_blank" rel="noopener noreferrer" className={styles.primaryBtn}>
                    Open Article <ExternalLink size={13} aria-hidden="true" />
                  </a>
                )}
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
