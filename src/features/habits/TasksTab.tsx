import { useMemo, useState, type FormEvent } from 'react';
import { Calendar, Check, Plus, Trash2 } from 'lucide-react';
import { db, type TaskRecord } from '../../core/db/lifehubDb';
import { createId } from '../../core/utils/id';
import { StatusBadge, type BadgeTone } from '../../shared/components/StatusBadge';
import styles from './Planner.module.css';

const PRIORITY_TONE: Record<TaskRecord['priority'], BadgeTone> = {
  low: 'neutral',
  medium: 'warning',
  high: 'brand',
};

const TASK_CATEGORIES = ['Personal', 'Work', 'Study', 'Home', 'Errands', 'Health'];

interface TasksTabProps {
  tasks: TaskRecord[];
  onChanged: () => Promise<void>;
}

export function TasksTab({ tasks, onChanged }: TasksTabProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(TASK_CATEGORIES[0]);
  const [priority, setPriority] = useState<TaskRecord['priority']>('medium');
  const [dueDate, setDueDate] = useState('');
  const [filter, setFilter] = useState<'open' | 'done' | 'all'>('open');
  const [error, setError] = useState<string | null>(null);

  const visibleTasks = useMemo(() => {
    const filtered = tasks.filter((task) => {
      if (filter === 'open') return !task.completed;
      if (filter === 'done') return task.completed;
      return true;
    });
    const priorityRank = { high: 0, medium: 1, low: 2 };
    return [...filtered].sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      return priorityRank[a.priority] - priorityRank[b.priority];
    });
  }, [tasks, filter]);

  const openCount = tasks.filter((t) => !t.completed).length;
  const doneCount = tasks.length - openCount;

  const handleAdd = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Enter a short task description.');
      return;
    }

    try {
      await db.tasks.add({
        id: createId(),
        title: trimmed,
        category,
        priority,
        ...(dueDate ? { dueDate } : {}),
        completed: false,
        createdAt: new Date().toISOString(),
      });
      setTitle('');
      setDueDate('');
      await onChanged();
    } catch {
      setError('Could not save task locally.');
    }
  };

  const handleToggle = async (task: TaskRecord) => {
    try {
      await db.tasks.update(task.id, {
        completed: !task.completed,
        completedAt: !task.completed ? new Date().toISOString() : undefined,
      });
      await onChanged();
    } catch {
      setError('Could not update task.');
    }
  };

  const handleDelete = async (taskId: string) => {
    try {
      await db.tasks.delete(taskId);
      await onChanged();
    } catch {
      setError('Could not delete task.');
    }
  };

  return (
    <div className={styles.stack}>
      <form className={styles.formCard} onSubmit={(event) => void handleAdd(event)}>
        <h3 className={styles.formTitle}>Add a Task</h3>
        <div className={styles.field}>
          <label htmlFor="task-title" className={styles.label}>
            What needs doing?
          </label>
          <input
            id="task-title"
            type="text"
            className={styles.input}
            placeholder="e.g., Renew library book, organize downloads folder"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>

        <div className={styles.row}>
          <div className={styles.field}>
            <label htmlFor="task-category" className={styles.label}>
              Category
            </label>
            <select
              id="task-category"
              className={styles.select}
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {TASK_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.field}>
            <label htmlFor="task-priority" className={styles.label}>
              Priority
            </label>
            <select
              id="task-priority"
              className={styles.select}
              value={priority}
              onChange={(event) => setPriority(event.target.value as TaskRecord['priority'])}
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          <div className={styles.field}>
            <label htmlFor="task-due" className={styles.label}>
              Due date (optional)
            </label>
            <input
              id="task-due"
              type="date"
              className={styles.input}
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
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
            Add Task
          </button>
        </div>
      </form>

      <div className={styles.filterTabs} role="tablist" aria-label="Filter tasks">
        <button
          type="button"
          role="tab"
          aria-selected={filter === 'open'}
          className={`${styles.filterBtn} ${filter === 'open' ? styles.filterBtnActive : ''}`}
          onClick={() => setFilter('open')}
        >
          Open ({openCount})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={filter === 'done'}
          className={`${styles.filterBtn} ${filter === 'done' ? styles.filterBtnActive : ''}`}
          onClick={() => setFilter('done')}
        >
          Done ({doneCount})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={filter === 'all'}
          className={`${styles.filterBtn} ${filter === 'all' ? styles.filterBtnActive : ''}`}
          onClick={() => setFilter('all')}
        >
          All ({tasks.length})
        </button>
      </div>

      {visibleTasks.length === 0 ? (
        <div className={styles.emptyState}>
          <strong>{filter === 'open' ? 'All caught up!' : 'No tasks here yet'}</strong>
          <p>Capture one-off to-dos here so they stay out of your head.</p>
        </div>
      ) : (
        visibleTasks.map((task) => (
          <article key={task.id} className={`${styles.itemCard} ${styles.itemCardHoney}`}>
            <div className={styles.stepItem} style={{ background: 'transparent', border: 'none', padding: 0 }}>
              <button
                type="button"
                className={styles.stepCheck}
                aria-pressed={task.completed}
                onClick={() => void handleToggle(task)}
              >
                <span
                  className={`${styles.checkCircle} ${task.completed ? styles.checkCircleDone : ''}`}
                >
                  <Check size={14} strokeWidth={3} aria-hidden="true" />
                </span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  <span className={`${styles.itemTitle} ${task.completed ? styles.itemTitleDone : ''}`}>
                    {task.title}
                  </span>
                  <div className={styles.metaRow}>
                    <StatusBadge tone={PRIORITY_TONE[task.priority]}>
                      {task.priority} priority
                    </StatusBadge>
                    <StatusBadge tone="neutral">{task.category}</StatusBadge>
                    {task.dueDate && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                        <Calendar size={12} aria-hidden="true" />
                        Due {task.dueDate}
                      </span>
                    )}
                  </div>
                </div>
              </button>

              <button
                type="button"
                className={styles.iconBtn}
                aria-label={`Delete task "${task.title}"`}
                onClick={() => void handleDelete(task.id)}
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>
          </article>
        ))
      )}
    </div>
  );
}
