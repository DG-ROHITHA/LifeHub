import { Link } from 'react-router-dom';
import {
  ArrowRight,
  HardDrive,
  Layers,
  Palette,
  Settings,
  ShieldCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { LIFEHUB_MODULES } from '../../core/features/registry';
import { useTheme } from '../../app/ThemeContext';
import { useOnlineStatus } from '../../shared/hooks/useOnlineStatus';
import { StatusBadge } from '../../shared/components/StatusBadge';
import styles from './DashboardPage.module.css';

function getGreeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function DashboardPage() {
  const { preference, resolvedTheme } = useTheme();
  const isOnline = useOnlineStatus();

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
          Your Milestone 1 foundation is live. This shell uses zero backend servers, zero tracking,
          and lazy-ready architecture so each new module can be added safely one step at a time.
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
            {isOnline ? <Wifi size={15} aria-hidden="true" /> : <WifiOff size={15} aria-hidden="true" />}
            Network
          </span>
          <strong className={styles.statValue}>{isOnline ? 'Online' : 'Offline'}</strong>
          <span className={styles.statHint}>Live status reported by your browser</span>
        </div>

        <div className={styles.statCard}>
          <span className={styles.statLabel}>
            <Palette size={15} aria-hidden="true" />
            Appearance
          </span>
          <strong className={styles.statValue}>
            {resolvedTheme === 'dark' ? 'Dark' : 'Light'}
          </strong>
          <span className={styles.statHint}>
            Preference: {preference.charAt(0).toUpperCase() + preference.slice(1)}
          </span>
        </div>

        <div className={styles.statCard}>
          <span className={styles.statLabel}>
            <HardDrive size={15} aria-hidden="true" />
            Storage Layer
          </span>
          <strong className={styles.statValue}>Settings only</strong>
          <span className={styles.statHint}>IndexedDB &amp; backups arrive in Milestone 2</span>
        </div>
      </section>

      <section className={styles.section} aria-label="Available now">
        <div className={styles.sectionHeader}>
          <h3 className={styles.sectionTitle}>Available Right Now</h3>
          <StatusBadge tone="success">Real &amp; Working</StatusBadge>
        </div>

        <div className={styles.cardGrid}>
          <Link to="/roadmap" className={styles.actionCard}>
            <div className={styles.actionHeader}>
              <span className={styles.actionIcon} aria-hidden="true">
                <Layers size={18} />
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </div>
            <h4 className={styles.actionTitle}>Module Roadmap</h4>
            <p className={styles.actionText}>
              Browse, search, and filter all 13 planned LifeHub modules by milestone and offline
              capability.
            </p>
          </Link>

          <Link to="/settings" className={styles.actionCard}>
            <div className={styles.actionHeader}>
              <span className={styles.actionIcon} aria-hidden="true">
                <Settings size={18} />
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </div>
            <h4 className={styles.actionTitle}>Settings &amp; Privacy</h4>
            <p className={styles.actionText}>
              Switch between Light, Dark, or System themes and review LifeHub&apos;s current local-only
              privacy guarantees.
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
          <ShieldCheck size={14} aria-hidden="true" />
          Unbuilt modules are intentionally kept read-only here—no fake buttons or placeholder forms.
        </p>
      </section>
    </div>
  );
}
