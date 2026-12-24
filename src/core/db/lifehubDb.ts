import Dexie, { type EntityTable } from 'dexie';

export interface SettingRecord {
  key: string;
  value: string;
  updatedAt: string;
}

export interface HabitRecord {
  id: string;
  title: string;
  category: string;
  frequency: 'daily' | 'weekdays' | 'weekends';
  targetPerWeek: number;
  createdAt: string;
  archived: boolean;
}

export interface HabitLogRecord {
  id: string;
  habitId: string;
  date: string; // YYYY-MM-DD
  completedAt: string;
}

export interface JournalEntryRecord {
  id: string;
  title: string;
  content: string;
  mood?: string;
  createdAt: string;
  updatedAt: string;
}

export const LIFEHUB_DB_NAME = 'LifeHubDB';
export const LIFEHUB_SCHEMA_VERSION = 1;

/**
 * Local-first IndexedDB database managed by Dexie.
 * All personal records live privately on your device inside this database.
 */
export class LifeHubDatabase extends Dexie {
  settings!: EntityTable<SettingRecord, 'key'>;
  habits!: EntityTable<HabitRecord, 'id'>;
  habitLogs!: EntityTable<HabitLogRecord, 'id'>;
  journalEntries!: EntityTable<JournalEntryRecord, 'id'>;

  constructor(name: string = LIFEHUB_DB_NAME) {
    super(name);
    this.version(LIFEHUB_SCHEMA_VERSION).stores({
      settings: 'key, updatedAt',
      habits: 'id, category, archived, createdAt',
      habitLogs: 'id, habitId, date, [habitId+date]',
      journalEntries: 'id, createdAt, updatedAt',
    });
  }
}

export const db = new LifeHubDatabase();

export interface DatabaseStats {
  schemaVersion: number;
  totalRecords: number;
  counts: {
    settings: number;
    habits: number;
    habitLogs: number;
    journalEntries: number;
  };
}

export async function getDatabaseStats(targetDb: LifeHubDatabase = db): Promise<DatabaseStats> {
  const [settings, habits, habitLogs, journalEntries] = await Promise.all([
    targetDb.settings.count(),
    targetDb.habits.count(),
    targetDb.habitLogs.count(),
    targetDb.journalEntries.count(),
  ]);

  return {
    schemaVersion: LIFEHUB_SCHEMA_VERSION,
    totalRecords: settings + habits + habitLogs + journalEntries,
    counts: { settings, habits, habitLogs, journalEntries },
  };
}
