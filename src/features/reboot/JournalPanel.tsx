import { useEffect, useState, type FormEvent } from 'react';
import { BookOpen, Trash2 } from 'lucide-react';
import { db, type JournalEntryRecord } from '../../core/db/lifehubDb';
import { createId } from '../../core/utils/id';
import { StatusBadge } from '../../shared/components/StatusBadge';
import styles from './RebootPage.module.css';

const MOODS = ['Calm', 'Grateful', 'Inspired', 'Tired', 'Reflective', 'Joyful'];

export function JournalPanel() {
  const [entries, setEntries] = useState<JournalEntryRecord[]>([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [mood, setMood] = useState(MOODS[0]);
  const [error, setError] = useState<string | null>(null);

  const loadEntries = async () => {
    const rows = await db.journalEntries.orderBy('createdAt').reverse().toArray();
    setEntries(rows);
  };

  useEffect(() => {
    let cancelled = false;
    db.journalEntries
      .orderBy('createdAt')
      .reverse()
      .toArray()
      .then((rows) => {
        if (!cancelled) setEntries(rows);
      })
      .catch(() => {
        if (!cancelled) setError('Could not load journal entries.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!content.trim()) {
      setError('Write at least a sentence before saving.');
      return;
    }

    const now = new Date().toISOString();
    try {
      await db.journalEntries.add({
        id: createId(),
        title: title.trim() || `Note · ${now.slice(0, 10)}`,
        content: content.trim(),
        mood,
        createdAt: now,
        updatedAt: now,
      });
      setTitle('');
      setContent('');
      await loadEntries();
    } catch {
      setError('Could not save journal entry locally.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await db.journalEntries.delete(id);
      await loadEntries();
    } catch {
      setError('Could not delete journal entry.');
    }
  };

  return (
    <div className={styles.twoCol}>
      <form className={styles.card} onSubmit={(event) => void handleSave(event)}>
        <h3 className={styles.cardTitle}>Private Journal Entry</h3>
        <div className={styles.field}>
          <label htmlFor="journal-title" className={styles.label}>
            Title (optional)
          </label>
          <input
            id="journal-title"
            type="text"
            className={styles.input}
            placeholder="e.g., Quiet afternoon reset"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="journal-mood" className={styles.label}>
            Mood
          </label>
          <select
            id="journal-mood"
            className={styles.select}
            value={mood}
            onChange={(event) => setMood(event.target.value)}
          >
            {MOODS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.field}>
          <label htmlFor="journal-content" className={styles.label}>
            Your thoughts
          </label>
          <textarea
            id="journal-content"
            className={styles.textarea}
            placeholder="Write freely—saved only in your local IndexedDB database..."
            value={content}
            onChange={(event) => setContent(event.target.value)}
          />
        </div>

        {error && (
          <p className={styles.hint} style={{ color: 'var(--color-danger)' }} role="alert">
            {error}
          </p>
        )}

        <div>
          <button type="submit" className={styles.primaryBtn}>
            <BookOpen size={16} aria-hidden="true" />
            Save Entry
          </button>
        </div>
      </form>

      <section className={styles.card} aria-label="Saved journal entries">
        <h3 className={styles.cardTitle}>Saved Entries ({entries.length})</h3>
        {entries.length === 0 ? (
          <p className={styles.hint}>
            No journal entries yet. Your saved notes appear here and are included in JSON backups.
          </p>
        ) : (
          <div className={styles.journalList}>
            {entries.map((entry) => (
              <article key={entry.id} className={styles.journalItem}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'center' }}>
                  <strong>{entry.title}</strong>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    style={{ padding: '0.3rem 0.5rem' }}
                    aria-label={`Delete journal entry "${entry.title}"`}
                    onClick={() => void handleDelete(entry.id)}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  {entry.mood && <StatusBadge tone="brand">{entry.mood}</StatusBadge>}
                  <span className={styles.hint}>{entry.createdAt.slice(0, 10)}</span>
                </div>
                <p style={{ fontSize: '0.9rem', whiteSpace: 'pre-wrap' }}>{entry.content}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
