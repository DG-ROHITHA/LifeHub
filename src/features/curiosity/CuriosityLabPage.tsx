import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Brain,
  CheckCircle2,
  ChefHat,
  Compass,
  HelpCircle,
  Palette,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  XCircle,
  Zap,
} from 'lucide-react';
import { safeExternalHref } from '../../core/security/sanitize';
import { StatusBadge } from '../../shared/components/StatusBadge';
import styles from './CuriosityLabPage.module.css';

type LabTab = 'brain' | 'speed' | 'trivia' | 'recipe' | 'art' | 'sound';

interface TriviaQuestion {
  category: string;
  difficulty: string;
  question: string;
  correct: string;
  options: string[];
}

interface MealRecipe {
  id: string;
  name: string;
  category: string;
  area: string;
  thumb?: string;
  instructions: string;
  ingredients: string[];
}

interface Artwork {
  id: number;
  title: string;
  artist: string;
  date: string;
  medium: string;
  imageUrl?: string;
}

const STROOP_COLORS = [
  { name: 'Emerald', hex: '#059669' },
  { name: 'Crimson', hex: '#e11d48' },
  { name: 'Azure', hex: '#0284c7' },
  { name: 'Amber', hex: '#d97706' },
] as const;

const DEFAULT_PASSAGE =
  'Deep focus is a skill you build like a muscle. When you read one word at a time without jumping back or checking notifications, your brain processes ideas faster and remembers more with less mental fatigue.';

function decodeHtmlEntities(input: string): string {
  if (typeof document === 'undefined') return input;
  const el = document.createElement('textarea');
  el.innerHTML = input;
  return el.value;
}

function makeStroopRound() {
  const wordIdx = Math.floor(Math.random() * STROOP_COLORS.length);
  let inkIdx = Math.floor(Math.random() * STROOP_COLORS.length);
  if (inkIdx === wordIdx) {
    inkIdx = (inkIdx + 1) % STROOP_COLORS.length;
  }
  return {
    word: STROOP_COLORS[wordIdx].name,
    inkName: STROOP_COLORS[inkIdx].name,
    inkHex: STROOP_COLORS[inkIdx].hex,
  };
}

function makeMathRound(streak: number): {
  level: number;
  label: string;
  prompt: string;
  answer: number;
  options: number[];
} {
  const level = Math.min(5, 1 + Math.floor(streak / 3));
  let prompt = '';
  let answer = 0;
  let label = 'Warmup';

  if (level === 1) {
    label = 'Lv 1 · Add & Sub';
    const add = Math.random() < 0.5;
    const a = 15 + Math.floor(Math.random() * 55);
    const b = 12 + Math.floor(Math.random() * 45);
    prompt = add ? `${a} + ${b} = ?` : `${a + b} - ${b} = ?`;
    answer = add ? a + b : a;
  } else if (level === 2) {
    label = 'Lv 2 · Multiply & Divide';
    const mul = Math.random() < 0.6;
    const a = 4 + Math.floor(Math.random() * 14);
    const b = 3 + Math.floor(Math.random() * 11);
    prompt = mul ? `${a} × ${b} = ?` : `${a * b} ÷ ${b} = ?`;
    answer = mul ? a * b : a;
  } else if (level === 3) {
    label = 'Lv 3 · Percentages';
    const pcts = [10, 15, 20, 25, 30, 50, 75];
    const pct = pcts[Math.floor(Math.random() * pcts.length)];
    const base = (2 + Math.floor(Math.random() * 18)) * 20;
    prompt = `${pct}% of ${base} = ?`;
    answer = Math.round((pct / 100) * base);
  } else if (level === 4) {
    label = 'Lv 4 · Squares & Roots';
    const n = 6 + Math.floor(Math.random() * 15);
    const sq = Math.random() < 0.6;
    prompt = sq ? `${n}² = ?` : `√${n * n} = ?`;
    answer = sq ? n * n : n;
  } else {
    label = 'Lv 5 · Two-Step Mental';
    const a = 4 + Math.floor(Math.random() * 12);
    const b = 3 + Math.floor(Math.random() * 9);
    const c = 7 + Math.floor(Math.random() * 25);
    const add = Math.random() < 0.5;
    prompt = add ? `(${a} × ${b}) + ${c} = ?` : `(${a} × ${b}) - ${c} = ?`;
    answer = add ? a * b + c : a * b - c;
  }

  const options = new Set<number>([answer]);
  while (options.size < 4) {
    const spread = Math.max(4, Math.round(Math.abs(answer) * 0.15));
    const delta = (1 + Math.floor(Math.random() * spread)) * (Math.random() < 0.5 ? -1 : 1);
    const candidate = answer + delta;
    if (candidate >= 0) options.add(candidate);
  }

  return {
    level,
    label,
    prompt,
    answer,
    options: Array.from(options).sort(() => Math.random() - 0.5),
  };
}

export function CuriosityLabPage() {
  const [tab, setTab] = useState<LabTab>('brain');

  // Brain Gym (Stroop + Mental Math + optional 30s Sprint)
  const [brainMode, setBrainMode] = useState<'stroop' | 'math'>('stroop');
  const [stroop, setStroop] = useState(() => makeStroopRound());
  const [mathRound, setMathRound] = useState(() => makeMathRound(0));
  const [brainStreak, setBrainStreak] = useState(0);
  const [sprintSeconds, setSprintSeconds] = useState<number | null>(null);
  const [sprintStats, setSprintStats] = useState({ hits: 0, attempts: 0 });
  const [brainBest, setBrainBest] = useState<number>(() => {
    try {
      return Number(window.localStorage.getItem('lifehub.brain.best') ?? '0') || 0;
    } catch {
      return 0;
    }
  });
  const [brainFeedback, setBrainFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (sprintSeconds === null || sprintSeconds <= 0) return;
    const id = window.setTimeout(() => {
      setSprintSeconds((s) => (s !== null ? s - 1 : null));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [sprintSeconds]);

  // Speed Reader (RSVP + Infinite Live Wikipedia Passages)
  const [passage, setPassage] = useState(DEFAULT_PASSAGE);
  const [passageTitle, setPassageTitle] = useState('Deep Focus');
  const [loadingPassage, setLoadingPassage] = useState(false);
  const [wpm, setWpm] = useState(280);
  const [wordIndex, setWordIndex] = useState(0);
  const [rsvpPlaying, setRsvpPlaying] = useState(false);
  const words = useMemo(() => passage.trim().split(/\s+/).filter(Boolean), [passage]);

  const loadInfinitePassage = async () => {
    setRsvpPlaying(false);
    setLoadingPassage(true);
    try {
      const res = await fetch('https://en.wikipedia.org/api/rest_v1/page/random/summary');
      if (!res.ok) throw new Error('Wikipedia error');
      const data = (await res.json()) as { title?: string; extract?: string };
      if (data.extract && data.extract.trim().length > 40) {
        setPassageTitle(data.title ?? 'Wikipedia Topic');
        setPassage(data.extract.trim());
        setWordIndex(0);
      }
    } catch {
      // Keep current passage if offline
    } finally {
      setLoadingPassage(false);
    }
  };

  useEffect(() => {
    if (!rsvpPlaying || words.length === 0) return;
    const msPerWord = Math.max(80, Math.round(60000 / wpm));
    const timer = window.setInterval(() => {
      setWordIndex((prev) => {
        if (prev >= words.length - 1) {
          setRsvpPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, msPerWord);
    return () => window.clearInterval(timer);
  }, [rsvpPlaying, wpm, words.length]);

  // Batched Trivia Queue (fetches 10 at once so Next Question is instant & non-repeating!)
  const [triviaQueue, setTriviaQueue] = useState<TriviaQuestion[]>([]);
  const [triviaIndex, setTriviaIndex] = useState(0);
  const [triviaLoading, setTriviaLoading] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [score, setScore] = useState({ correct: 0, total: 0 });
  const [triviaError, setTriviaError] = useState<string | null>(null);
  const triviaAttemptedRef = useRef(false);

  // Recipe state
  const [recipe, setRecipe] = useState<MealRecipe | null>(null);
  const [recipeLoading, setRecipeLoading] = useState(false);
  const [recipeError, setRecipeError] = useState<string | null>(null);
  const recipeAttemptedRef = useRef(false);

  // Art state
  const [artwork, setArtwork] = useState<Artwork | null>(null);
  const [artLoading, setArtLoading] = useState(false);
  const [artError, setArtError] = useState<string | null>(null);
  const artAttemptedRef = useRef(false);

  // Offline Ambient Sound Generator
  const [soundPlaying, setSoundPlaying] = useState<'rain' | 'brown' | null>(null);
  const [volume, setVolume] = useState(0.35);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);

  const stopSound = useCallback(() => {
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
      gainNodeRef.current = null;
    }
    setSoundPlaying(null);
  }, []);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
    };
  }, []);

  const startSound = (kind: 'rain' | 'brown') => {
    if (soundPlaying === kind) {
      stopSound();
      return;
    }
    stopSound();

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    let lastOut = 0;
    for (let i = 0; i < bufferSize; i += 1) {
      const white = Math.random() * 2 - 1;
      if (kind === 'brown') {
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 3.2;
      } else {
        data[i] = (lastOut + 0.08 * white) / 1.08;
        lastOut = data[i];
        data[i] *= 1.8;
      }
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = kind === 'brown' ? 320 : 1200;

    const gain = ctx.createGain();
    gain.gain.value = volume;

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();

    audioCtxRef.current = ctx;
    gainNodeRef.current = gain;
    setSoundPlaying(kind);
  };

  const handleVolumeChange = (next: number) => {
    setVolume(next);
    if (gainNodeRef.current) {
      gainNodeRef.current.gain.value = next;
    }
  };

  const recordBrainWin = () => {
    const next = brainStreak + 1;
    setBrainStreak(next);
    setBrainFeedback('Sharp! +1 streak');
    if (sprintSeconds !== null && sprintSeconds > 0) {
      setSprintStats((s) => ({ hits: s.hits + 1, attempts: s.attempts + 1 }));
    }
    if (next > brainBest) {
      setBrainBest(next);
      try {
        window.localStorage.setItem('lifehub.brain.best', String(next));
      } catch {
        // Ignore storage errors
      }
    }
  };

  const recordBrainMiss = (correctLabel: string) => {
    setBrainStreak(0);
    setBrainFeedback(`Missed — answer was ${correctLabel}`);
    if (sprintSeconds !== null && sprintSeconds > 0) {
      setSprintStats((s) => ({ hits: s.hits, attempts: s.attempts + 1 }));
    }
  };

  const fetchTriviaBatch = useCallback(async () => {
    triviaAttemptedRef.current = true;
    setTriviaLoading(true);
    setTriviaError(null);
    setSelectedAnswer(null);
    try {
      const res = await fetch('https://opentdb.com/api.php?amount=10&type=multiple');
      if (!res.ok) throw new Error('Trivia API error');
      const data = (await res.json()) as {
        results?: Array<{
          category: string;
          difficulty: string;
          question: string;
          correct_answer: string;
          incorrect_answers: string[];
        }>;
      };
      const items = (data.results ?? []).map((item) => {
        const correct = decodeHtmlEntities(item.correct_answer);
        const options = [...item.incorrect_answers.map(decodeHtmlEntities), correct].sort(
          () => Math.random() - 0.5,
        );
        return {
          category: decodeHtmlEntities(item.category),
          difficulty: item.difficulty,
          question: decodeHtmlEntities(item.question),
          correct,
          options,
        };
      });
      if (items.length === 0) throw new Error('No questions returned');
      setTriviaQueue(items);
      setTriviaIndex(0);
    } catch {
      setTriviaError('Could not load live trivia (needs internet). Tap Retry or try Brain Gym!');
    } finally {
      setTriviaLoading(false);
    }
  }, []);

  const handleNextTrivia = () => {
    setSelectedAnswer(null);
    if (triviaIndex + 1 < triviaQueue.length) {
      setTriviaIndex((i) => i + 1);
    } else {
      void fetchTriviaBatch();
    }
  };

  const loadRecipe = useCallback(async () => {
    recipeAttemptedRef.current = true;
    setRecipeLoading(true);
    setRecipeError(null);
    try {
      const res = await fetch('https://www.themealdb.com/api/json/v1/1/random.php');
      if (!res.ok) throw new Error('Recipe API error');
      const data = (await res.json()) as {
        meals?: Array<Record<string, string | null>>;
      };
      const meal = data.meals?.[0];
      if (!meal) throw new Error('No recipe returned');

      const ingredients: string[] = [];
      for (let i = 1; i <= 20; i += 1) {
        const ing = meal[`strIngredient${i}`]?.trim();
        const meas = meal[`strMeasure${i}`]?.trim();
        if (ing) {
          ingredients.push(meas ? `${meas} ${ing}` : ing);
        }
      }

      setRecipe({
        id: meal.idMeal ?? 'meal',
        name: meal.strMeal ?? 'Cozy Dish',
        category: meal.strCategory ?? 'Recipe',
        area: meal.strArea ?? 'World',
        thumb: safeExternalHref(meal.strMealThumb ?? '') ?? undefined,
        instructions: (meal.strInstructions ?? '').trim(),
        ingredients,
      });
    } catch {
      setRecipeError('Could not load a live recipe right now (needs internet).');
    } finally {
      setRecipeLoading(false);
    }
  }, []);

  const loadArt = useCallback(async () => {
    artAttemptedRef.current = true;
    setArtLoading(true);
    setArtError(null);
    try {
      // Use Metropolitan Museum Open Access API (fast & reliable) with Art Institute fallback
      const page = 1 + Math.floor(Math.random() * 25);
      const res = await fetch(
        `https://api.artic.edu/api/v1/artworks?page=${page}&limit=10&fields=id,title,artist_display,date_display,medium_display,image_id`,
      );
      if (!res.ok) throw new Error('Art API error');
      const data = (await res.json()) as {
        data?: Array<{
          id: number;
          title: string;
          artist_display?: string;
          date_display?: string;
          medium_display?: string;
          image_id?: string | null;
        }>;
      };
      const withImages = (data.data ?? []).filter((a) => Boolean(a.image_id));
      const pick = withImages[Math.floor(Math.random() * withImages.length)];
      if (!pick || !pick.image_id) throw new Error('No artwork with image on this page');

      setArtwork({
        id: pick.id,
        title: pick.title || 'Untitled',
        artist: pick.artist_display || 'Unknown artist',
        date: pick.date_display || '',
        medium: pick.medium_display || '',
        imageUrl: `https://www.artic.edu/iiif/2/${pick.image_id}/full/843,/0/default.jpg`,
      });
    } catch {
      setArtError('Could not load museum artwork right now. Tap Explore Another to retry.');
    } finally {
      setArtLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'trivia' && !triviaAttemptedRef.current && triviaQueue.length === 0 && !triviaLoading) {
      void fetchTriviaBatch();
    }
    if (tab === 'recipe' && !recipeAttemptedRef.current && !recipe && !recipeLoading) {
      void loadRecipe();
    }
    if (tab === 'art' && !artAttemptedRef.current && !artwork && !artLoading) {
      void loadArt();
    }
  }, [tab, triviaQueue.length, triviaLoading, recipe, recipeLoading, artwork, artLoading, fetchTriviaBatch, loadRecipe, loadArt]);

  const currentTrivia = triviaQueue[triviaIndex] ?? null;

  const handleAnswer = (option: string) => {
    if (selectedAnswer || !currentTrivia) return;
    setSelectedAnswer(option);
    setScore((prev) => ({
      correct: prev.correct + (option === currentTrivia.correct ? 1 : 0),
      total: prev.total + 1,
    }));
  };

  return (
    <div className={styles.page}>
      <section className={styles.intro}>
        <div>
          <h2 className={styles.heading}>Brain &amp; Curiosity Lab</h2>
          <p className={styles.subtitle}>
            Train focus, reading speed, and mental agility offline — or explore live trivia,
            world recipes, and museum art.
          </p>
        </div>
        <StatusBadge tone="brand">
          <Sparkles size={12} aria-hidden="true" />
          Self-Improvement
        </StatusBadge>
      </section>

      <div className={styles.tabs} role="tablist" aria-label="Curiosity Lab sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'brain'}
          className={`${styles.tabBtn} ${tab === 'brain' ? styles.tabBtnActive : ''}`}
          onClick={() => setTab('brain')}
        >
          <Brain size={15} aria-hidden="true" />
          Brain Gym
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'speed'}
          className={`${styles.tabBtn} ${tab === 'speed' ? styles.tabBtnActive : ''}`}
          onClick={() => setTab('speed')}
        >
          <Zap size={15} aria-hidden="true" />
          Speed Reader
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'trivia'}
          className={`${styles.tabBtn} ${tab === 'trivia' ? styles.tabBtnActive : ''}`}
          onClick={() => setTab('trivia')}
        >
          <HelpCircle size={15} aria-hidden="true" />
          Trivia
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'recipe'}
          className={`${styles.tabBtn} ${tab === 'recipe' ? styles.tabBtnActive : ''}`}
          onClick={() => setTab('recipe')}
        >
          <ChefHat size={15} aria-hidden="true" />
          Recipes
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'art'}
          className={`${styles.tabBtn} ${tab === 'art' ? styles.tabBtnActive : ''}`}
          onClick={() => setTab('art')}
        >
          <Palette size={15} aria-hidden="true" />
          Museum Art
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'sound'}
          className={`${styles.tabBtn} ${tab === 'sound' ? styles.tabBtnActive : ''}`}
          onClick={() => setTab('sound')}
        >
          <Compass size={15} aria-hidden="true" />
          Focus Sounds
        </button>
      </div>

      {tab === 'brain' && (
        <section className={styles.card} aria-label="Brain Gym">
          <div className={styles.headerRow}>
            <div className={styles.buttonRow}>
              <button
                type="button"
                className={brainMode === 'stroop' ? styles.primaryBtn : styles.secondaryBtn}
                onClick={() => {
                  setBrainMode('stroop');
                  setBrainFeedback(null);
                }}
              >
                Focus Color Trap
              </button>
              <button
                type="button"
                className={brainMode === 'math' ? styles.primaryBtn : styles.secondaryBtn}
                onClick={() => {
                  setBrainMode('math');
                  setBrainFeedback(null);
                }}
              >
                Mental Math
              </button>
              <button
                type="button"
                className={sprintSeconds !== null && sprintSeconds > 0 ? styles.primaryBtn : styles.secondaryBtn}
                onClick={() => {
                  setSprintStats({ hits: 0, attempts: 0 });
                  setSprintSeconds(30);
                  setBrainFeedback('30-second sprint started!');
                }}
              >
                {sprintSeconds !== null && sprintSeconds > 0 ? `Sprint: ${sprintSeconds}s` : 'Start 30s Sprint'}
              </button>
            </div>
            <div className={styles.buttonRow}>
              <StatusBadge tone="brand">Streak: {brainStreak}</StatusBadge>
              <StatusBadge tone="info">Best: {brainBest}</StatusBadge>
            </div>
          </div>

          {sprintSeconds === 0 && (
            <p className={styles.alert} style={{ backgroundColor: 'var(--color-success-soft)', color: 'var(--color-success)' }}>
              Sprint complete! You scored {sprintStats.hits} / {sprintStats.attempts} (
              {sprintStats.attempts > 0 ? Math.round((sprintStats.hits / sprintStats.attempts) * 100) : 0}% accuracy).
            </p>
          )}

          {brainMode === 'stroop' ? (
            <div className={styles.stack}>
              <p className={styles.hint}>
                Tap the <strong>INK COLOR</strong> of the word below — ignore what the word spells!
              </p>
              <div className={styles.stroopWord} style={{ color: stroop.inkHex }}>
                {stroop.word}
              </div>
              <div className={styles.colorGrid}>
                {STROOP_COLORS.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    className={styles.secondaryBtn}
                    style={{ borderLeft: `6px solid ${c.hex}`, justifyContent: 'flex-start' }}
                    onClick={() => {
                      if (c.name === stroop.inkName) recordBrainWin();
                      else recordBrainMiss(stroop.inkName);
                      setStroop(makeStroopRound());
                    }}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className={styles.stack}>
              <div className={styles.headerRow}>
                <p className={styles.hint}>Solve cleanly in your head — difficulty scales with your streak!</p>
                <StatusBadge tone="warning">{mathRound.label}</StatusBadge>
              </div>
              <div className={styles.stroopWord}>{mathRound.prompt}</div>
              <div className={styles.colorGrid}>
                {mathRound.options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    className={styles.secondaryBtn}
                    style={{ fontSize: '1.1rem', padding: '0.85rem' }}
                    onClick={() => {
                      const nextStreak = opt === mathRound.answer ? brainStreak + 1 : 0;
                      if (opt === mathRound.answer) recordBrainWin();
                      else recordBrainMiss(String(mathRound.answer));
                      setMathRound(makeMathRound(nextStreak));
                    }}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {brainFeedback && <p className={styles.hint}>{brainFeedback}</p>}
        </section>
      )}

      {tab === 'speed' && (
        <section className={styles.card} aria-label="Speed Reader Trainer">
          <div className={styles.headerRow}>
            <div>
              <strong>Speed Reader · {passageTitle} ({wpm} WPM)</strong>
            </div>
            <div className={styles.buttonRow}>
              <StatusBadge tone="info">
                {Math.min(wordIndex + 1, words.length)} / {words.length}
              </StatusBadge>
              <button
                type="button"
                className={styles.secondaryBtn}
                disabled={loadingPassage}
                onClick={() => void loadInfinitePassage()}
              >
                <RefreshCw size={14} aria-hidden="true" />
                {loadingPassage ? 'Loading...' : 'New Live Topic'}
              </button>
            </div>
          </div>
          <p className={styles.hint}>
            Keep your eyes centered on the box below and let words flow one at a time to stop
            backtracking and train reading speed.
          </p>

          <div className={styles.rsvpBox}>
            <span className={styles.rsvpWord}>{words[wordIndex] ?? 'Done!'}</span>
          </div>

          <div className={styles.buttonRow}>
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={() => {
                if (wordIndex >= words.length - 1) setWordIndex(0);
                setRsvpPlaying((p) => !p);
              }}
            >
              {rsvpPlaying ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
              {rsvpPlaying ? 'Pause' : 'Start'}
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => {
                setRsvpPlaying(false);
                setWordIndex(0);
              }}
            >
              <RotateCcw size={15} aria-hidden="true" />
              Restart
            </button>
            <label className={styles.hint} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', flex: 1, minWidth: '180px' }}>
              Speed
              <input
                type="range"
                min={180}
                max={600}
                step={20}
                value={wpm}
                onChange={(e) => setWpm(Number(e.target.value))}
                style={{ flex: 1 }}
              />
            </label>
          </div>

          <textarea
            className={styles.textarea}
            value={passage}
            onChange={(e) => {
              setRsvpPlaying(false);
              setWordIndex(0);
              setPassage(e.target.value);
            }}
            placeholder="Paste any paragraph or study notes here to practice speed reading..."
          />
        </section>
      )}

      {tab === 'trivia' && (
        <section className={styles.card} aria-label="Live trivia">
          <div className={styles.headerRow}>
            <div className={styles.buttonRow}>
              <StatusBadge tone="info">
                Score: {score.correct} / {score.total}
              </StatusBadge>
              {triviaQueue.length > 0 && (
                <StatusBadge tone="neutral">
                  Deck: {triviaIndex + 1} / {triviaQueue.length}
                </StatusBadge>
              )}
            </div>
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={triviaLoading}
              onClick={handleNextTrivia}
            >
              <RefreshCw size={14} aria-hidden="true" />
              {triviaLoading
                ? 'Loading 10...'
                : triviaQueue.length === 0
                  ? 'Load Questions'
                  : 'Next Question'}
            </button>
          </div>

          {triviaError && <p className={styles.alert}>{triviaError}</p>}

          {currentTrivia && (
            <div className={styles.stack}>
              <div className={styles.metaRow}>
                <StatusBadge tone="warning">{currentTrivia.category}</StatusBadge>
                <StatusBadge tone="neutral">{currentTrivia.difficulty}</StatusBadge>
              </div>
              <h3 className={styles.question}>{currentTrivia.question}</h3>

              <div className={styles.optionList}>
                {currentTrivia.options.map((option) => {
                  const isChosen = selectedAnswer === option;
                  const isRight = option === currentTrivia.correct;
                  let extraClass = '';
                  if (selectedAnswer) {
                    if (isRight) extraClass = styles.optionCorrect;
                    else if (isChosen) extraClass = styles.optionWrong;
                  }
                  return (
                    <button
                      key={option}
                      type="button"
                      disabled={Boolean(selectedAnswer)}
                      className={`${styles.optionBtn} ${extraClass}`}
                      onClick={() => handleAnswer(option)}
                    >
                      <span>{option}</span>
                      {selectedAnswer && isRight && <CheckCircle2 size={16} aria-hidden="true" />}
                      {selectedAnswer && isChosen && !isRight && <XCircle size={16} aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {tab === 'recipe' && (
        <section className={styles.card} aria-label="Random recipe">
          <div className={styles.headerRow}>
            <strong>Discover a Real Dish to Cook</strong>
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={recipeLoading}
              onClick={() => void loadRecipe()}
            >
              <RefreshCw size={14} aria-hidden="true" />
              {recipeLoading ? 'Loading...' : 'New Recipe'}
            </button>
          </div>

          {recipeError && <p className={styles.alert}>{recipeError}</p>}

          {recipe && (
            <div className={styles.stack}>
              <div className={styles.recipeHero}>
                {recipe.thumb && (
                  <img src={recipe.thumb} alt={recipe.name} className={styles.recipeImg} />
                )}
                <div className={styles.stack}>
                  <div className={styles.metaRow}>
                    <StatusBadge tone="warning">{recipe.category}</StatusBadge>
                    <StatusBadge tone="info">{recipe.area}</StatusBadge>
                  </div>
                  <h3 className={styles.question}>{recipe.name}</h3>
                  <strong>Ingredients ({recipe.ingredients.length})</strong>
                  <ul className={styles.ingList}>
                    {recipe.ingredients.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <div>
                <strong>Steps</strong>
                <p className={styles.instructions}>{recipe.instructions}</p>
              </div>
            </div>
          )}
        </section>
      )}

      {tab === 'art' && (
        <section className={styles.card} aria-label="Museum art explorer">
          <div className={styles.headerRow}>
            <strong>Art Institute of Chicago Collection</strong>
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={artLoading}
              onClick={() => void loadArt()}
            >
              <RefreshCw size={14} aria-hidden="true" />
              {artLoading ? 'Loading...' : 'Explore Another'}
            </button>
          </div>

          {artError && <p className={styles.alert}>{artError}</p>}

          {artwork && (
            <div className={styles.stack}>
              {artwork.imageUrl && (
                <img src={artwork.imageUrl} alt={artwork.title} className={styles.artImg} />
              )}
              <h3 className={styles.question}>{artwork.title}</h3>
              <p className={styles.hint}>
                {artwork.artist}
                {artwork.date ? ` · ${artwork.date}` : ''}
              </p>
              {artwork.medium && <StatusBadge tone="neutral">{artwork.medium}</StatusBadge>}
            </div>
          )}
        </section>
      )}

      {tab === 'sound' && (
        <section className={styles.card} aria-label="Offline focus sounds">
          <div className={styles.headerRow}>
            <strong>Cozy Focus Sound Generator (100% Offline)</strong>
            <StatusBadge tone={soundPlaying ? 'success' : 'neutral'}>
              {soundPlaying ? `Playing: ${soundPlaying}` : 'Silent'}
            </StatusBadge>
          </div>
          <p className={styles.hint}>
            Synthesized live on your phone using Web Audio — zero audio files downloaded, zero ads,
            works completely offline while reading or studying.
          </p>

          <div className={styles.buttonRow}>
            <button
              type="button"
              className={soundPlaying === 'rain' ? styles.primaryBtn : styles.secondaryBtn}
              onClick={() => startSound('rain')}
            >
              {soundPlaying === 'rain' ? <VolumeX size={15} aria-hidden="true" /> : <Volume2 size={15} aria-hidden="true" />}
              {soundPlaying === 'rain' ? 'Stop Soft Rain' : 'Play Soft Rain'}
            </button>
            <button
              type="button"
              className={soundPlaying === 'brown' ? styles.primaryBtn : styles.secondaryBtn}
              onClick={() => startSound('brown')}
            >
              {soundPlaying === 'brown' ? <VolumeX size={15} aria-hidden="true" /> : <Volume2 size={15} aria-hidden="true" />}
              {soundPlaying === 'brown' ? 'Stop Warm Brown Noise' : 'Play Warm Brown Noise'}
            </button>
          </div>

          <label className={styles.hint} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', maxWidth: '300px' }}>
            Volume
            <input
              type="range"
              min={0.05}
              max={0.8}
              step={0.05}
              value={volume}
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
              style={{ flex: 1 }}
            />
          </label>
        </section>
      )}
    </div>
  );
}

export default CuriosityLabPage;
