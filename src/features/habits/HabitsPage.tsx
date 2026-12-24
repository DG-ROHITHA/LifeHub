import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Archive, ArchiveRestore, Check, Flame, Plus, Trash2 } from 'lucide-react';
import { db, type HabitLogRecord, type HabitRecord } from '../../core/db/lifehubDb';
import { StatusBadge } from '../../shared/components/StatusBadge';
import {
  computeCurrentStreak,
  getLast7Days,
  getTargetPerWeek,
  isScheduledForDate,
  toDateKey,
} from './habitUtils';
import styles from './HabitsPage.module.css';

const CATEGORIES = ['Health', 'Learning', 'Focus', 'Personal', 'Creative', 'Finance'];

const FREQUENCY_LABELS: Record<HabitRecord['frequency'], string> = {
  daily: 'Every day',
  weekdays: 'Weekdays',
  weekends: 'Weekends',
};

export function HabitsPage() {
  const [habits, setHabits] = useState<HabitRecord[]>([]);
  const [logs, setLogs] = useState<HabitLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [frequency, setFrequency] = useState<HabitRecord['frequency']>('daily');
  const [viewMode, setViewMode] = useState<'active' | 'all'>('active');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const todayKey = toDateKey();
  const last7Days = useMemo(() => getLast7Days(todayKey), [todayKey]);

  const loadData = async () => {
    const [habitRows, logRows] = await Promise.all([
      db.habits.orderBy('createdAt').toArray(),
      db.habitLogs.toArray(),
    ]);
    setHabits(habitRows);
    setLogs(logRows);
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([db.habits.orderBy('createdAt').toArray(), db.habitLogs.toArray()])
      .then(([habitRows, logRows]) => {
        if (!cancelled) {
          setHabits(habitRows);
          setLogs(logRows);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Could not load habits from local IndexedDB storage.');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const logsByHabit = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const log of logs) {
      let set = map.get(log.habitId);
      if (!set) {
        set = new Set<string>();
        map.set(log.habitId, set);
      }
      set.add(log.date);
    }
    return map;
  }, [logs]);

  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const scheduledToday = useMemo(
    () => activeHabits.filter((h) => isScheduledForDate(h.frequency, todayKey)),
    [activeHabits, todayKey],
  );
  const completedTodayCount = useMemo(
    () => scheduledToday.filter((h) => logsByHabit.get(h.id)?.has(todayKey)).length,
    [scheduledToday, logsByHabit, todayKey],
  );

  const visibleHabits = viewMode === 'active' ? activeHabits : habits;
  const progressPercent =
    scheduledToday.length === 0 ? 0 : Math.round((completedTodayCount / scheduledToday.length) * 100);

  const handleAddHabit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const trimmed = title.trim();
    if (!trimmed) {
      setError('Please enter a short habit name.');
      return;
    }
    if (trimmed.length > 80) {
      setError('Keep the habit name under 80 characters.');
      return;
    }

    const newHabit: HabitRecord = {
      id: crypto.randomUUID(),
      title: trimmed,
      category,
      frequency,
      targetPerWeek: getTargetPerWeek(frequency),
      createdAt: new Date().toISOString(),
      archived: false,
    };

    try {
      await db.habits.add(newHabit);
      setTitle('');
      await loadData();
    } catch {
      setError('Failed to save habit locally.');
    }
  };

  const handleToggleToday = async (habitId: string) => {
    setError(null);
    const logId = `${habitId}:${todayKey}`;
    const alreadyDone = logsByHabit.get(habitId)?.has(todayKey) ?? false;

    try {
      if (alreadyDone) {
        await db.habitLogs.delete(logId);
      } else {
        await db.habitLogs.put({
          id: logId,
          habitId,
          date: todayKey,
          completedAt: new Date().toISOString(),
        });
      }
      await loadData();
    } catch {
      setError('Could not update habit check-in.');
    }
  };

  const handleToggleArchive = async (habit: HabitRecord) => {
    setError(null);
    try {
      await db.habits.update(habit.id, { archived: !habit.archived });
      await loadData();
    } catch {
      setError('Could not update habit archive state.');
    }
  };

  const handleDeleteHabit = async (habitId: string) => {
    setError(null);
    try {
      await db.transaction('rw', db.habits, db.habitLogs, async () => {
        await db.habitLogs.where('habitId').equals(habitId).delete();
        await db.habits.delete(habitId);
      });
      setConfirmDeleteId(null);
      await loadData();
    } catch {
      setError('Could not delete habit.');
    }
  };

  return (
    <div className={styles.page}>
      <section className={styles.intro}>
        <div>
          <h2 className={styles.heading}>Habits &amp; Routines</h2>
          <p className={styles.subtitle}>
            Saved privately on your device in IndexedDB—works 100% offline and included in JSON
            backups.
          </p>
        </div>
        <StatusBadge tone="brand">Offline Ready</StatusBadge>
      </section>

      <section className={styles.progressCard} aria-label="Today's progress">
        <div className={styles.progressTop}>
          <span>Today&apos;s Progress ({todayKey})</span>
          <span>
            {completedTodayCount} / {scheduledToday.length} done ({progressPercent}%)
          </span>
        </div>
        <div className={styles.progressTrack} role="progressbar" aria-valuenow={progressPercent} aria-valuemin={0} aria-valuemax={100}>
          <div className={styles.progressFill} style={{ width: `${progressPercent}%` }} />
        </div>
      </section>

      <form className={styles.formCard} onSubmit={(event) => void handleAddHabit(event)}>
        <h3 className={styles.formTitle}>Add a New Habit</h3>
        <div className={styles.formGrid}>
          <div className={styles.field}>
            <label htmlFor="habit-title" className={styles.label}>
              Habit name
            </label>
            <input
              id="habit-title"
              type="text"
              maxLength={80}
              className={styles.input}
              placeholder="e.g., Walk 20 minutes, Read 10 pages"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>

          <div className={styles.field}>
            <label htmlFor="habit-category" className={styles.label}>
              Category
            </label>
            <select
              id="habit-category"
              className={styles.select}
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.field}>
            <label htmlFor="habit-frequency" className={styles.label}>
              Schedule
            </label>
            <select
              id="habit-frequency"
              className={styles.select}
              value={frequency}
              onChange={(event) => setFrequency(event.target.value as HabitRecord['frequency'])}
            >
              <option value="daily">Every day</option>
              <option value="weekdays">Weekdays</option>
              <option value="weekends">Weekends</option>
            </select>
          </div>

          <button type="submit" className={styles.addButton}>
            <Plus size={16} aria-hidden="true" />
            Add Habit
          </button>
        </div>

        {error && (
          <p className={styles.errorText} role="alert">
            {error}
          </p>
        )}
      </form>

      <div className={styles.filterBar}>
        <div className={styles.filterTabs} role="tablist" aria-label="Habit filter">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'active'}
            className={`${styles.tabButton} ${viewMode === 'active' ? styles.tabButtonActive : ''}`}
            onClick={() => setViewMode('active')}
          >
            Active ({activeHabits.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'all'}
            className={`${styles.tabButton} ${viewMode === 'all' ? styles.tabButtonActive : ''}`}
            onClick={() => setViewMode('all')}
          >
            All ({habits.length})
          </button>
        </div>
      </div>

      {loading ? (
        <div className={styles.emptyState}>
          <p>Loading your local habits...</p>
        </div>
      ) : visibleHabits.length === 0 ? (
        <div className={styles.emptyState}>
          <strong>No habits yet</strong>
          <p>Add your first small daily habit above to start building consistency.</p>
        </div>
      ) : (
        <section className={styles.list} aria-label="Habit list">
          {visibleHabits.map((habit) => {
            const completedDates = logsByHabit.get(habit.id) ?? new Set<string>();
            const doneToday = completedDates.has(todayKey);
            const streak = computeCurrentStreak(habit.frequency, completedDates, todayKey);
            const scheduled = isScheduledForDate(habit.frequency, todayKey);

            return (
              <article
                key={habit.id}
                className={`${styles.habitCard} ${doneToday ? styles.habitCardDone : ''} ${
                  habit.archived ? styles.habitCardArchived : ''
                }`}
              >
                <div className={styles.habitLeft}>
                  <button
                    type="button"
                    aria-pressed={doneToday}
                    aria-label={`Mark "${habit.title}" as ${doneToday ? 'not done' : 'done'} for today`}
                    className={`${styles.checkButton} ${doneToday ? styles.checkButtonDone : ''}`}
                    onClick={() => void handleToggleToday(habit.id)}
                  >
                    <Check size={18} strokeWidth={3} aria-hidden="true" />
                  </button>

                  <div className={styles.habitInfo}>
                    <h3 className={styles.habitName}>{habit.title}</h3>
                    <div className={styles.habitMeta}>
                      <StatusBadge tone="neutral">{habit.category}</StatusBadge>
                      <span>{FREQUENCY_LABELS[habit.frequency]}</span>
                      {!scheduled && !habit.archived && <span>· Rest day today</span>}
                      {habit.archived && <StatusBadge tone="warning">Archived</StatusBadge>}
                      {streak > 0 && (
                        <span className={styles.streakText}>
                          <Flame size={13} aria-hidden="true" />
                          {streak}-day streak
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className={styles.habitRight}>
                  <div className={styles.weekStrip} aria-label="Last 7 days">
                    {last7Days.map((day) => {
                      const done = completedDates.has(day.dateKey);
                      return (
                        <span
                          key={day.dateKey}
                          title={`${day.dateKey}: ${done ? 'Done' : 'Not logged'}`}
                          className={`${styles.dayDot} ${done ? styles.dayDotDone : ''} ${
                            day.isToday ? styles.dayDotToday : ''
                          }`}
                        >
                          {day.shortLabel}
                        </span>
                      );
                    })}
                  </div>

                  <div className={styles.actionRow}>
                    <button
                      type="button"
                      className={styles.iconAction}
                      aria-label={habit.archived ? `Restore "${habit.title}"` : `Archive "${habit.title}"`}
                      title={habit.archived ? 'Restore' : 'Archive'}
                      onClick={() => void handleToggleArchive(habit)}
                    >
                      {habit.archived ? (
                        <ArchiveRestore size={15} aria-hidden="true" />
                      ) : (
                        <Archive size={15} aria-hidden="true" />
                      )}
                    </button>

                    {confirmDeleteId === habit.id ? (
                      <>
                        <button
                          type="button"
                          className={styles.dangerButton}
                          onClick={() => void handleDeleteHabit(habit.id)}
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          className={styles.iconAction}
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          ×
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className={styles.iconAction}
                        aria-label={`Delete "${habit.title}"`}
                        title="Delete"
                        onClick={() => setConfirmDeleteId(habit.id)}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}

export default HabitsPage;
