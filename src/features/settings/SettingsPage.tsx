import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Database,
  Download,
  Monitor,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  Upload,
} from 'lucide-react';
import { useTheme, type ThemePreference } from '../../app/ThemeContext';
import { getDatabaseStats, type DatabaseStats } from '../../core/db/lifehubDb';
import {
  countBackupRecords,
  downloadBackupFile,
  parseAndValidateBackup,
  restoreBackupPayload,
  type LifeHubBackupPayload,
} from '../../core/backup/backupService';
import { FILE_PRESETS, validateFile } from '../../core/validation/fileValidation';
import { StatusBadge } from '../../shared/components/StatusBadge';
import styles from './SettingsPage.module.css';

const THEME_OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

type FeedbackState = { tone: 'success' | 'error'; message: string } | null;

export function SettingsPage() {
  const { preference, resolvedTheme, setPreference } = useTheme();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [stats, setStats] = useState<DatabaseStats | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const [pendingBackup, setPendingBackup] = useState<{
    fileName: string;
    payload: LifeHubBackupPayload;
    recordCount: number;
  } | null>(null);

  const refreshStats = async () => {
    try {
      const next = await getDatabaseStats();
      setStats(next);
    } catch {
      setFeedback({
        tone: 'error',
        message: 'Could not read local IndexedDB storage in this browser.',
      });
    }
  };

  useEffect(() => {
    let cancelled = false;
    getDatabaseStats()
      .then((next) => {
        if (!cancelled) setStats(next);
      })
      .catch(() => {
        if (!cancelled) {
          setFeedback({
            tone: 'error',
            message: 'Could not read local IndexedDB storage in this browser.',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleExport = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const fileName = await downloadBackupFile(preference);
      setFeedback({
        tone: 'success',
        message: `Backup saved as ${fileName}. Store it somewhere safe like your PC or Drive.`,
      });
    } catch (error) {
      setFeedback({
        tone: 'error',
        message: error instanceof Error ? error.message : 'Failed to export backup.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleImportSelect = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset input so selecting the same file again still triggers onChange
    event.target.value = '';
    if (!file) return;

    setFeedback(null);
    setPendingBackup(null);

    const validation = validateFile(file, FILE_PRESETS.backupJson);
    if (!validation.valid) {
      setFeedback({ tone: 'error', message: validation.error ?? 'Invalid backup file.' });
      return;
    }

    try {
      const rawText = await file.text();
      const payload = parseAndValidateBackup(rawText);
      const recordCount = countBackupRecords(payload);

      setPendingBackup({
        fileName: validation.sanitizedName,
        payload,
        recordCount,
      });
    } catch (error) {
      setFeedback({
        tone: 'error',
        message: error instanceof Error ? error.message : 'Could not read backup file.',
      });
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingBackup) return;
    setBusy(true);
    setFeedback(null);
    try {
      const result = await restoreBackupPayload(pendingBackup.payload);
      if (result.theme) {
        setPreference(result.theme);
      }
      await refreshStats();
      setFeedback({
        tone: 'success',
        message: `Restored ${result.restoredRecords} record(s) from ${pendingBackup.fileName}.`,
      });
      setPendingBackup(null);
    } catch (error) {
      setFeedback({
        tone: 'error',
        message: error instanceof Error ? error.message : 'Restore failed. Existing data kept safe.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.page}>
      <section className={styles.intro}>
        <h2 className={styles.heading}>Settings</h2>
        <p className={styles.subtitle}>
          All data and preferences stay locally on your device. Nothing is uploaded anywhere.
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

      <section className={styles.card} aria-label="Data and backups">
        <div className={styles.cardHeader}>
          <div className={styles.cardTitleGroup}>
            <Database size={18} aria-hidden="true" />
            <h3 className={styles.cardTitle}>Local Database &amp; Backup</h3>
          </div>
          <StatusBadge tone="success">
            {stats ? `IndexedDB v${stats.schemaVersion}` : 'Connecting...'}
          </StatusBadge>
        </div>
        <p className={styles.cardDesc}>
          Your data is stored privately inside your browser&apos;s IndexedDB (managed by Dexie).
          Export a JSON backup anytime to keep a personal copy you control.
        </p>

        {stats && (
          <div className={styles.statsRow}>
            <div className={styles.statTile}>
              <span className={styles.statLabel}>Total records</span>
              <strong className={styles.statNumber}>{stats.totalRecords}</strong>
            </div>
            <div className={styles.statTile}>
              <span className={styles.statLabel}>Habits</span>
              <strong className={styles.statNumber}>{stats.counts.habits}</strong>
            </div>
            <div className={styles.statTile}>
              <span className={styles.statLabel}>Routines</span>
              <strong className={styles.statNumber}>{stats.counts.routines}</strong>
            </div>
            <div className={styles.statTile}>
              <span className={styles.statLabel}>Tasks</span>
              <strong className={styles.statNumber}>{stats.counts.tasks}</strong>
            </div>
            <div className={styles.statTile}>
              <span className={styles.statLabel}>Plans</span>
              <strong className={styles.statNumber}>{stats.counts.plans}</strong>
            </div>
            <div className={styles.statTile}>
              <span className={styles.statLabel}>Journal entries</span>
              <strong className={styles.statNumber}>{stats.counts.journalEntries}</strong>
            </div>
            <div className={styles.statTile}>
              <span className={styles.statLabel}>Saved articles</span>
              <strong className={styles.statNumber}>{stats.counts.savedArticles}</strong>
            </div>
            <div className={styles.statTile}>
              <span className={styles.statLabel}>Saved books</span>
              <strong className={styles.statNumber}>{stats.counts.savedBooks}</strong>
            </div>
          </div>
        )}

        <div className={styles.buttonRow}>
          <button
            type="button"
            className={styles.primaryButton}
            disabled={busy}
            onClick={() => void handleExport()}
          >
            <Download size={16} aria-hidden="true" />
            <span>Export JSON Backup</span>
          </button>

          <button
            type="button"
            className={styles.secondaryButton}
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={16} aria-hidden="true" />
            <span>Import JSON Backup</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className={styles.hiddenInput}
            aria-label="Choose LifeHub backup JSON file"
            onChange={(event) => void handleImportSelect(event)}
          />
        </div>

        {pendingBackup && (
          <div className={styles.confirmBox} role="region" aria-label="Confirm backup restore">
            <p>
              Ready to restore <strong>{pendingBackup.recordCount} record(s)</strong> from{' '}
              <strong>{pendingBackup.fileName}</strong> (exported{' '}
              {pendingBackup.payload.exportedAt.slice(0, 10)}). This will replace your current
              local database records.
            </p>
            <div className={styles.buttonRow}>
              <button
                type="button"
                className={styles.primaryButton}
                disabled={busy}
                onClick={() => void handleConfirmRestore()}
              >
                Confirm Restore
              </button>
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={busy}
                onClick={() => setPendingBackup(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {feedback && (
          <p
            role="status"
            className={`${styles.feedback} ${
              feedback.tone === 'success' ? styles.feedbackSuccess : styles.feedbackError
            }`}
          >
            {feedback.message}
          </p>
        )}
      </section>

      <section className={styles.card} aria-label="Privacy status">
        <div className={styles.cardHeader}>
          <div className={styles.cardTitleGroup}>
            <ShieldCheck size={18} aria-hidden="true" />
            <h3 className={styles.cardTitle}>Privacy &amp; Security Baseline</h3>
          </div>
          <StatusBadge tone="success">Milestone 2</StatusBadge>
        </div>
        <ul className={styles.factList}>
          <li>No backend server is connected and no analytics scripts are included.</li>
          <li>No API keys, passwords, or private tokens are stored in app code.</li>
          <li>
            HTML sanitization (DOMPurify), safe URL checks, and file validation helpers are in place
            and unit-tested before we accept user documents.
          </li>
          <li>Backup imports strictly validate file size, JSON format, and every record field.</li>
        </ul>
      </section>

      <section className={styles.card} aria-label="Android app packaging">
        <div className={styles.cardHeader}>
          <div className={styles.cardTitleGroup}>
            <Smartphone size={18} aria-hidden="true" />
            <h3 className={styles.cardTitle}>Android APK &amp; Permissions</h3>
          </div>
          <StatusBadge tone="success">Capacitor Ready</StatusBadge>
        </div>
        <p className={styles.cardDesc}>
          LifeHub is configured as an Android project (<code>app.lifehub.personal</code>) using
          Capacitor with HTTPS scheme, cleartext HTTP disabled, and automatic cloud backup turned
          off (<code>allowBackup=false</code>) so your data stays yours.
        </p>
        <ul className={styles.factList}>
          <li>
            <strong>INTERNET:</strong> Required by Capacitor runtime and future online feeds/books.
          </li>
          <li>
            <strong>CAMERA (optional, runtime prompt):</strong> Only requested when you tap{' '}
            <em>Start Camera Scan</em> inside QR Code Studio.
          </li>
          <li>
            No contacts, location, call log, SMS, or broad storage permissions are requested.
          </li>
        </ul>
      </section>
    </div>
  );
}
