import {
  db,
  LIFEHUB_SCHEMA_VERSION,
  type HabitLogRecord,
  type HabitRecord,
  type JournalEntryRecord,
  type LifeHubDatabase,
  type SettingRecord,
} from '../db/lifehubDb';
import { FILE_PRESETS, validateFile } from '../validation/fileValidation';
import type { ThemePreference } from '../../app/ThemeContext';

export const BACKUP_APP_ID = 'lifehub';

export interface LifeHubBackupPayload {
  app: typeof BACKUP_APP_ID;
  schemaVersion: number;
  exportedAt: string;
  preferences: {
    theme?: ThemePreference;
  };
  data: {
    settings: SettingRecord[];
    habits: HabitRecord[];
    habitLogs: HabitLogRecord[];
    journalEntries: JournalEntryRecord[];
  };
}

export interface BackupImportResult {
  restoredRecords: number;
  exportedAt: string;
  theme?: ThemePreference;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system';
}

function validateSettingsArray(raw: unknown): SettingRecord[] {
  if (!Array.isArray(raw)) throw new Error('Invalid backup: "settings" must be a list.');
  return raw.map((item) => {
    if (!isPlainObject(item) || !isNonEmptyString(item.key) || !isString(item.value) || !isString(item.updatedAt)) {
      throw new Error('Invalid backup: malformed item in "settings".');
    }
    return { key: item.key, value: item.value, updatedAt: item.updatedAt };
  });
}

function validateHabitsArray(raw: unknown): HabitRecord[] {
  if (!Array.isArray(raw)) throw new Error('Invalid backup: "habits" must be a list.');
  const allowedFreq = new Set(['daily', 'weekdays', 'weekends']);
  return raw.map((item) => {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      !isNonEmptyString(item.title) ||
      !isString(item.category) ||
      !isString(item.frequency) ||
      !allowedFreq.has(item.frequency) ||
      typeof item.targetPerWeek !== 'number' ||
      !Number.isFinite(item.targetPerWeek) ||
      !isString(item.createdAt) ||
      typeof item.archived !== 'boolean'
    ) {
      throw new Error('Invalid backup: malformed item in "habits".');
    }
    return {
      id: item.id,
      title: item.title,
      category: item.category,
      frequency: item.frequency as HabitRecord['frequency'],
      targetPerWeek: item.targetPerWeek,
      createdAt: item.createdAt,
      archived: item.archived,
    };
  });
}

function validateHabitLogsArray(raw: unknown): HabitLogRecord[] {
  if (!Array.isArray(raw)) throw new Error('Invalid backup: "habitLogs" must be a list.');
  return raw.map((item) => {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      !isNonEmptyString(item.habitId) ||
      !isNonEmptyString(item.date) ||
      !isString(item.completedAt)
    ) {
      throw new Error('Invalid backup: malformed item in "habitLogs".');
    }
    return {
      id: item.id,
      habitId: item.habitId,
      date: item.date,
      completedAt: item.completedAt,
    };
  });
}

function validateJournalArray(raw: unknown): JournalEntryRecord[] {
  if (!Array.isArray(raw)) throw new Error('Invalid backup: "journalEntries" must be a list.');
  return raw.map((item) => {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      !isString(item.title) ||
      !isString(item.content) ||
      (item.mood !== undefined && !isString(item.mood)) ||
      !isString(item.createdAt) ||
      !isString(item.updatedAt)
    ) {
      throw new Error('Invalid backup: malformed item in "journalEntries".');
    }
    return {
      id: item.id,
      title: item.title,
      content: item.content,
      ...(item.mood !== undefined ? { mood: item.mood } : {}),
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  });
}

/**
 * Validates raw JSON text and returns a clean, strictly typed backup object.
 * Rejects unknown apps, unsupported schema versions, and malformed records.
 */
export function parseAndValidateBackup(rawJson: string): LifeHubBackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('This file is not valid JSON.');
  }

  if (!isPlainObject(parsed)) {
    throw new Error('Invalid backup file format.');
  }

  if (parsed.app !== BACKUP_APP_ID) {
    throw new Error('This JSON file is not a LifeHub backup.');
  }

  if (
    typeof parsed.schemaVersion !== 'number' ||
    parsed.schemaVersion < 1 ||
    parsed.schemaVersion > LIFEHUB_SCHEMA_VERSION
  ) {
    throw new Error(
      `Unsupported backup version (${String(parsed.schemaVersion)}). Please update LifeHub first.`,
    );
  }

  if (!isNonEmptyString(parsed.exportedAt)) {
    throw new Error('Invalid backup: missing export timestamp.');
  }

  if (!isPlainObject(parsed.data)) {
    throw new Error('Invalid backup: missing "data" section.');
  }

  let theme: ThemePreference | undefined;
  if (isPlainObject(parsed.preferences) && parsed.preferences.theme !== undefined) {
    if (!isThemePreference(parsed.preferences.theme)) {
      throw new Error('Invalid backup: unrecognized theme value.');
    }
    theme = parsed.preferences.theme;
  }

  return {
    app: BACKUP_APP_ID,
    schemaVersion: parsed.schemaVersion,
    exportedAt: parsed.exportedAt,
    preferences: theme ? { theme } : {},
    data: {
      settings: validateSettingsArray(parsed.data.settings),
      habits: validateHabitsArray(parsed.data.habits),
      habitLogs: validateHabitLogsArray(parsed.data.habitLogs),
      journalEntries: validateJournalArray(parsed.data.journalEntries),
    },
  };
}

/**
 * Reads all local records from IndexedDB into a single portable backup object.
 */
export async function createBackupPayload(
  targetDb: LifeHubDatabase = db,
  theme?: ThemePreference,
): Promise<LifeHubBackupPayload> {
  const [settings, habits, habitLogs, journalEntries] = await Promise.all([
    targetDb.settings.toArray(),
    targetDb.habits.toArray(),
    targetDb.habitLogs.toArray(),
    targetDb.journalEntries.toArray(),
  ]);

  return {
    app: BACKUP_APP_ID,
    schemaVersion: LIFEHUB_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    preferences: theme ? { theme } : {},
    data: { settings, habits, habitLogs, journalEntries },
  };
}

/**
 * Restores a validated backup inside one atomic database transaction.
 * If anything fails, IndexedDB rolls back so existing data stays intact.
 */
export async function restoreBackupPayload(
  payload: LifeHubBackupPayload,
  targetDb: LifeHubDatabase = db,
): Promise<BackupImportResult> {
  await targetDb.transaction(
    'rw',
    targetDb.settings,
    targetDb.habits,
    targetDb.habitLogs,
    targetDb.journalEntries,
    async () => {
      await Promise.all([
        targetDb.settings.clear(),
        targetDb.habits.clear(),
        targetDb.habitLogs.clear(),
        targetDb.journalEntries.clear(),
      ]);

      await Promise.all([
        payload.data.settings.length > 0
          ? targetDb.settings.bulkPut(payload.data.settings)
          : Promise.resolve(),
        payload.data.habits.length > 0
          ? targetDb.habits.bulkPut(payload.data.habits)
          : Promise.resolve(),
        payload.data.habitLogs.length > 0
          ? targetDb.habitLogs.bulkPut(payload.data.habitLogs)
          : Promise.resolve(),
        payload.data.journalEntries.length > 0
          ? targetDb.journalEntries.bulkPut(payload.data.journalEntries)
          : Promise.resolve(),
      ]);
    },
  );

  const restoredRecords =
    payload.data.settings.length +
    payload.data.habits.length +
    payload.data.habitLogs.length +
    payload.data.journalEntries.length;

  return {
    restoredRecords,
    exportedAt: payload.exportedAt,
    theme: payload.preferences.theme,
  };
}

/**
 * Downloads the current backup as a dated JSON file (no data leaves your device).
 */
export async function downloadBackupFile(theme?: ThemePreference): Promise<string> {
  const payload = await createBackupPayload(db, theme);
  const dateStamp = payload.exportedAt.slice(0, 10);
  const fileName = `lifehub-backup-${dateStamp}.json`;
  const json = JSON.stringify(payload, null, 2);

  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(url);
  }

  return fileName;
}

/**
 * Validates and imports a user-selected backup `.json` file into IndexedDB.
 */
export async function importBackupFromFile(
  file: File,
  targetDb: LifeHubDatabase = db,
): Promise<BackupImportResult> {
  const validation = validateFile(file, FILE_PRESETS.backupJson);
  if (!validation.valid) {
    throw new Error(validation.error ?? 'Invalid backup file.');
  }

  const rawText = await file.text();
  const payload = parseAndValidateBackup(rawText);
  return restoreBackupPayload(payload, targetDb);
}
