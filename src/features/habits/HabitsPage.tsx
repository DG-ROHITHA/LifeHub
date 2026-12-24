import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Archive,
  ArchiveRestore,
  Check,
  CheckSquare,
  Flame,
  ListChecks,
  Plus,
  Repeat,
  Target,
  Trash2,
} from 'lucide-react';
import {
  db,
  type HabitLogRecord,
  type HabitRecord,
  type PlanRecord,
  type RoutineLogRecord,
  type RoutineRecord,
  type TaskRecord,
} from '../../core/db/lifehubDb';
import { StatusBadge } from '../../shared/components/StatusBadge';
import { createId } from '../../core/utils/id';
import {
  computeCurrentStreak,
  getLast7Days,
  getTargetPerWeek,
  isScheduledForDate,
  toDateKey,
} from './habitUtils';
import { RoutinesTab } from './RoutinesTab';
import { TasksTab } from './TasksTab';
import { PlansTab } from './PlansTab';
import styles from './HabitsPage.module.css';

type PlannerTab = 'habits' | 'routines' | 'tasks' | 'plans';

const CATEGORIES = ['Health', 'Learning', 'Focus', 'Personal', 'Creative', 'Finance'];

const FREQUENCY_LABELS: Record<HabitRecord['frequency'], string> = {
  daily: 'Every day',
  weekdays: 'Weekdays',
  weekends: 'Weekends',
};

export function HabitsPage() {
  const [activeTab, setActiveTab] = useState<PlannerTab>('habits');
  const [habits, setHabits] = useState<HabitRecord[]>([]);
  const [logs, setLogs] = useState<HabitLogRecord[]>([]);
  const [routines, setRoutines] = useState<RoutineRecord[]>([]);
  const [routineLogs, setRoutineLogs] = useState<RoutineLogRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [plans, setPlans] = useState<PlanRecord[]>([]);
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
    const [habitRows, logRows, routineRows, routineLogRows, taskRows, planRows] =
      await Promise.all([
        db.habits.orderBy('createdAt').toArray(),
        db.habitLogs.toArray(),
        db.routines.orderBy('createdAt').toArray(),
        db.routineLogs.toArray(),
        db.tasks.orderBy('createdAt').reverse().toArray(),
        db.plans.orderBy('updatedAt').reverse().toArray(),
      ]);
    setHabits(habitRows);
    setLogs(logRows);
    setRoutines(routineRows);
    setRoutineLogs(routineLogRows);
    setTasks(taskRows);
    setPlans(planRows);
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      db.habits.orderBy('createdAt').toArray(),
      db.habitLogs.toArray(),
      db.routines.orderBy('createdAt').toArray(),
      db.routineLogs.toArray(),
      db.tasks.orderBy('createdAt').reverse().toArray(),
      db.plans.orderBy('updatedAt').reverse().toArray(),
    ])
      .then(([habitRows, logRows, routineRows, routineLogRows, taskRows, planRows]) => {
        if (!cancelled) {
          setHabits(habitRows);
          setLogs(logRows);
          setRoutines(routineRows);
          setRoutineLogs(routineLogRows);
          setTasks(taskRows);
          setPlans(planRows);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Could not load planner data from local IndexedDB storage.');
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

  const openTaskCount = useMemo(() => tasks.filter((t) => !t.completed).length, [tasks]);
  const activePlanCount = useMemo(() => plans.filter((p) => p.status === 'active').length, [plans]);
  const routineDoneToday = useMemo(() => {
    const set = new Set(routineLogs.filter((l) => l.date === todayKey).map((l) => `${l.routineId}:${l.stepId}`));
    return routines.reduce(
      (sum, r) => sum + r.steps.filter((s) => set.has(`${r.id}:${s.id}`)).length,
      0,
    );
  }, [routines, routineLogs, todayKey]);
  const routineTotalSteps = useMemo(
    () => routines.reduce((sum, r) => sum + r.steps.length, 0),
    [routines],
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
      id: createId(),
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
          <h2 className={styles.heading}>Habits, Routines &amp; Planner</h2>
          <p className={styles.subtitle}>
            Your calm all-in-one space for daily habits, step-by-step routines, tasks, and personal
            plans—saved privately offline.
          </p>
        </div>
        <StatusBadge tone="brand">100% Offline</StatusBadge>
      </section>

      <section className={styles.summaryGrid} aria-label="Planner overview">
        <div className={styles.summaryTile} style={{ borderTop: '3px solid var(--accent-sage)' }}>
          <span className={styles.summaryLabel}>Habits today</span>
          <strong className={styles.summaryValue}>
            {completedTodayCount} / {scheduledToday.length}
          </strong>
        </div>
        <div className={styles.summaryTile} style={{ borderTop: '3px solid var(--accent-terracotta)' }}>
          <span className={styles.summaryLabel}>Routine steps</span>
          <strong className={styles.summaryValue}>
            {routineDoneToday} / {routineTotalSteps}
          </strong>
        </div>
        <div className={styles.summaryTile} style={{ borderTop: '3px solid var(--accent-honey)' }}>
          <span className={styles.summaryLabel}>Open tasks</span>
          <strong className={styles.summaryValue}>{openTaskCount}</strong>
        </div>
        <div className={styles.summaryTile} style={{ borderTop: '3px solid var(--accent-lavender)' }}>
          <span className={styles.summaryLabel}>Active plans</span>
          <strong className={styles.summaryValue}>{activePlanCount}</strong>
        </div>
      </section>

      <div className={styles.plannerTabs} role="tablist" aria-label="Planner sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'habits'}
          className={`${styles.plannerTab} ${activeTab === 'habits' ? styles.plannerTabActive : ''}`}
          onClick={() => setActiveTab('habits')}
        >
          <CheckSquare size={15} aria-hidden="true" />
          Habits
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'routines'}
          className={`${styles.plannerTab} ${activeTab === 'routines' ? styles.plannerTabActive : ''}`}
          onClick={() => setActiveTab('routines')}
        >
          <Repeat size={15} aria-hidden="true" />
          Routines
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'tasks'}
          className={`${styles.plannerTab} ${activeTab === 'tasks' ? styles.plannerTabActive : ''}`}
          onClick={() => setActiveTab('tasks')}
        >
          <ListChecks size={15} aria-hidden="true" />
          Tasks
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'plans'}
          className={`${styles.plannerTab} ${activeTab === 'plans' ? styles.plannerTabActive : ''}`}
          onClick={() => setActiveTab('plans')}
        >
          <Target size={15} aria-hidden="true" />
          Plans
        </button>
      </div>

      {activeTab === 'routines' && (
        <RoutinesTab routines={routines} routineLogs={routineLogs} onChanged={loadData} />
      )}

      {activeTab === 'tasks' && <TasksTab tasks={tasks} onChanged={loadData} />}

      {activeTab === 'plans' && <PlansTab plans={plans} onChanged={loadData} />}

      {activeTab === 'habits' && (
        <>
          <section className={styles.progressCard} aria-label="Today's progress">
            <div className={styles.progressTop}>
              <span>Today&apos;s Habit Progress ({todayKey})</span>
              <span>
                {completedTodayCount} / {scheduledToday.length} done ({progressPercent}%)
              </span>
            </div>
            <div
              className={styles.progressTrack}
              role="progressbar"
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
            >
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
              <p>Loading your local planner...</p>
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
        </>
      )}
    </div>
  );
}

export default HabitsPage;
