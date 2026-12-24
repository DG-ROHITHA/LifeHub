import { Database, Monitor, Moon, ShieldCheck, Smartphone, Sun } from 'lucide-react';
import { useTheme, type ThemePreference } from '../../app/ThemeContext';
import { StatusBadge } from '../../shared/components/StatusBadge';
import styles from './SettingsPage.module.css';

const THEME_OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

export function SettingsPage() {
  const { preference, resolvedTheme, setPreference } = useTheme();

  return (
    <div className={styles.page}>
      <section className={styles.intro}>
        <h2 className={styles.heading}>Settings</h2>
        <p className={styles.subtitle}>
          Preferences are saved locally in your browser. Nothing is uploaded anywhere.
        </p>
      </section>

      <section className={styles.card} aria-label="Appearance settings">
        <div className={styles.cardHeader}>
          <div className={styles.cardTitleGroup}>
            <h3 className={styles.cardTitle}>Appearance</h3>
          </div>
          <StatusBadge tone="brand">Active: {resolvedTheme}</StatusBadge>
        </div>
        <p className={styles.cardDesc}>
          Choose a theme for LifeHub. Selecting <strong>System</strong> automatically matches your
          device&apos;s light or dark mode.
        </p>

        <div className={styles.themeOptions} role="group" aria-label="Theme preference">
          {THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
            const active = preference === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                className={`${styles.themeButton} ${active ? styles.themeButtonActive : ''}`}
                onClick={() => setPreference(value)}
              >
                <Icon size={20} aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className={styles.card} aria-label="Privacy status">
        <div className={styles.cardHeader}>
          <div className={styles.cardTitleGroup}>
            <ShieldCheck size={18} aria-hidden="true" />
            <h3 className={styles.cardTitle}>Privacy &amp; Security Baseline</h3>
          </div>
          <StatusBadge tone="success">Milestone 1</StatusBadge>
        </div>
        <ul className={styles.factList}>
          <li>No backend server is connected.</li>
          <li>No API keys, passwords, or analytics scripts are included.</li>
          <li>Only your theme choice is currently stored in <code>localStorage</code>.</li>
          <li>
            Security testing for file uploads, HTML sanitization, and permissions will be added
            alongside the features that handle user files.
          </li>
        </ul>
      </section>

      <section className={styles.card} aria-label="Data and backups">
        <div className={styles.cardHeader}>
          <div className={styles.cardTitleGroup}>
            <Database size={18} aria-hidden="true" />
            <h3 className={styles.cardTitle}>Local Database &amp; Backup</h3>
          </div>
          <StatusBadge tone="neutral">Milestone 2</StatusBadge>
        </div>
        <p className={styles.cardDesc}>
          IndexedDB storage (Dexie.js) and one-click JSON export/import backups will be added here
          in the next milestone, right before we build Habits &amp; Routines.
        </p>
      </section>

      <section className={styles.card} aria-label="Android app packaging">
        <div className={styles.cardHeader}>
          <div className={styles.cardTitleGroup}>
            <Smartphone size={18} aria-hidden="true" />
            <h3 className={styles.cardTitle}>Android APK &amp; Permissions</h3>
          </div>
          <StatusBadge tone="neutral">Milestone 5</StatusBadge>
        </div>
        <p className={styles.cardDesc}>
          Capacitor Android packaging and a clear list of requested device permissions will appear
          here when we run our first Android build checkpoint.
        </p>
      </section>
    </div>
  );
}
