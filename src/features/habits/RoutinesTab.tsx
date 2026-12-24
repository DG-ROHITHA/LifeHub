import { useMemo, useState, type FormEvent } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import { db, type RoutineLogRecord, type RoutineRecord } from '../../core/db/lifehubDb';
import { createId } from '../../core/utils/id';
import { StatusBadge } from '../../shared/components/StatusBadge';
import { toDateKey } from './habitUtils';
import styles from './Planner.module.css';

const TIME_LABELS: Record<RoutineRecord['timeOfDay'], string> = {
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
  custom: 'Anytime',
};

interface RoutinesTabProps {
  routines: RoutineRecord[];
  routineLogs: RoutineLogRecord[];
  onChanged: () => Promise<void>;
}

export function RoutinesTab({ routines, routineLogs, onChanged }: RoutinesTabProps) {
  const [name, setName] = useState('');
  const [timeOfDay, setTimeOfDay] = useState<RoutineRecord['timeOfDay']>('morning');
  const [firstStep, setFirstStep] = useState('');
  const [stepDrafts, setStepDrafts] = useState<Record<string, string>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const todayKey = toDateKey();

  const completedToday = useMemo(() => {
    const set = new Set<string>();
    for (const log of routineLogs) {
      if (log.date === todayKey) {
        set.add(`${log.routineId}:${log.stepId}`);
      }
    }
    return set;
  }, [routineLogs, todayKey]);

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Give your routine a name (e.g., Cozy Morning Reset).');
      return;
    }

    const steps = firstStep
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((title) => ({ id: createId(), title }));

    try {
      await db.routines.add({
        id: createId(),
        name: trimmedName,
        timeOfDay,
        steps,
        createdAt: new Date().toISOString(),
      });
      setName('');
      setFirstStep('');
      await onChanged();
    } catch {
      setError('Could not save routine locally.');
    }
  };

  const handleAddStep = async (routine: RoutineRecord, event: FormEvent) => {
    event.preventDefault();
    const draft = (stepDrafts[routine.id] ?? '').trim();
    if (!draft) return;

    try {
      await db.routines.update(routine.id, {
        steps: [...routine.steps, { id: createId(), title: draft }],
      });
      setStepDrafts((prev) => ({ ...prev, [routine.id]: '' }));
      await onChanged();
    } catch {
      setError('Could not add step.');
    }
  };

  const handleRemoveStep = async (routine: RoutineRecord, stepId: string) => {
    try {
      await db.transaction('rw', db.routines, db.routineLogs, async () => {
        await db.routines.update(routine.id, {
          steps: routine.steps.filter((s) => s.id !== stepId),
        });
        await db.routineLogs
          .where('routineId')
          .equals(routine.id)
          .and((log) => log.stepId === stepId)
          .delete();
      });
      await onChanged();
    } catch {
      setError('Could not remove step.');
    }
  };

  const handleToggleStep = async (routineId: string, stepId: string) => {
    const logId = `${routineId}:${stepId}:${todayKey}`;
    const done = completedToday.has(`${routineId}:${stepId}`);
    try {
      if (done) {
        await db.routineLogs.delete(logId);
      } else {
        await db.routineLogs.put({
          id: logId,
          routineId,
          stepId,
          date: todayKey,
          completedAt: new Date().toISOString(),
        });
      }
      await onChanged();
    } catch {
      setError('Could not update routine step.');
    }
  };

  const handleDeleteRoutine = async (routineId: string) => {
    try {
      await db.transaction('rw', db.routines, db.routineLogs, async () => {
        await db.routineLogs.where('routineId').equals(routineId).delete();
        await db.routines.delete(routineId);
      });
      setConfirmDeleteId(null);
      await onChanged();
    } catch {
      setError('Could not delete routine.');
    }
  };

  return (
    <div className={styles.stack}>
      <form className={styles.formCard} onSubmit={(event) => void handleCreate(event)}>
        <h3 className={styles.formTitle}>Create a Routine Checklist</h3>
        <div className={styles.row}>
          <div className={styles.field}>
            <label htmlFor="routine-name" className={styles.label}>
              Routine name
            </label>
            <input
              id="routine-name"
              type="text"
              className={styles.input}
              placeholder="e.g., Morning Start, Wind-Down"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>

          <div className={styles.field}>
            <label htmlFor="routine-time" className={styles.label}>
              Time of day
            </label>
            <select
              id="routine-time"
              className={styles.select}
              value={timeOfDay}
              onChange={(event) => setTimeOfDay(event.target.value as RoutineRecord['timeOfDay'])}
            >
              <option value="morning">Morning</option>
              <option value="afternoon">Afternoon</option>
              <option value="evening">Evening</option>
              <option value="custom">Anytime</option>
            </select>
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor="routine-steps" className={styles.label}>
            Starter steps (comma-separated, optional)
          </label>
          <input
            id="routine-steps"
            type="text"
            className={styles.input}
            placeholder="e.g., Drink water, Stretch 5 min, Plan top 3 tasks"
            value={firstStep}
            onChange={(event) => setFirstStep(event.target.value)}
          />
        </div>

        {error && (
          <p className={styles.errorText} role="alert">
            {error}
          </p>
        )}

        <div>
          <button type="submit" className={styles.primaryBtn}>
            <Plus size={16} aria-hidden="true" />
            Save Routine
          </button>
        </div>
      </form>

      {routines.length === 0 ? (
        <div className={styles.emptyState}>
          <strong>No routines yet</strong>
          <p>Bundle small steps together (like morning tea, stretching, and planning your day).</p>
        </div>
      ) : (
        routines.map((routine) => {
          const doneCount = routine.steps.filter((s) =>
            completedToday.has(`${routine.id}:${s.id}`),
          ).length;
          const pct =
            routine.steps.length === 0 ? 0 : Math.round((doneCount / routine.steps.length) * 100);

          return (
            <article key={routine.id} className={`${styles.itemCard} ${styles.itemCardTerracotta}`}>
              <div className={styles.itemHeader}>
                <div>
                  <h4 className={styles.itemTitle}>{routine.name}</h4>
                  <div className={styles.metaRow}>
                    <StatusBadge tone="warning">{TIME_LABELS[routine.timeOfDay]}</StatusBadge>
                    <span>
                      {doneCount} / {routine.steps.length} steps today ({pct}%)
                    </span>
                  </div>
                </div>

                {confirmDeleteId === routine.id ? (
                  <div style={{ display: 'flex', gap: '0.35rem' }}>
                    <button
                      type="button"
                      className={styles.dangerBtn}
                      onClick={() => void handleDeleteRoutine(routine.id)}
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      onClick={() => setConfirmDeleteId(null)}
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className={styles.iconBtn}
                    aria-label={`Delete routine "${routine.name}"`}
                    onClick={() => setConfirmDeleteId(routine.id)}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className={styles.progressTrack}>
                <div
                  className={`${styles.progressFill} ${styles.progressFillTerracotta}`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className={styles.stepList}>
                {routine.steps.map((step) => {
                  const isDone = completedToday.has(`${routine.id}:${step.id}`);
                  return (
                    <div key={step.id} className={styles.stepItem}>
                      <button
                        type="button"
                        className={styles.stepCheck}
                        aria-pressed={isDone}
                        onClick={() => void handleToggleStep(routine.id, step.id)}
                      >
                        <span
                          className={`${styles.checkCircle} ${isDone ? styles.checkCircleDone : ''}`}
                        >
                          <Check size={14} strokeWidth={3} aria-hidden="true" />
                        </span>
                        <span className={isDone ? styles.itemTitleDone : ''}>{step.title}</span>
                      </button>

                      <button
                        type="button"
                        className={styles.iconBtn}
                        aria-label={`Remove step "${step.title}"`}
                        onClick={() => void handleRemoveStep(routine, step.id)}
                      >
                        <X size={14} aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <form
                className={styles.inlineAddForm}
                onSubmit={(event) => void handleAddStep(routine, event)}
              >
                <input
                  type="text"
                  className={styles.input}
                  placeholder="Add another step..."
                  value={stepDrafts[routine.id] ?? ''}
                  onChange={(event) =>
                    setStepDrafts((prev) => ({ ...prev, [routine.id]: event.target.value }))
                  }
                />
                <button type="submit" className={styles.secondaryBtn}>
                  <Plus size={14} aria-hidden="true" />
                  Add
                </button>
              </form>
            </article>
          );
        })
      )}
    </div>
  );
}
