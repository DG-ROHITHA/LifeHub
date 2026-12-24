import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckSquare,
  HardDrive,
  Layers,
  Palette,
  QrCode,
  Settings,
  ShieldCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { LIFEHUB_MODULES } from '../../core/features/registry';
import { db } from '../../core/db/lifehubDb';
import { isScheduledForDate, toDateKey } from '../habits/habitUtils';
import { useTheme } from '../../app/ThemeContext';
import { useOnlineStatus } from '../../shared/hooks/useOnlineStatus';
import { StatusBadge } from '../../shared/components/StatusBadge';
import styles from './DashboardPage.module.css';

function getGreeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

interface HabitSummary {
  doneToday: number;
  scheduledToday: number;
  totalActive: number;
}

export function DashboardPage() {
  const { preference, resolvedTheme } = useTheme();
  const isOnline = useOnlineStatus();
  const [habitSummary, setHabitSummary] = useState<HabitSummary | null>(null);

  useEffect(() => {
    let cancelled = false;
    const todayKey = toDateKey();

    Promise.all([db.habits.toArray(), db.habitLogs.where('date').equals(todayKey).toArray()])
      .then(([habits, todayLogs]) => {
        if (cancelled) return;
        const active = habits.filter((h) => !h.archived);
        const scheduled = active.filter((h) => isScheduledForDate(h.frequency, todayKey));
        const doneIds = new Set(todayLogs.map((l) => l.habitId));
        const doneToday = scheduled.filter((h) => doneIds.has(h.id)).length;
        setHabitSummary({
          doneToday,
          scheduledToday: scheduled.length,
          totalActive: active.length,
        });
      })
      .catch(() => {
        if (!cancelled) setHabitSummary(null);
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
          Your first two offline tools—<strong>Habits &amp; Routines</strong> and{' '}
          <strong>QR Code Studio</strong>—are now live alongside local IndexedDB storage and JSON
          backups.
        </p>
      </section>

      <section className={styles.statsGrid} aria-label="System status">
        <div className={styles.statCard}>
          <span className={styles.statLabel}>
            <Layers size={15} aria-hidden="true" />
            Modules Built
          </span>
          <strong className={styles.statValue}>
            {activeCount} / {totalCount}
          </strong>
          <span className={styles.statHint}>Remaining {totalCount - activeCount} are planned</span>
        </div>

        <div className={styles.statCard}>
          <span className={styles.statLabel}>
            <CheckSquare size={15} aria-hidden="true" />
            Habits Today
          </span>
          <strong className={styles.statValue}>
            {habitSummary ? `${habitSummary.doneToday} / ${habitSummary.scheduledToday}` : '—'}
          </strong>
          <span className={styles.statHint}>
            {habitSummary
              ? `${habitSummary.totalActive} active habit(s) saved locally`
              : 'Loading local habits...'}
          </span>
        </div>

        <div className={styles.statCard}>
          <span className={styles.statLabel}>
            {isOnline ? <Wifi size={15} aria-hidden="true" /> : <WifiOff size={15} aria-hidden="true" />}
            Network
          </span>
          <strong className={styles.statValue}>{isOnline ? 'Online' : 'Offline'}</strong>
          <span className={styles.statHint}>
            Theme: {resolvedTheme === 'dark' ? 'Dark' : 'Light'} ({preference})
          </span>
        </div>

        <div className={styles.statCard}>
          <span className={styles.statLabel}>
            <HardDrive size={15} aria-hidden="true" />
            Storage Layer
          </span>
          <strong className={styles.statValue}>IndexedDB</strong>
          <span className={styles.statHint}>Dexie v1 ready · JSON backups in Settings</span>
        </div>
      </section>

      <section className={styles.section} aria-label="Available now">
        <div className={styles.sectionHeader}>
          <h3 className={styles.sectionTitle}>Available Right Now</h3>
          <StatusBadge tone="success">Real &amp; Working</StatusBadge>
        </div>

        <div className={styles.cardGrid}>
          <Link to="/habits" className={styles.actionCard}>
            <div className={styles.actionHeader}>
              <span className={styles.actionIcon} aria-hidden="true">
                <CheckSquare size={18} />
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </div>
            <h4 className={styles.actionTitle}>Habits &amp; Routines</h4>
            <p className={styles.actionText}>
              Track daily habits, view 7-day history, and keep streaks privately on your device.
            </p>
          </Link>

          <Link to="/qr-studio" className={styles.actionCard}>
            <div className={styles.actionHeader}>
              <span className={styles.actionIcon} aria-hidden="true">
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
              <span className={styles.actionIcon} aria-hidden="true">
                <Layers size={18} />
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </div>
            <h4 className={styles.actionTitle}>Module Roadmap</h4>
            <p className={styles.actionText}>
              Browse, search, and filter all 13 LifeHub modules by milestone and offline support.
            </p>
          </Link>

          <Link to="/settings" className={styles.actionCard}>
            <div className={styles.actionHeader}>
              <span className={styles.actionIcon} aria-hidden="true">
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

        <p className={styles.statHint} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <Palette size={14} aria-hidden="true" />
          <ShieldCheck size={14} aria-hidden="true" />
          Unbuilt modules are intentionally kept read-only here—no fake buttons or placeholder forms.
        </p>
      </section>
    </div>
  );
}
