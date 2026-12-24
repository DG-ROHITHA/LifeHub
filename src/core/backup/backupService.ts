import {
  db,
  LIFEHUB_SCHEMA_VERSION,
  type CachedNewsItemRecord,
  type HabitLogRecord,
  type HabitRecord,
  type JournalEntryRecord,
  type LifeHubDatabase,
  type NewsFeedRecord,
  type PlanRecord,
  type RoutineLogRecord,
  type RoutineRecord,
  type SavedArticleRecord,
  type SavedBookRecord,
  type SettingRecord,
  type TaskRecord,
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
    routines: RoutineRecord[];
    routineLogs: RoutineLogRecord[];
    tasks: TaskRecord[];
    plans: PlanRecord[];
    savedArticles: SavedArticleRecord[];
    savedBooks: SavedBookRecord[];
    newsFeeds: NewsFeedRecord[];
    cachedNewsItems: CachedNewsItemRecord[];
  };
}

export interface BackupImportResult {
  restoredRecords: number;
  exportedAt: string;
  theme?: ThemePreference;
}

export function countBackupRecords(payload: LifeHubBackupPayload): number {
  const { data } = payload;
  return (
    data.settings.length +
    data.habits.length +
    data.habitLogs.length +
    data.journalEntries.length +
    data.routines.length +
    data.routineLogs.length +
    data.tasks.length +
    data.plans.length +
    data.savedArticles.length +
    data.savedBooks.length +
    data.newsFeeds.length +
    data.cachedNewsItems.length
  );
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

function validateRoutinesArray(raw: unknown): RoutineRecord[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new Error('Invalid backup: "routines" must be a list.');
  const allowedTimes = new Set(['morning', 'afternoon', 'evening', 'custom']);
  return raw.map((item) => {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      !isNonEmptyString(item.name) ||
      !isString(item.timeOfDay) ||
      !allowedTimes.has(item.timeOfDay) ||
      !Array.isArray(item.steps) ||
      !isString(item.createdAt)
    ) {
      throw new Error('Invalid backup: malformed item in "routines".');
    }
    const steps = item.steps.map((step) => {
      if (!isPlainObject(step) || !isNonEmptyString(step.id) || !isNonEmptyString(step.title)) {
        throw new Error('Invalid backup: malformed step in "routines".');
      }
      return { id: step.id, title: step.title };
    });
    return {
      id: item.id,
      name: item.name,
      timeOfDay: item.timeOfDay as RoutineRecord['timeOfDay'],
      steps,
      createdAt: item.createdAt,
    };
  });
}

function validateRoutineLogsArray(raw: unknown): RoutineLogRecord[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new Error('Invalid backup: "routineLogs" must be a list.');
  return raw.map((item) => {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      !isNonEmptyString(item.routineId) ||
      !isNonEmptyString(item.stepId) ||
      !isNonEmptyString(item.date) ||
      !isString(item.completedAt)
    ) {
      throw new Error('Invalid backup: malformed item in "routineLogs".');
    }
    return {
      id: item.id,
      routineId: item.routineId,
      stepId: item.stepId,
      date: item.date,
      completedAt: item.completedAt,
    };
  });
}

function validateTasksArray(raw: unknown): TaskRecord[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new Error('Invalid backup: "tasks" must be a list.');
  const allowedPriority = new Set(['low', 'medium', 'high']);
  return raw.map((item) => {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      !isNonEmptyString(item.title) ||
      !isString(item.category) ||
      !isString(item.priority) ||
      !allowedPriority.has(item.priority) ||
      (item.dueDate !== undefined && !isString(item.dueDate)) ||
      typeof item.completed !== 'boolean' ||
      (item.completedAt !== undefined && !isString(item.completedAt)) ||
      !isString(item.createdAt)
    ) {
      throw new Error('Invalid backup: malformed item in "tasks".');
    }
    return {
      id: item.id,
      title: item.title,
      category: item.category,
      priority: item.priority as TaskRecord['priority'],
      ...(item.dueDate !== undefined ? { dueDate: item.dueDate } : {}),
      completed: item.completed,
      ...(item.completedAt !== undefined ? { completedAt: item.completedAt } : {}),
      createdAt: item.createdAt,
    };
  });
}

function validatePlansArray(raw: unknown): PlanRecord[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new Error('Invalid backup: "plans" must be a list.');
  const allowedStatus = new Set(['active', 'paused', 'done']);
  return raw.map((item) => {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      !isNonEmptyString(item.title) ||
      !isString(item.description) ||
      !isString(item.category) ||
      (item.targetDate !== undefined && !isString(item.targetDate)) ||
      !isString(item.status) ||
      !allowedStatus.has(item.status) ||
      !Array.isArray(item.milestones) ||
      !isString(item.createdAt) ||
      !isString(item.updatedAt)
    ) {
      throw new Error('Invalid backup: malformed item in "plans".');
    }
    const milestones = item.milestones.map((m) => {
      if (
        !isPlainObject(m) ||
        !isNonEmptyString(m.id) ||
        !isNonEmptyString(m.title) ||
        typeof m.done !== 'boolean'
      ) {
        throw new Error('Invalid backup: malformed milestone in "plans".');
      }
      return { id: m.id, title: m.title, done: m.done };
    });
    return {
      id: item.id,
      title: item.title,
      description: item.description,
      category: item.category,
      ...(item.targetDate !== undefined ? { targetDate: item.targetDate } : {}),
      status: item.status as PlanRecord['status'],
      milestones,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  });
}

function validateStringArray(raw: unknown, field: string): string[] {
  if (!Array.isArray(raw) || raw.some((x) => !isString(x))) {
    throw new Error(`Invalid backup: "${field}" must be a list of strings.`);
  }
  return raw as string[];
}

function validateSavedArticlesArray(raw: unknown): SavedArticleRecord[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new Error('Invalid backup: "savedArticles" must be a list.');
  return raw.map((item) => {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      !isNonEmptyString(item.title) ||
      !isString(item.content) ||
      typeof item.isRead !== 'boolean' ||
      typeof item.readingMinutes !== 'number' ||
      !isString(item.savedAt)
    ) {
      throw new Error('Invalid backup: malformed item in "savedArticles".');
    }
    return {
      id: item.id,
      title: item.title,
      ...(isString(item.url) ? { url: item.url } : {}),
      ...(isString(item.source) ? { source: item.source } : {}),
      content: item.content,
      tags: validateStringArray(item.tags ?? [], 'tags'),
      readingMinutes: item.readingMinutes,
      isRead: item.isRead,
      savedAt: item.savedAt,
    };
  });
}

function validateSavedBooksArray(raw: unknown): SavedBookRecord[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new Error('Invalid backup: "savedBooks" must be a list.');
  return raw.map((item) => {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      typeof item.gutenbergId !== 'number' ||
      !isNonEmptyString(item.title) ||
      !isString(item.savedAt)
    ) {
      throw new Error('Invalid backup: malformed item in "savedBooks".');
    }
    return {
      id: item.id,
      gutenbergId: item.gutenbergId,
      title: item.title,
      authors: validateStringArray(item.authors ?? [], 'authors'),
      subjects: validateStringArray(item.subjects ?? [], 'subjects'),
      ...(isString(item.coverUrl) ? { coverUrl: item.coverUrl } : {}),
      ...(isString(item.readUrl) ? { readUrl: item.readUrl } : {}),
      ...(isString(item.notes) ? { notes: item.notes } : {}),
      savedAt: item.savedAt,
    };
  });
}

function validateNewsFeedsArray(raw: unknown): NewsFeedRecord[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new Error('Invalid backup: "newsFeeds" must be a list.');
  return raw.map((item) => {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      !isNonEmptyString(item.name) ||
      !isNonEmptyString(item.url) ||
      !isString(item.category) ||
      !isString(item.addedAt)
    ) {
      throw new Error('Invalid backup: malformed item in "newsFeeds".');
    }
    return {
      id: item.id,
      name: item.name,
      url: item.url,
      category: item.category,
      addedAt: item.addedAt,
    };
  });
}

function validateCachedNewsArray(raw: unknown): CachedNewsItemRecord[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new Error('Invalid backup: "cachedNewsItems" must be a list.');
  return raw.map((item) => {
    if (
      !isPlainObject(item) ||
      !isNonEmptyString(item.id) ||
      !isNonEmptyString(item.feedId) ||
      !isString(item.feedName) ||
      !isNonEmptyString(item.title) ||
      !isString(item.summary) ||
      !isString(item.publishedAt) ||
      !isString(item.fetchedAt)
    ) {
      throw new Error('Invalid backup: malformed item in "cachedNewsItems".');
    }
    return {
      id: item.id,
      feedId: item.feedId,
      feedName: item.feedName,
      title: item.title,
      ...(isString(item.link) ? { link: item.link } : {}),
      summary: item.summary,
      publishedAt: item.publishedAt,
      fetchedAt: item.fetchedAt,
    };
  });
}

/**
 * Validates raw JSON text and returns a clean, strictly typed backup object.
 * Supports schemaVersion 1, 2, and 3 backups so older exports stay usable.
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
      routines: validateRoutinesArray(parsed.data.routines),
      routineLogs: validateRoutineLogsArray(parsed.data.routineLogs),
      tasks: validateTasksArray(parsed.data.tasks),
      plans: validatePlansArray(parsed.data.plans),
      savedArticles: validateSavedArticlesArray(parsed.data.savedArticles),
      savedBooks: validateSavedBooksArray(parsed.data.savedBooks),
      newsFeeds: validateNewsFeedsArray(parsed.data.newsFeeds),
      cachedNewsItems: validateCachedNewsArray(parsed.data.cachedNewsItems),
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
  const [
    settings,
    habits,
    habitLogs,
    journalEntries,
    routines,
    routineLogs,
    tasks,
    plans,
    savedArticles,
    savedBooks,
    newsFeeds,
    cachedNewsItems,
  ] = await Promise.all([
    targetDb.settings.toArray(),
    targetDb.habits.toArray(),
    targetDb.habitLogs.toArray(),
    targetDb.journalEntries.toArray(),
    targetDb.routines.toArray(),
    targetDb.routineLogs.toArray(),
    targetDb.tasks.toArray(),
    targetDb.plans.toArray(),
    targetDb.savedArticles.toArray(),
    targetDb.savedBooks.toArray(),
    targetDb.newsFeeds.toArray(),
    targetDb.cachedNewsItems.toArray(),
  ]);

  return {
    app: BACKUP_APP_ID,
    schemaVersion: LIFEHUB_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    preferences: theme ? { theme } : {},
    data: {
      settings,
      habits,
      habitLogs,
      journalEntries,
      routines,
      routineLogs,
      tasks,
      plans,
      savedArticles,
      savedBooks,
      newsFeeds,
      cachedNewsItems,
    },
  };
}

/**
 * Restores a validated backup inside one atomic database transaction.
 */
export async function restoreBackupPayload(
  payload: LifeHubBackupPayload,
  targetDb: LifeHubDatabase = db,
): Promise<BackupImportResult> {
  await targetDb.transaction(
    'rw',
    [
      targetDb.settings,
      targetDb.habits,
      targetDb.habitLogs,
      targetDb.journalEntries,
      targetDb.routines,
      targetDb.routineLogs,
      targetDb.tasks,
      targetDb.plans,
      targetDb.savedArticles,
      targetDb.savedBooks,
      targetDb.newsFeeds,
      targetDb.cachedNewsItems,
    ],
    async () => {
      await Promise.all([
        targetDb.settings.clear(),
        targetDb.habits.clear(),
        targetDb.habitLogs.clear(),
        targetDb.journalEntries.clear(),
        targetDb.routines.clear(),
        targetDb.routineLogs.clear(),
        targetDb.tasks.clear(),
        targetDb.plans.clear(),
        targetDb.savedArticles.clear(),
        targetDb.savedBooks.clear(),
        targetDb.newsFeeds.clear(),
        targetDb.cachedNewsItems.clear(),
      ]);

      await Promise.all([
        payload.data.settings.length > 0 ? targetDb.settings.bulkPut(payload.data.settings) : Promise.resolve(),
        payload.data.habits.length > 0 ? targetDb.habits.bulkPut(payload.data.habits) : Promise.resolve(),
        payload.data.habitLogs.length > 0 ? targetDb.habitLogs.bulkPut(payload.data.habitLogs) : Promise.resolve(),
        payload.data.journalEntries.length > 0
          ? targetDb.journalEntries.bulkPut(payload.data.journalEntries)
          : Promise.resolve(),
        payload.data.routines.length > 0 ? targetDb.routines.bulkPut(payload.data.routines) : Promise.resolve(),
        payload.data.routineLogs.length > 0
          ? targetDb.routineLogs.bulkPut(payload.data.routineLogs)
          : Promise.resolve(),
        payload.data.tasks.length > 0 ? targetDb.tasks.bulkPut(payload.data.tasks) : Promise.resolve(),
        payload.data.plans.length > 0 ? targetDb.plans.bulkPut(payload.data.plans) : Promise.resolve(),
        payload.data.savedArticles.length > 0
          ? targetDb.savedArticles.bulkPut(payload.data.savedArticles)
          : Promise.resolve(),
        payload.data.savedBooks.length > 0
          ? targetDb.savedBooks.bulkPut(payload.data.savedBooks)
          : Promise.resolve(),
        payload.data.newsFeeds.length > 0
          ? targetDb.newsFeeds.bulkPut(payload.data.newsFeeds)
          : Promise.resolve(),
        payload.data.cachedNewsItems.length > 0
          ? targetDb.cachedNewsItems.bulkPut(payload.data.cachedNewsItems)
          : Promise.resolve(),
      ]);
    },
  );

  return {
    restoredRecords: countBackupRecords(payload),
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
