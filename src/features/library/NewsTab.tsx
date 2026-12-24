import { useEffect, useState } from 'react';
import {
  BookmarkPlus,
  BookOpen,
  Compass,
  ExternalLink,
  RefreshCw,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { db } from '../../core/db/lifehubDb';
import { createId } from '../../core/utils/id';
import { safeExternalHref } from '../../core/security/sanitize';
import { StatusBadge } from '../../shared/components/StatusBadge';
import { estimateReadingMinutes, stripHtmlToText } from './libraryUtils';
import styles from './LibraryPage.module.css';

type FeedSource = 'devto' | 'wiki' | 'hn';

interface ExploreStory {
  id: string;
  source: FeedSource;
  sourceLabel: string;
  title: string;
  summary: string;
  fullText?: string;
  url?: string;
  meta?: string;
  devtoId?: number;
}

export function NewsTab() {
  const [source, setSource] = useState<FeedSource>('devto');
  const [stories, setStories] = useState<ExploreStory[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Built-in readable article modal
  const [readingStory, setReadingStory] = useState<ExploreStory | null>(null);
  const [loadingFull, setLoadingFull] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const stopSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
  };

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  const fetchSource = async (nextSource: FeedSource) => {
    setSource(nextSource);
    setLoading(true);
    setError(null);
    setSavedNotice(null);
    setReadingStory(null);
    stopSpeech();

    try {
      if (nextSource === 'devto') {
        const res = await fetch('https://dev.to/api/articles?top=7&per_page=10');
        if (!res.ok) throw new Error('Dev.to unavailable');
        const data = (await res.json()) as Array<{
          id: number;
          title: string;
          description: string;
          url: string;
          reading_time_minutes: number;
          user?: { name?: string };
        }>;
        setStories(
          data.map((item) => ({
            id: `devto-${item.id}`,
            source: 'devto',
            sourceLabel: 'Tech Article',
            title: item.title,
            summary: item.description || 'Tap Read Here to load the full article inside LifeHub.',
            url: safeExternalHref(item.url) ?? undefined,
            meta: `${item.reading_time_minutes ?? 3} min read · ${item.user?.name ?? 'Author'}`,
            devtoId: item.id,
          })),
        );
      } else if (nextSource === 'wiki') {
        const now = new Date();
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const dd = String(now.getDate()).padStart(2, '0');
        const res = await fetch(
          `https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/${mm}/${dd}`,
        );
        if (!res.ok) throw new Error('Wikipedia unavailable');
        const data = (await res.json()) as {
          selected?: Array<{
            year?: number;
            text?: string;
            pages?: Array<{
              title?: string;
              extract?: string;
              content_urls?: { desktop?: { page?: string } };
            }>;
          }>;
        };
        const entries = (data.selected ?? []).slice(0, 10);
        setStories(
          entries.map((entry, idx) => {
            const page = entry.pages?.[0];
            const extract = page?.extract ?? '';
            return {
              id: `wiki-${mm}-${dd}-${idx}`,
              source: 'wiki',
              sourceLabel: `History · ${entry.year ?? ''}`,
              title: entry.text ?? page?.title ?? 'Today in History',
              summary: extract.slice(0, 220) || 'Tap Read Here for the full Wikipedia story.',
              fullText: `${entry.text ?? ''}\n\n${extract}`.trim(),
              url: safeExternalHref(page?.content_urls?.desktop?.page ?? '') ?? undefined,
              meta: page?.title ?? 'Wikipedia',
            };
          }),
        );
      } else {
        const res = await fetch(
          'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=12',
        );
        if (!res.ok) throw new Error('Hacker News unavailable');
        const data = (await res.json()) as {
          hits?: Array<{
            objectID: string;
            title?: string;
            url?: string;
            story_text?: string;
            points?: number;
            num_comments?: number;
          }>;
        };
        setStories(
          (data.hits ?? []).map((hit) => {
            const cleanBody = hit.story_text ? stripHtmlToText(hit.story_text) : '';
            return {
              id: `hn-${hit.objectID}`,
              source: 'hn',
              sourceLabel: 'Hacker News',
              title: hit.title ?? 'Untitled story',
              summary:
                cleanBody.slice(0, 220) ||
                `${hit.points ?? 0} points · ${hit.num_comments ?? 0} comments`,
              fullText: cleanBody || undefined,
              url: safeExternalHref(hit.url ?? '') ?? undefined,
              meta: `${hit.points ?? 0} pts · ${hit.num_comments ?? 0} comments`,
            };
          }),
        );
      }
    } catch {
      setError('Could not load live stories right now (needs internet connection).');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchSource('devto');
  }, []);

  const handleOpenStory = async (story: ExploreStory) => {
    stopSpeech();
    setReadingStory(story);

    // Fetch full readable article body directly inside LifeHub for Dev.to!
    if (story.source === 'devto' && story.devtoId && !story.fullText) {
      setLoadingFull(true);
      try {
        const res = await fetch(`https://dev.to/api/articles/${story.devtoId}`);
        if (res.ok) {
          const data = (await res.json()) as { body_markdown?: string; body_html?: string };
          const text = data.body_markdown?.trim() || stripHtmlToText(data.body_html ?? '');
          if (text) {
            setReadingStory({ ...story, fullText: text });
          }
        }
      } catch {
        // Keep summary if full body fetch fails
      } finally {
        setLoadingFull(false);
      }
    }
  };

  const handleSaveOffline = async (story: ExploreStory) => {
    const content = story.fullText || story.summary;
    await db.savedArticles.add({
      id: createId(),
      title: story.title,
      ...(story.url ? { url: story.url } : {}),
      source: story.sourceLabel,
      content,
      tags: [story.source === 'wiki' ? 'history' : 'tech'],
      readingMinutes: estimateReadingMinutes(content),
      isRead: false,
      savedAt: new Date().toISOString(),
    });
    setSavedNotice(`Saved "${story.title}" into Read Later for offline reading & listening!`);
  };

  const toggleSpeak = (story: ExploreStory) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setError('Audio narration is not supported in this browser.');
      return;
    }
    if (speakingId === story.id) {
      stopSpeech();
      return;
    }
    stopSpeech();
    const body = story.fullText ?? story.summary;
    const utterance = new SpeechSynthesisUtterance(`${story.title}. ${body.slice(0, 1500)}`);
    utterance.rate = 0.98;
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(story.id);
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className={styles.stack}>
      <section className={styles.card}>
        <div className={styles.buttonRow} style={{ justifyContent: 'space-between' }}>
          <h3 className={styles.cardTitle}>
            <Compass size={16} aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: '0.4rem' }} />
            Explore &amp; Read Inside LifeHub
          </h3>
          <button
            type="button"
            className={styles.secondaryBtn}
            disabled={loading}
            onClick={() => void fetchSource(source)}
          >
            <RefreshCw size={14} aria-hidden="true" />
            {loading ? 'Loading...' : 'Refresh'}
          </button>
        </div>

        <p className={styles.hint}>
          Live, ad-free, open sources with <strong>no CORS blocks</strong> — read full stories right
          here, listen aloud (TTS), or save any piece straight to your offline Read Later tab!
        </p>

        <div className={styles.buttonRow}>
          <button
            type="button"
            className={source === 'devto' ? styles.primaryBtn : styles.secondaryBtn}
            onClick={() => void fetchSource('devto')}
          >
            Full Tech Articles (Dev.to)
          </button>
          <button
            type="button"
            className={source === 'wiki' ? styles.primaryBtn : styles.secondaryBtn}
            onClick={() => void fetchSource('wiki')}
          >
            On This Day (Wikipedia)
          </button>
          <button
            type="button"
            className={source === 'hn' ? styles.primaryBtn : styles.secondaryBtn}
            onClick={() => void fetchSource('hn')}
          >
            Tech Headlines (HN)
          </button>
        </div>

        {error && <p className={`${styles.alert} ${styles.alertWarning}`} role="alert">{error}</p>}
        {savedNotice && <p className={styles.alert} style={{ backgroundColor: 'var(--color-success-soft)', color: 'var(--color-success)' }} role="status">{savedNotice}</p>}
      </section>

      {readingStory && (
        <article className={styles.readerBox} aria-label="Story reader">
          <div className={styles.buttonRow} style={{ justifyContent: 'space-between' }}>
            <StatusBadge tone="warning">{readingStory.sourceLabel}</StatusBadge>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => {
                stopSpeech();
                setReadingStory(null);
              }}
            >
              <X size={15} aria-hidden="true" />
              Close
            </button>
          </div>

          <h3 style={{ fontSize: '1.25rem', fontWeight: 700 }}>{readingStory.title}</h3>

          <div className={styles.buttonRow}>
            <button type="button" className={styles.primaryBtn} onClick={() => toggleSpeak(readingStory)}>
              {speakingId === readingStory.id ? <Square size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
              {speakingId === readingStory.id ? 'Stop Audio' : 'Listen (TTS)'}
            </button>
            <button type="button" className={styles.secondaryBtn} onClick={() => void handleSaveOffline(readingStory)}>
              <BookmarkPlus size={14} aria-hidden="true" />
              Save to Read Later
            </button>
            {readingStory.url && (
              <a href={readingStory.url} target="_blank" rel="noopener noreferrer" className={styles.secondaryBtn}>
                Original Source <ExternalLink size={13} aria-hidden="true" />
              </a>
            )}
          </div>

          {loadingFull ? (
            <p className={styles.hint}>Loading full article text...</p>
          ) : (
            <div className={styles.readerContent}>
              {readingStory.fullText || readingStory.summary}
            </div>
          )}
        </article>
      )}

      {loading ? (
        <div className={styles.emptyState}>
          <p>Fetching fresh stories...</p>
        </div>
      ) : (
        <div className={styles.stack}>
          {stories.map((story) => (
            <article key={story.id} className={styles.newsCard}>
              <div className={styles.metaRow}>
                <StatusBadge tone="warning">{story.sourceLabel}</StatusBadge>
                {story.meta && <span>{story.meta}</span>}
              </div>
              <strong>{story.title}</strong>
              <p className={styles.hint}>{story.summary}</p>
              <div className={styles.buttonRow}>
                <button type="button" className={styles.primaryBtn} onClick={() => void handleOpenStory(story)}>
                  <BookOpen size={14} aria-hidden="true" />
                  Read Here
                </button>
                <button type="button" className={styles.secondaryBtn} onClick={() => toggleSpeak(story)}>
                  {speakingId === story.id ? <Square size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
                  {speakingId === story.id ? 'Stop' : 'Listen'}
                </button>
                <button type="button" className={styles.secondaryBtn} onClick={() => void handleSaveOffline(story)}>
                  <BookmarkPlus size={14} aria-hidden="true" />
                  Save Offline
                </button>
                {story.url && (
                  <a href={story.url} target="_blank" rel="noopener noreferrer" className={styles.secondaryBtn}>
                    <ExternalLink size={13} aria-hidden="true" />
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
