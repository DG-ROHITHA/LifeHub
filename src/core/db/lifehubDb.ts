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

export interface RoutineStep {
  id: string;
  title: string;
}

export interface RoutineRecord {
  id: string;
  name: string;
  timeOfDay: 'morning' | 'afternoon' | 'evening' | 'custom';
  steps: RoutineStep[];
  createdAt: string;
}

export interface RoutineLogRecord {
  id: string; // `${routineId}:${stepId}:${date}`
  routineId: string;
  stepId: string;
  date: string; // YYYY-MM-DD
  completedAt: string;
}

export interface TaskRecord {
  id: string;
  title: string;
  category: string;
  priority: 'low' | 'medium' | 'high';
  dueDate?: string; // YYYY-MM-DD
  completed: boolean;
  completedAt?: string;
  createdAt: string;
}

export interface PlanMilestone {
  id: string;
  title: string;
  done: boolean;
}

export interface PlanRecord {
  id: string;
  title: string;
  description: string;
  category: string;
  targetDate?: string; // YYYY-MM-DD
  status: 'active' | 'paused' | 'done';
  milestones: PlanMilestone[];
  createdAt: string;
  updatedAt: string;
}

export interface SavedArticleRecord {
  id: string;
  title: string;
  url?: string;
  source?: string;
  content: string;
  tags: string[];
  readingMinutes: number;
  isRead: boolean;
  savedAt: string;
}

export interface BookQuote {
  id: string;
  page: number;
  text: string;
  createdAt: string;
}

export interface SavedBookRecord {
  id: string;
  gutenbergId: number;
  title: string;
  authors: string[];
  subjects: string[];
  coverUrl?: string;
  readUrl?: string;
  textUrl?: string;
  textContent?: string;
  textBytes?: number;
  currentPage?: number;
  bookmarks?: number[];
  quotes?: BookQuote[];
  finished?: boolean;
  notes?: string;
  savedAt: string;
}

export interface NewsFeedRecord {
  id: string;
  name: string;
  url: string;
  category: string;
  addedAt: string;
}

export interface CachedNewsItemRecord {
  id: string;
  feedId: string;
  feedName: string;
  title: string;
  link?: string;
  summary: string;
  publishedAt: string;
  fetchedAt: string;
}

export const LIFEHUB_DB_NAME = 'LifeHubDB';
export const LIFEHUB_SCHEMA_VERSION = 3;

/**
 * Local-first IndexedDB database managed by Dexie.
 * Version 3 preserves all v1/v2 tables and adds Read-It-Later, Books, and News tables.
 */
export class LifeHubDatabase extends Dexie {
  settings!: EntityTable<SettingRecord, 'key'>;
  habits!: EntityTable<HabitRecord, 'id'>;
  habitLogs!: EntityTable<HabitLogRecord, 'id'>;
  journalEntries!: EntityTable<JournalEntryRecord, 'id'>;
  routines!: EntityTable<RoutineRecord, 'id'>;
  routineLogs!: EntityTable<RoutineLogRecord, 'id'>;
  tasks!: EntityTable<TaskRecord, 'id'>;
  plans!: EntityTable<PlanRecord, 'id'>;
  savedArticles!: EntityTable<SavedArticleRecord, 'id'>;
  savedBooks!: EntityTable<SavedBookRecord, 'id'>;
  newsFeeds!: EntityTable<NewsFeedRecord, 'id'>;
  cachedNewsItems!: EntityTable<CachedNewsItemRecord, 'id'>;

  constructor(name: string = LIFEHUB_DB_NAME) {
    super(name);
    this.version(1).stores({
      settings: 'key, updatedAt',
      habits: 'id, category, archived, createdAt',
      habitLogs: 'id, habitId, date, [habitId+date]',
      journalEntries: 'id, createdAt, updatedAt',
    });

    this.version(2).stores({
      settings: 'key, updatedAt',
      habits: 'id, category, archived, createdAt',
      habitLogs: 'id, habitId, date, [habitId+date]',
      journalEntries: 'id, createdAt, updatedAt',
      routines: 'id, timeOfDay, createdAt',
      routineLogs: 'id, routineId, date, [routineId+date]',
      tasks: 'id, completed, priority, dueDate, createdAt',
      plans: 'id, status, category, createdAt, updatedAt',
    });

    this.version(LIFEHUB_SCHEMA_VERSION).stores({
      settings: 'key, updatedAt',
      habits: 'id, category, archived, createdAt',
      habitLogs: 'id, habitId, date, [habitId+date]',
      journalEntries: 'id, createdAt, updatedAt',
      routines: 'id, timeOfDay, createdAt',
      routineLogs: 'id, routineId, date, [routineId+date]',
      tasks: 'id, completed, priority, dueDate, createdAt',
      plans: 'id, status, category, createdAt, updatedAt',
      savedArticles: 'id, isRead, savedAt',
      savedBooks: 'id, gutenbergId, savedAt',
      newsFeeds: 'id, category, addedAt',
      cachedNewsItems: 'id, feedId, publishedAt, fetchedAt',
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
    routines: number;
    routineLogs: number;
    tasks: number;
    plans: number;
    journalEntries: number;
    savedArticles: number;
    savedBooks: number;
    newsFeeds: number;
    cachedNewsItems: number;
  };
}

export async function getDatabaseStats(targetDb: LifeHubDatabase = db): Promise<DatabaseStats> {
  const [
    settings,
    habits,
    habitLogs,
    routines,
    routineLogs,
    tasks,
    plans,
    journalEntries,
    savedArticles,
    savedBooks,
    newsFeeds,
    cachedNewsItems,
  ] = await Promise.all([
    targetDb.settings.count(),
    targetDb.habits.count(),
    targetDb.habitLogs.count(),
    targetDb.routines.count(),
    targetDb.routineLogs.count(),
    targetDb.tasks.count(),
    targetDb.plans.count(),
    targetDb.journalEntries.count(),
    targetDb.savedArticles.count(),
    targetDb.savedBooks.count(),
    targetDb.newsFeeds.count(),
    targetDb.cachedNewsItems.count(),
  ]);

  return {
    schemaVersion: LIFEHUB_SCHEMA_VERSION,
    totalRecords:
      settings +
      habits +
      habitLogs +
      routines +
      routineLogs +
      tasks +
      plans +
      journalEntries +
      savedArticles +
      savedBooks +
      newsFeeds +
      cachedNewsItems,
    counts: {
      settings,
      habits,
      habitLogs,
      routines,
      routineLogs,
      tasks,
      plans,
      journalEntries,
      savedArticles,
      savedBooks,
      newsFeeds,
      cachedNewsItems,
    },
  };
}
