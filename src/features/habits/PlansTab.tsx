import { useState, type FormEvent } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import { db, type PlanRecord } from '../../core/db/lifehubDb';
import { createId } from '../../core/utils/id';
import { StatusBadge } from '../../shared/components/StatusBadge';
import styles from './Planner.module.css';

const PLAN_CATEGORIES = ['Personal', 'Learning', 'Project', 'Health', 'Creative', 'Finance'];

interface PlansTabProps {
  plans: PlanRecord[];
  onChanged: () => Promise<void>;
}

export function PlansTab({ plans, onChanged }: PlansTabProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(PLAN_CATEGORIES[0]);
  const [targetDate, setTargetDate] = useState('');
  const [milestoneDrafts, setMilestoneDrafts] = useState<Record<string, string>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Give your plan or goal a title.');
      return;
    }

    const now = new Date().toISOString();
    try {
      await db.plans.add({
        id: createId(),
        title: trimmed,
        description: description.trim(),
        category,
        ...(targetDate ? { targetDate } : {}),
        status: 'active',
        milestones: [],
        createdAt: now,
        updatedAt: now,
      });
      setTitle('');
      setDescription('');
      setTargetDate('');
      await onChanged();
    } catch {
      setError('Could not save plan locally.');
    }
  };

  const handleAddMilestone = async (plan: PlanRecord, event: FormEvent) => {
    event.preventDefault();
    const draft = (milestoneDrafts[plan.id] ?? '').trim();
    if (!draft) return;

    try {
      await db.plans.update(plan.id, {
        milestones: [...plan.milestones, { id: createId(), title: draft, done: false }],
        updatedAt: new Date().toISOString(),
      });
      setMilestoneDrafts((prev) => ({ ...prev, [plan.id]: '' }));
      await onChanged();
    } catch {
      setError('Could not add milestone.');
    }
  };

  const handleToggleMilestone = async (plan: PlanRecord, milestoneId: string) => {
    const nextMilestones = plan.milestones.map((m) =>
      m.id === milestoneId ? { ...m, done: !m.done } : m,
    );
    try {
      await db.plans.update(plan.id, {
        milestones: nextMilestones,
        updatedAt: new Date().toISOString(),
      });
      await onChanged();
    } catch {
      setError('Could not update milestone.');
    }
  };

  const handleRemoveMilestone = async (plan: PlanRecord, milestoneId: string) => {
    try {
      await db.plans.update(plan.id, {
        milestones: plan.milestones.filter((m) => m.id !== milestoneId),
        updatedAt: new Date().toISOString(),
      });
      await onChanged();
    } catch {
      setError('Could not remove milestone.');
    }
  };

  const handleStatusChange = async (planId: string, status: PlanRecord['status']) => {
    try {
      await db.plans.update(planId, { status, updatedAt: new Date().toISOString() });
      await onChanged();
    } catch {
      setError('Could not update plan status.');
    }
  };

  const handleDelete = async (planId: string) => {
    try {
      await db.plans.delete(planId);
      setConfirmDeleteId(null);
      await onChanged();
    } catch {
      setError('Could not delete plan.');
    }
  };

  return (
    <div className={styles.stack}>
      <form className={styles.formCard} onSubmit={(event) => void handleCreate(event)}>
        <h3 className={styles.formTitle}>Start a Goal or Plan</h3>
        <div className={styles.field}>
          <label htmlFor="plan-title" className={styles.label}>
            Plan title
          </label>
          <input
            id="plan-title"
            type="text"
            className={styles.input}
            placeholder="e.g., Learn watercolor basics, Weekend home reset"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="plan-desc" className={styles.label}>
            Notes / Why this matters (optional)
          </label>
          <textarea
            id="plan-desc"
            className={styles.textarea}
            placeholder="Write a calm note about what success looks like..."
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>

        <div className={styles.row}>
          <div className={styles.field}>
            <label htmlFor="plan-category" className={styles.label}>
              Category
            </label>
            <select
              id="plan-category"
              className={styles.select}
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {PLAN_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.field}>
            <label htmlFor="plan-target" className={styles.label}>
              Target date (optional)
            </label>
            <input
              id="plan-target"
              type="date"
              className={styles.input}
              value={targetDate}
              onChange={(event) => setTargetDate(event.target.value)}
            />
          </div>
        </div>

        {error && (
          <p className={styles.errorText} role="alert">
            {error}
          </p>
        )}

        <div>
          <button type="submit" className={styles.primaryBtn}>
            <Plus size={16} aria-hidden="true" />
            Create Plan
          </button>
        </div>
      </form>

      {plans.length === 0 ? (
        <div className={styles.emptyState}>
          <strong>No plans yet</strong>
          <p>Break big ideas or weekly goals into calm, checkable milestones.</p>
        </div>
      ) : (
        plans.map((plan) => {
          const doneCount = plan.milestones.filter((m) => m.done).length;
          const pct =
            plan.milestones.length === 0
              ? 0
              : Math.round((doneCount / plan.milestones.length) * 100);

          return (
            <article key={plan.id} className={`${styles.itemCard} ${styles.itemCardLavender}`}>
              <div className={styles.itemHeader}>
                <div>
                  <h4 className={styles.itemTitle}>{plan.title}</h4>
                  <div className={styles.metaRow}>
                    <StatusBadge tone="info">{plan.category}</StatusBadge>
                    {plan.targetDate && <span>Target: {plan.targetDate}</span>}
                    <span>
                      {doneCount} / {plan.milestones.length} milestones ({pct}%)
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                  <select
                    className={styles.select}
                    aria-label={`Status for plan "${plan.title}"`}
                    style={{ width: 'auto', padding: '0.35rem 0.6rem', fontSize: '0.8rem' }}
                    value={plan.status}
                    onChange={(event) =>
                      void handleStatusChange(plan.id, event.target.value as PlanRecord['status'])
                    }
                  >
                    <option value="active">Active</option>
                    <option value="paused">Paused</option>
                    <option value="done">Done</option>
                  </select>

                  {confirmDeleteId === plan.id ? (
                    <>
                      <button
                        type="button"
                        className={styles.dangerBtn}
                        onClick={() => void handleDelete(plan.id)}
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
                    </>
                  ) : (
                    <button
                      type="button"
                      className={styles.iconBtn}
                      aria-label={`Delete plan "${plan.title}"`}
                      onClick={() => setConfirmDeleteId(plan.id)}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {plan.description && (
                <p style={{ fontSize: '0.88rem', color: 'var(--color-text-muted)' }}>
                  {plan.description}
                </p>
              )}

              <div className={styles.progressTrack}>
                <div
                  className={`${styles.progressFill} ${styles.progressFillLavender}`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className={styles.stepList}>
                {plan.milestones.map((m) => (
                  <div key={m.id} className={styles.stepItem}>
                    <button
                      type="button"
                      className={styles.stepCheck}
                      aria-pressed={m.done}
                      onClick={() => void handleToggleMilestone(plan, m.id)}
                    >
                      <span className={`${styles.checkCircle} ${m.done ? styles.checkCircleDone : ''}`}>
                        <Check size={14} strokeWidth={3} aria-hidden="true" />
                      </span>
                      <span className={m.done ? styles.itemTitleDone : ''}>{m.title}</span>
                    </button>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      aria-label={`Remove milestone "${m.title}"`}
                      onClick={() => void handleRemoveMilestone(plan, m.id)}
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>

              <form
                className={styles.inlineAddForm}
                onSubmit={(event) => void handleAddMilestone(plan, event)}
              >
                <input
                  type="text"
                  className={styles.input}
                  placeholder="Add a milestone step..."
                  value={milestoneDrafts[plan.id] ?? ''}
                  onChange={(event) =>
                    setMilestoneDrafts((prev) => ({ ...prev, [plan.id]: event.target.value }))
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
