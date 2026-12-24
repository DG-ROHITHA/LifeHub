import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChefHat,
  Compass,
  HelpCircle,
  Palette,
  RefreshCw,
  Sparkles,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { safeExternalHref } from '../../core/security/sanitize';
import { StatusBadge } from '../../shared/components/StatusBadge';
import styles from './CuriosityLabPage.module.css';

type LabTab = 'trivia' | 'recipe' | 'art' | 'sound';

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

function decodeHtmlEntities(input: string): string {
  if (typeof document === 'undefined') return input;
  const el = document.createElement('textarea');
  el.innerHTML = input;
  return el.value;
}

export function CuriosityLabPage() {
  const [tab, setTab] = useState<LabTab>('trivia');

  // Trivia state
  const [trivia, setTrivia] = useState<TriviaQuestion | null>(null);
  const [triviaLoading, setTriviaLoading] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [score, setScore] = useState({ correct: 0, total: 0 });
  const [triviaError, setTriviaError] = useState<string | null>(null);

  // Recipe state
  const [recipe, setRecipe] = useState<MealRecipe | null>(null);
  const [recipeLoading, setRecipeLoading] = useState(false);
  const [recipeError, setRecipeError] = useState<string | null>(null);

  // Art state
  const [artwork, setArtwork] = useState<Artwork | null>(null);
  const [artLoading, setArtLoading] = useState(false);
  const [artError, setArtError] = useState<string | null>(null);

  // Offline Ambient Sound Generator (Web Audio API — zero network needed!)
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

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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
        // Softer filtered rain hiss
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

  const loadTrivia = useCallback(async () => {
    setTriviaLoading(true);
    setTriviaError(null);
    setSelectedAnswer(null);
    try {
      const res = await fetch('https://opentdb.com/api.php?amount=1&type=multiple');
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
      const item = data.results?.[0];
      if (!item) throw new Error('No question returned');

      const correct = decodeHtmlEntities(item.correct_answer);
      const options = [...item.incorrect_answers.map(decodeHtmlEntities), correct].sort(
        () => Math.random() - 0.5,
      );

      setTrivia({
        category: decodeHtmlEntities(item.category),
        difficulty: item.difficulty,
        question: decodeHtmlEntities(item.question),
        correct,
        options,
      });
    } catch {
      setTriviaError('Could not load live trivia (needs internet). Try the Offline Sound Mixer tab!');
    } finally {
      setTriviaLoading(false);
    }
  }, []);

  const loadRecipe = useCallback(async () => {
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
    setArtLoading(true);
    setArtError(null);
    try {
      const page = 1 + Math.floor(Math.random() * 40);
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
      const pick = withImages[Math.floor(Math.random() * withImages.length)] ?? data.data?.[0];
      if (!pick) throw new Error('No artwork found');

      setArtwork({
        id: pick.id,
        title: pick.title || 'Untitled',
        artist: pick.artist_display || 'Unknown artist',
        date: pick.date_display || '',
        medium: pick.medium_display || '',
        imageUrl: pick.image_id
          ? `https://www.artic.edu/iiif/2/${pick.image_id}/full/843,/0/default.jpg`
          : undefined,
      });
    } catch {
      setArtError('Could not load museum artwork right now (needs internet).');
    } finally {
      setArtLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'trivia' && !trivia && !triviaLoading) void loadTrivia();
    if (tab === 'recipe' && !recipe && !recipeLoading) void loadRecipe();
    if (tab === 'art' && !artwork && !artLoading) void loadArt();
  }, [tab, trivia, triviaLoading, recipe, recipeLoading, artwork, artLoading, loadTrivia, loadRecipe, loadArt]);

  const handleAnswer = (option: string) => {
    if (selectedAnswer || !trivia) return;
    setSelectedAnswer(option);
    setScore((prev) => ({
      correct: prev.correct + (option === trivia.correct ? 1 : 0),
      total: prev.total + 1,
    }));
  };

  return (
    <div className={styles.page}>
      <section className={styles.intro}>
        <div>
          <h2 className={styles.heading}>Curiosity Lab</h2>
          <p className={styles.subtitle}>
            Replace mindless scrolling with live brain teasers, real world recipes, museum art, and
            an offline cozy sound generator.
          </p>
        </div>
        <StatusBadge tone="brand">
          <Sparkles size={12} aria-hidden="true" />
          Live &amp; Ad-Free
        </StatusBadge>
      </section>

      <div className={styles.tabs} role="tablist" aria-label="Curiosity Lab sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'trivia'}
          className={`${styles.tabBtn} ${tab === 'trivia' ? styles.tabBtnActive : ''}`}
          onClick={() => setTab('trivia')}
        >
          <HelpCircle size={15} aria-hidden="true" />
          Live Trivia
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'recipe'}
          className={`${styles.tabBtn} ${tab === 'recipe' ? styles.tabBtnActive : ''}`}
          onClick={() => setTab('recipe')}
        >
          <ChefHat size={15} aria-hidden="true" />
          Random Recipe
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
          Focus Sounds (Offline)
        </button>
      </div>

      {tab === 'trivia' && (
        <section className={styles.card} aria-label="Live trivia">
          <div className={styles.headerRow}>
            <StatusBadge tone="info">
              Score: {score.correct} / {score.total}
            </StatusBadge>
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={triviaLoading}
              onClick={() => void loadTrivia()}
            >
              <RefreshCw size={14} aria-hidden="true" />
              {triviaLoading ? 'Loading...' : 'Next Question'}
            </button>
          </div>

          {triviaError && <p className={styles.alert}>{triviaError}</p>}

          {trivia && (
            <div className={styles.stack}>
              <div className={styles.metaRow}>
                <StatusBadge tone="warning">{trivia.category}</StatusBadge>
                <StatusBadge tone="neutral">{trivia.difficulty}</StatusBadge>
              </div>
              <h3 className={styles.question}>{trivia.question}</h3>

              <div className={styles.optionList}>
                {trivia.options.map((option) => {
                  const isChosen = selectedAnswer === option;
                  const isRight = option === trivia.correct;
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
            Synthesized live on your device using Web Audio — zero audio files downloaded, zero ads,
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
