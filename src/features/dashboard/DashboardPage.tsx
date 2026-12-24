import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CheckSquare,
  FileText,
  FlaskConical,
  ListChecks,
  Repeat,
  Send,
  Settings,
  Sparkles,
} from 'lucide-react';
import { db } from '../../core/db/lifehubDb';
import { isScheduledForDate, toDateKey } from '../habits/habitUtils';
import { StatusBadge } from '../../shared/components/StatusBadge';
import styles from './DashboardPage.module.css';

function getGreeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

interface DashboardSummary {
  habitsDone: number;
  habitsScheduled: number;
  routineStepsDone: number;
  routineStepsTotal: number;
  openTasks: number;
  savedBooks: number;
}

export function DashboardPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);

  useEffect(() => {
    let cancelled = false;
    const todayKey = toDateKey();

    Promise.all([
      db.habits.toArray(),
      db.habitLogs.where('date').equals(todayKey).toArray(),
      db.routines.toArray(),
      db.routineLogs.where('date').equals(todayKey).toArray(),
      db.tasks.toArray(),
      db.savedBooks.count(),
    ])
      .then(([habits, habitLogs, routines, routineLogs, tasks, savedBooks]) => {
        if (cancelled) return;
        const activeHabits = habits.filter((h) => !h.archived);
        const scheduled = activeHabits.filter((h) => isScheduledForDate(h.frequency, todayKey));
        const doneHabitIds = new Set(habitLogs.map((l) => l.habitId));
        const habitsDone = scheduled.filter((h) => doneHabitIds.has(h.id)).length;

        const doneStepKeys = new Set(routineLogs.map((l) => `${l.routineId}:${l.stepId}`));
        const routineStepsDone = routines.reduce(
          (sum, r) => sum + r.steps.filter((s) => doneStepKeys.has(`${r.id}:${s.id}`)).length,
          0,
        );
        const routineStepsTotal = routines.reduce((sum, r) => sum + r.steps.length, 0);

        setSummary({
          habitsDone,
          habitsScheduled: scheduled.length,
          routineStepsDone,
          routineStepsTotal,
          openTasks: tasks.filter((t) => !t.completed).length,
          savedBooks,
        });
      })
      .catch(() => {
        if (!cancelled) setSummary(null);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const now = new Date();
  const formattedDate = now.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-label="Welcome">
        <span className={styles.dateLabel}>{formattedDate}</span>
        <h2 className={styles.greeting}>{getGreeting(now.getHours())}, welcome to LifeHub.</h2>
        <p className={styles.subtitle}>
          Your cozy, ad-free personal space for planning, reading, discovering, and sharing files.
        </p>
      </section>

      <section className={styles.statsGrid} aria-label="Daily overview">
        <div className={styles.statCard} style={{ borderTop: '3px solid var(--accent-sage)' }}>
          <span className={styles.statLabel}>
            <CheckSquare size={15} aria-hidden="true" />
            Habits Today
          </span>
          <strong className={styles.statValue}>
            {summary ? `${summary.habitsDone} / ${summary.habitsScheduled}` : '—'}
          </strong>
        </div>

        <div className={styles.statCard} style={{ borderTop: '3px solid var(--accent-terracotta)' }}>
          <span className={styles.statLabel}>
            <Repeat size={15} aria-hidden="true" />
            Routines
          </span>
          <strong className={styles.statValue}>
            {summary ? `${summary.routineStepsDone} / ${summary.routineStepsTotal}` : '—'}
          </strong>
        </div>

        <div className={styles.statCard} style={{ borderTop: '3px solid var(--accent-honey)' }}>
          <span className={styles.statLabel}>
            <ListChecks size={15} aria-hidden="true" />
            Open Tasks
          </span>
          <strong className={styles.statValue}>{summary ? summary.openTasks : '—'}</strong>
        </div>

        <div className={styles.statCard} style={{ borderTop: '3px solid var(--accent-lavender)' }}>
          <span className={styles.statLabel}>
            <BookOpen size={15} aria-hidden="true" />
            Bookshelf
          </span>
          <strong className={styles.statValue}>{summary ? summary.savedBooks : '—'}</strong>
        </div>
      </section>

      <section className={styles.section} aria-label="Your spaces">
        <div className={styles.sectionHeader}>
          <h3 className={styles.sectionTitle}>Explore Your Spaces</h3>
          <StatusBadge tone="success">Ad-Free &amp; Private</StatusBadge>
        </div>

        <div className={styles.cardGrid}>
          <Link to="/curiosity" className={styles.actionCard}>
            <div className={styles.actionHeader}>
              <span
                className={styles.actionIcon}
                style={{ backgroundColor: 'var(--accent-sky-soft)', color: 'var(--accent-sky)' }}
                aria-hidden="true"
              >
                <FlaskConical size={18} />
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </div>
            <h4 className={styles.actionTitle}>Curiosity Lab</h4>
            <p className={styles.actionText}>
              Live trivia quizzes, random world recipes, museum art, and offline focus sounds.
            </p>
          </Link>

          <Link to="/library" className={styles.actionCard}>
            <div className={styles.actionHeader}>
              <span
                className={styles.actionIcon}
                style={{ backgroundColor: 'var(--accent-lavender-soft)', color: 'var(--accent-lavender)' }}
                aria-hidden="true"
              >
                <BookOpen size={18} />
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </div>
            <h4 className={styles.actionTitle}>Library, Books &amp; News</h4>
            <p className={styles.actionText}>
              Download &amp; read free books offline, explore live tech/history stories, and listen with TTS.
            </p>
          </Link>

          <Link to="/drop" className={styles.actionCard}>
            <div className={styles.actionHeader}>
              <span
                className={styles.actionIcon}
                style={{ backgroundColor: 'var(--accent-sky-soft)', color: 'var(--accent-sky)' }}
                aria-hidden="true"
              >
                <Send size={18} />
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </div>
            <h4 className={styles.actionTitle}>LifeHub Drop</h4>
            <p className={styles.actionText}>
              6-digit QR pairing &amp; Air Grab P2P file transfer directly between phones.
            </p>
          </Link>

          <Link to="/habits" className={styles.actionCard}>
            <div className={styles.actionHeader}>
              <span
                className={styles.actionIcon}
                style={{ backgroundColor: 'var(--accent-sage-soft)', color: 'var(--accent-sage)' }}
                aria-hidden="true"
              >
                <CheckSquare size={18} />
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </div>
            <h4 className={styles.actionTitle}>Habits, Routines &amp; Planner</h4>
            <p className={styles.actionText}>
              Daily habits, morning/evening routines, prioritized tasks, and milestone plans.
            </p>
          </Link>

          <Link to="/reboot" className={styles.actionCard}>
            <div className={styles.actionHeader}>
              <span
                className={styles.actionIcon}
                style={{ backgroundColor: 'var(--accent-terracotta-soft)', color: 'var(--accent-terracotta)' }}
                aria-hidden="true"
              >
                <Sparkles size={18} />
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </div>
            <h4 className={styles.actionTitle}>LifeHub Reboot</h4>
            <p className={styles.actionText}>
              Fresh anti-doomscrolling ideas, sketch pad, private journal, memory puzzle, and timer.
            </p>
          </Link>

          <Link to="/reader" className={styles.actionCard}>
            <div className={styles.actionHeader}>
              <span
                className={styles.actionIcon}
                style={{ backgroundColor: 'var(--accent-honey-soft)', color: 'var(--accent-honey)' }}
                aria-hidden="true"
              >
                <FileText size={18} />
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </div>
            <h4 className={styles.actionTitle}>Universal Document Reader</h4>
            <p className={styles.actionText}>
              Open PDF, DOCX, XLSX, CSV, text, images, audio, and video privately offline.
            </p>
          </Link>

          <Link to="/settings" className={styles.actionCard}>
            <div className={styles.actionHeader}>
              <span
                className={styles.actionIcon}
                style={{ backgroundColor: 'var(--accent-sage-soft)', color: 'var(--accent-sage)' }}
                aria-hidden="true"
              >
                <Settings size={18} />
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </div>
            <h4 className={styles.actionTitle}>Settings &amp; Backups</h4>
            <p className={styles.actionText}>
              Light/Dark theme, local database stats, and portable JSON backups.
            </p>
          </Link>
        </div>
      </section>
    </div>
  );
}
