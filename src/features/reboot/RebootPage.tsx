import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Gamepad2,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import { StatusBadge } from '../../shared/components/StatusBadge';
import {
  formatTimerSeconds,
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

export function RebootPage() {
  const [tab, setTab] = useState<RebootTab>('ideas');
  const [category, setCategory] = useState<RebootCategory | 'All'>('All');
  const [ideaIndex, setIdeaIndex] = useState(0);

  // Calm countdown timer
  const [secondsLeft, setSecondsLeft] = useState(10 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  const filteredIdeas = useMemo(
    () => (category === 'All' ? REBOOT_IDEAS : REBOOT_IDEAS.filter((i) => i.category === category)),
    [category],
  );

  const currentIdea = filteredIdeas[ideaIndex % filteredIdeas.length];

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
    if (filteredIdeas.length <= 1) return;
    const next = (ideaIndex + 1 + Math.floor(Math.random() * (filteredIdeas.length - 1))) % filteredIdeas.length;
    setIdeaIndex(next);
  };

  const applyMinutes = (mins: number) => {
    setTimerRunning(false);
    setSecondsLeft(mins * 60);
  };

  return (
    <div className={styles.page}>
      <section className={styles.intro}>
        <div>
          <h2 className={styles.heading}>LifeHub Reboot</h2>
          <p className={styles.subtitle}>
            A warm, distraction-free corner to replace mindless scrolling with sketching, journaling,
            learning, puzzles, cooking, walks, and calm creative breaks.
          </p>
        </div>
        <StatusBadge tone="brand">100% Offline</StatusBadge>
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
          Ideas &amp; Timer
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
            <h3 className={styles.cardTitle}>Pick a Kind Break</h3>
            <div className={styles.chipRow} role="group" aria-label="Filter ideas by category">
              <button
                type="button"
                className={`${styles.chip} ${category === 'All' ? styles.chipActive : ''}`}
                onClick={() => {
                  setCategory('All');
                  setIdeaIndex(0);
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
                    setIdeaIndex(0);
                  }}
                >
                  {item}
                </button>
              ))}
            </div>

            {currentIdea && (
              <article className={styles.ideaSpot}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <StatusBadge tone="warning">{currentIdea.category}</StatusBadge>
                  <span className={styles.hint}>~{currentIdea.minutes} min</span>
                </div>
                <h4 className={styles.ideaTitle}>{currentIdea.title}</h4>
                <p className={styles.ideaPrompt}>{currentIdea.prompt}</p>
              </article>
            )}

            <div className={styles.buttonRow}>
              <button type="button" className={styles.primaryBtn} onClick={handleShuffle}>
                <Shuffle size={15} aria-hidden="true" />
                Shuffle Idea
              </button>
              {currentIdea && (
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => applyMinutes(currentIdea.minutes)}
                >
                  Set Timer ({currentIdea.minutes}m)
                </button>
              )}
            </div>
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
