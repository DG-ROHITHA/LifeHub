import { useState } from 'react';
import { Coffee, Compass, Feather, Flower2, Moon, RotateCcw, Sun } from 'lucide-react';
import { StatusBadge } from '../../shared/components/StatusBadge';
import styles from './RebootPage.module.css';

const PAIR_ICONS = [
  { key: 'coffee', label: 'Coffee', Icon: Coffee },
  { key: 'flower', label: 'Flower', Icon: Flower2 },
  { key: 'moon', label: 'Moon', Icon: Moon },
  { key: 'sun', label: 'Sun', Icon: Sun },
  { key: 'feather', label: 'Feather', Icon: Feather },
  { key: 'compass', label: 'Compass', Icon: Compass },
] as const;

interface TileCard {
  id: string;
  pairKey: string;
  label: string;
  matched: boolean;
}

function createShuffledDeck(): TileCard[] {
  const deck: TileCard[] = [];
  for (const item of PAIR_ICONS) {
    deck.push({ id: `${item.key}-a`, pairKey: item.key, label: item.label, matched: false });
    deck.push({ id: `${item.key}-b`, pairKey: item.key, label: item.label, matched: false });
  }
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function MemoryPuzzle() {
  const [cards, setCards] = useState<TileCard[]>(() => createShuffledDeck());
  const [openIds, setOpenIds] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const [locked, setLocked] = useState(false);

  const matchedCount = cards.filter((c) => c.matched).length / 2;
  const allMatched = matchedCount === PAIR_ICONS.length;

  const handleFlip = (card: TileCard) => {
    if (locked || card.matched || openIds.includes(card.id)) return;

    const nextOpen = [...openIds, card.id];
    setOpenIds(nextOpen);

    if (nextOpen.length === 2) {
      setMoves((prev) => prev + 1);
      const first = cards.find((c) => c.id === nextOpen[0]);
      if (first && first.pairKey === card.pairKey) {
        setCards((prev) =>
          prev.map((c) => (c.pairKey === card.pairKey ? { ...c, matched: true } : c)),
        );
        setOpenIds([]);
      } else {
        setLocked(true);
        window.setTimeout(() => {
          setOpenIds([]);
          setLocked(false);
        }, 650);
      }
    }
  };

  const handleRestart = () => {
    setCards(createShuffledDeck());
    setOpenIds([]);
    setMoves(0);
    setLocked(false);
  };

  return (
    <section className={styles.card} aria-label="Cozy memory match puzzle">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
        <div>
          <h3 className={styles.cardTitle}>Cozy Memory Match</h3>
          <p className={styles.hint}>A quiet 2-minute screen break with zero ads and zero scores to stress over.</p>
        </div>

        <div className={styles.buttonRow}>
          <StatusBadge tone="info">Moves: {moves}</StatusBadge>
          <StatusBadge tone="brand">
            Pairs: {matchedCount} / {PAIR_ICONS.length}
          </StatusBadge>
          <button type="button" className={styles.secondaryBtn} onClick={handleRestart}>
            <RotateCcw size={14} aria-hidden="true" />
            Shuffle
          </button>
        </div>
      </div>

      <div className={styles.puzzleGrid}>
        {cards.map((card) => {
          const isOpen = openIds.includes(card.id) || card.matched;
          const IconComponent = PAIR_ICONS.find((p) => p.key === card.pairKey)?.Icon ?? Compass;
          return (
            <button
              key={card.id}
              type="button"
              disabled={card.matched || locked}
              aria-label={isOpen ? card.label : 'Hidden tile'}
              className={`${styles.tile} ${isOpen ? styles.tileOpen : ''} ${
                card.matched ? styles.tileMatched : ''
              }`}
              onClick={() => handleFlip(card)}
            >
              {isOpen ? <IconComponent size={28} aria-hidden="true" /> : <span>?</span>}
            </button>
          );
        })}
      </div>

      {allMatched && (
        <p style={{ fontWeight: 600, color: 'var(--color-success)' }} role="status">
          Lovely! You found all {PAIR_ICONS.length} pairs in {moves} moves.
        </p>
      )}
    </section>
  );
}
