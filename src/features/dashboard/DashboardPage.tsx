import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CheckSquare,
  FileText,
  Layers,
  ListChecks,
  QrCode,
  Repeat,
  Send,
  Settings,
  Sparkles,
} from 'lucide-react';
import { LIFEHUB_MODULES } from '../../core/features/registry';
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
  activePlans: number;
  journalCount: number;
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
      db.plans.toArray(),
      db.journalEntries.count(),
    ])
      .then(([habits, habitLogs, routines, routineLogs, tasks, plans, journalCount]) => {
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
          activePlans: plans.filter((p) => p.status === 'active').length,
          journalCount,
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

  const activeCount = LIFEHUB_MODULES.filter((m) => m.status === 'active').length;
  const totalCount = LIFEHUB_MODULES.length;
  const nextModules = LIFEHUB_MODULES.filter((m) => m.status === 'planned').slice(0, 3);

  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-label="Welcome">
        <span className={styles.dateLabel}>{formattedDate}</span>
        <h2 className={styles.greeting}>{getGreeting(now.getHours())}, welcome to LifeHub.</h2>
        <p className={styles.subtitle}>
          A calm, cozy, local-first home for your habits, routines, tasks, plans, creative breaks,
          and everyday tools—stored privately on your device with zero tracking.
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
          <span className={styles.statHint}>{activeCount} / {totalCount} modules active</span>
        </div>

        <div className={styles.statCard} style={{ borderTop: '3px solid var(--accent-terracotta)' }}>
          <span className={styles.statLabel}>
            <Repeat size={15} aria-hidden="true" />
            Routine Steps
          </span>
          <strong className={styles.statValue}>
            {summary ? `${summary.routineStepsDone} / ${summary.routineStepsTotal}` : '—'}
          </strong>
          <span className={styles.statHint}>Checked off today</span>
        </div>

        <div className={styles.statCard} style={{ borderTop: '3px solid var(--accent-honey)' }}>
          <span className={styles.statLabel}>
            <ListChecks size={15} aria-hidden="true" />
            Open Tasks
          </span>
          <strong className={styles.statValue}>{summary ? summary.openTasks : '—'}</strong>
          <span className={styles.statHint}>
            {summary ? `${summary.activePlans} active plan(s)` : 'Loading...'}
          </span>
        </div>

        <div className={styles.statCard} style={{ borderTop: '3px solid var(--accent-lavender)' }}>
          <span className={styles.statLabel}>
            <BookOpen size={15} aria-hidden="true" />
            Journal Entries
          </span>
          <strong className={styles.statValue}>{summary ? summary.journalCount : '—'}</strong>
          <span className={styles.statHint}>Saved privately offline</span>
        </div>
      </section>

      <section className={styles.section} aria-label="Available now">
        <div className={styles.sectionHeader}>
          <h3 className={styles.sectionTitle}>Your Cozy Spaces</h3>
          <StatusBadge tone="success">Offline Ready</StatusBadge>
        </div>

        <div className={styles.cardGrid}>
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
              Calm breaks with ideas deck, focus timer, sketch pad, journal, and memory puzzle.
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
              Read-It-Later with TTS audio, free Project Gutenberg books, and open RSS news feeds.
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
              Safely view PDF, DOCX, XLSX, CSV, text, images, audio, and video locally.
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
              Send files directly over local Wi-Fi using WebRTC—no server or cloud upload.
            </p>
          </Link>

          <Link to="/qr-studio" className={styles.actionCard}>
            <div className={styles.actionHeader}>
              <span
                className={styles.actionIcon}
                style={{ backgroundColor: 'var(--accent-sky-soft)', color: 'var(--accent-sky)' }}
                aria-hidden="true"
              >
                <QrCode size={18} />
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </div>
            <h4 className={styles.actionTitle}>QR Code Studio</h4>
            <p className={styles.actionText}>
              Generate QR codes for text, links, or Wi-Fi and scan images or camera codes offline.
            </p>
          </Link>

          <Link to="/roadmap" className={styles.actionCard}>
            <div className={styles.actionHeader}>
              <span
                className={styles.actionIcon}
                style={{ backgroundColor: 'var(--accent-lavender-soft)', color: 'var(--accent-lavender)' }}
                aria-hidden="true"
              >
                <Layers size={18} />
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </div>
            <h4 className={styles.actionTitle}>Module Roadmap</h4>
            <p className={styles.actionText}>
              Browse, search, and filter all {totalCount} LifeHub modules by milestone and offline support.
            </p>
          </Link>

          <Link to="/settings" className={styles.actionCard}>
            <div className={styles.actionHeader}>
              <span
                className={styles.actionIcon}
                style={{ backgroundColor: 'var(--accent-honey-soft)', color: 'var(--accent-honey)' }}
                aria-hidden="true"
              >
                <Settings size={18} />
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </div>
            <h4 className={styles.actionTitle}>Settings &amp; Backups</h4>
            <p className={styles.actionText}>
              Switch themes, check local database counts, and export or restore JSON backups.
            </p>
          </Link>
        </div>
      </section>

      <section className={styles.section} aria-label="Coming next">
        <div className={styles.sectionHeader}>
          <h3 className={styles.sectionTitle}>Up Next in Our Roadmap</h3>
          <Link to="/roadmap" className={styles.sectionLink}>
            View all {totalCount}
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>

        <div className={styles.upcomingList}>
          {nextModules.map((mod) => (
            <article key={mod.id} className={styles.upcomingItem}>
              <div className={styles.upcomingTop}>
                <h4 className={styles.upcomingName}>{mod.name}</h4>
                <StatusBadge tone="neutral">M{mod.milestone} · Planned</StatusBadge>
              </div>
              <p className={styles.upcomingDesc}>{mod.description}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
