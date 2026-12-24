import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Check,
  ExternalLink,
  Gamepad2,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import { safeExternalHref } from '../../core/security/sanitize';
import { StatusBadge } from '../../shared/components/StatusBadge';
import {
  formatTimerSeconds,
  pickNextIdeaId,
  REBOOT_CATEGORIES,
  REBOOT_IDEAS,
  type RebootCategory,
} from './rebootIdeas';
import { SketchPad } from './SketchPad';
import { JournalPanel } from './JournalPanel';
import { MemoryPuzzle } from './MemoryPuzzle';
import styles from './RebootPage.module.css';

type RebootTab = 'ideas' | 'sketch' | 'journal' | 'puzzle';

const PRESET_MINUTES = [5, 10, 15, 25];
const DONE_KEY = 'lifehub.reboot.done';
const SAVED_KEY = 'lifehub.reboot.saved';

function readIdList(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeIdList(key: string, ids: string[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // Ignore storage quota / privacy mode issues
  }
}

export function RebootPage() {
  const [tab, setTab] = useState<RebootTab>('ideas');
  const [category, setCategory] = useState<RebootCategory | 'All'>('All');
  const [doneIds, setDoneIds] = useState<string[]>(() => readIdList(DONE_KEY));
  const [savedIds, setSavedIds] = useState<string[]>(() => readIdList(SAVED_KEY));
  const [selectedIdeaId, setSelectedIdeaId] = useState<string | null>(
    () => REBOOT_IDEAS[0]?.id ?? null,
  );

  // Calm countdown timer
  const [secondsLeft, setSecondsLeft] = useState(10 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  const filteredIdeas = useMemo(
    () => (category === 'All' ? REBOOT_IDEAS : REBOOT_IDEAS.filter((i) => i.category === category)),
    [category],
  );

  const doneSet = useMemo(() => new Set(doneIds), [doneIds]);
  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);

  const currentIdea =
    filteredIdeas.find((i) => i.id === selectedIdeaId) ?? filteredIdeas[0] ?? null;

  const savedIdeas = useMemo(
    () => REBOOT_IDEAS.filter((i) => savedSet.has(i.id)),
    [savedSet],
  );

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const handleShuffle = () => {
    const nextId = pickNextIdeaId(filteredIdeas, currentIdea?.id ?? null, doneSet);
    if (nextId) {
      setSelectedIdeaId(nextId);
    }
  };

  const handleToggleDone = (id: string) => {
    setDoneIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      writeIdList(DONE_KEY, next);
      return next;
    });
  };

  const handleToggleSave = (id: string) => {
    setSavedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      writeIdList(SAVED_KEY, next);
      return next;
    });
  };

  const applyMinutes = (mins: number) => {
    setTimerRunning(false);
    setSecondsLeft(mins * 60);
  };

  const isDone = currentIdea ? doneSet.has(currentIdea.id) : false;
  const isSaved = currentIdea ? savedSet.has(currentIdea.id) : false;

  return (
    <div className={styles.page}>
      <section className={styles.intro}>
        <div>
          <h2 className={styles.heading}>LifeHub Reboot</h2>
          <p className={styles.subtitle}>
            Replace mindless scrolling with <strong>one fresh, doable idea at a time</strong> —
            complete with step-by-step starts, free resources to explore, and built-in tools.
          </p>
        </div>
        <StatusBadge tone="brand">
          Explored: {doneIds.length} / {REBOOT_IDEAS.length}
        </StatusBadge>
      </section>

      <div className={styles.tabs} role="tablist" aria-label="Reboot activities">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'ideas'}
          className={`${styles.tabBtn} ${tab === 'ideas' ? styles.tabBtnActive : ''}`}
          onClick={() => setTab('ideas')}
        >
          <Sparkles size={15} aria-hidden="true" />
          Discover
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'sketch'}
          className={`${styles.tabBtn} ${tab === 'sketch' ? styles.tabBtnActive : ''}`}
          onClick={() => setTab('sketch')}
        >
          <PenTool size={15} aria-hidden="true" />
          Sketch Pad
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'journal'}
          className={`${styles.tabBtn} ${tab === 'journal' ? styles.tabBtnActive : ''}`}
          onClick={() => setTab('journal')}
        >
          <BookOpen size={15} aria-hidden="true" />
          Journal
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'puzzle'}
          className={`${styles.tabBtn} ${tab === 'puzzle' ? styles.tabBtnActive : ''}`}
          onClick={() => setTab('puzzle')}
        >
          <Gamepad2 size={15} aria-hidden="true" />
          Mini Puzzle
        </button>
      </div>

      {tab === 'ideas' && (
        <div className={styles.twoCol}>
          <section className={styles.card} aria-label="Reboot idea generator">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <h3 className={styles.cardTitle}>Try This Right Now</h3>
              <button type="button" className={styles.primaryBtn} onClick={handleShuffle}>
                <Shuffle size={15} aria-hidden="true" />
                Surprise Me
              </button>
            </div>

            <div className={styles.chipRow} role="group" aria-label="Filter ideas by category">
              <button
                type="button"
                className={`${styles.chip} ${category === 'All' ? styles.chipActive : ''}`}
                onClick={() => {
                  setCategory('All');
                  setSelectedIdeaId(pickNextIdeaId(REBOOT_IDEAS, currentIdea?.id ?? null, doneSet));
                }}
              >
                All
              </button>
              {REBOOT_CATEGORIES.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`${styles.chip} ${category === item ? styles.chipActive : ''}`}
                  onClick={() => {
                    setCategory(item);
                    const matches = REBOOT_IDEAS.filter((i) => i.category === item);
                    setSelectedIdeaId(matches[0]?.id ?? null);
                  }}
                >
                  {item}
                </button>
              ))}
            </div>

            {currentIdea && (
              <article className={styles.ideaSpot}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                    <StatusBadge tone="warning">{currentIdea.category}</StatusBadge>
                    {isDone && <StatusBadge tone="success">Tried!</StatusBadge>}
                  </div>
                  <span className={styles.hint}>~{currentIdea.minutes} min</span>
                </div>

                <h4 className={styles.ideaTitle}>{currentIdea.title}</h4>
                <p className={styles.ideaPrompt}>{currentIdea.hook}</p>

                <ol className={styles.stepList}>
                  {currentIdea.steps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ol>

                {currentIdea.resources.length > 0 && (
                  <div className={styles.resourceSection}>
                    <span className={styles.resourceLabel}>Free Resources to Explore</span>
                    <div className={styles.resourceList}>
                      {currentIdea.resources.map((res) => {
                        const safeHref = safeExternalHref(res.url);
                        if (!safeHref) return null;
                        return (
                          <a
                            key={res.url}
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.resourceLink}
                          >
                            <div>
                              <div className={styles.resourceTitle}>{res.label}</div>
                              <div className={styles.resourceNote}>{res.note}</div>
                            </div>
                            <ExternalLink size={15} aria-hidden="true" />
                          </a>
                        );
                      })}
                    </div>
                  </div>
                )}
              </article>
            )}

            {currentIdea && (
              <div className={styles.buttonRow}>
                {currentIdea.inAppAction && (
                  <button
                    type="button"
                    className={styles.primaryBtn}
                    onClick={() => setTab(currentIdea.inAppAction!.tab)}
                  >
                    {currentIdea.inAppAction.label}
                  </button>
                )}

                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => applyMinutes(currentIdea.minutes)}
                >
                  Set {currentIdea.minutes}m Timer
                </button>

                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => handleToggleSave(currentIdea.id)}
                >
                  <Bookmark size={15} aria-hidden="true" />
                  {isSaved ? 'Saved' : 'Save for Later'}
                </button>

                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => handleToggleDone(currentIdea.id)}
                >
                  <Check size={15} aria-hidden="true" />
                  {isDone ? 'Mark Unexplored' : 'Did It!'}
                </button>
              </div>
            )}

            {savedIdeas.length > 0 && (
              <div className={styles.savedList}>
                <span className={styles.resourceLabel}>Saved to Try Later ({savedIdeas.length})</span>
                {savedIdeas.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={styles.savedBtn}
                    onClick={() => {
                      setCategory('All');
                      setSelectedIdeaId(item.id);
                    }}
                  >
                    <strong>{item.category}:</strong> {item.title}
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className={styles.card} aria-label="Focus timer">
            <h3 className={styles.cardTitle}>Calm Break Timer</h3>
            <div className={styles.timerDisplay} aria-live="polite">
              {formatTimerSeconds(secondsLeft)}
            </div>

            <div className={styles.chipRow} style={{ justifyContent: 'center' }}>
              {PRESET_MINUTES.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  className={styles.chip}
                  onClick={() => applyMinutes(mins)}
                >
                  {mins} min
                </button>
              ))}
            </div>

            <div className={styles.buttonRow} style={{ justifyContent: 'center' }}>
              <button
                type="button"
                className={styles.primaryBtn}
                onClick={() => {
                  if (secondsLeft === 0) setSecondsLeft(10 * 60);
                  setTimerRunning((prev) => !prev);
                }}
              >
                {timerRunning ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
                {timerRunning ? 'Pause' : 'Start'}
              </button>
              <button type="button" className={styles.secondaryBtn} onClick={() => applyMinutes(10)}>
                <RotateCcw size={15} aria-hidden="true" />
                Reset
              </button>
            </div>

            {secondsLeft === 0 && (
              <p className={styles.hint} style={{ textAlign: 'center', color: 'var(--color-success)', fontWeight: 600 }}>
                Break complete! Hope that felt refreshing.
              </p>
            )}
          </section>
        </div>
      )}

      {tab === 'sketch' && <SketchPad />}
      {tab === 'journal' && <JournalPanel />}
      {tab === 'puzzle' && <MemoryPuzzle />}
    </div>
  );
}

export default RebootPage;
