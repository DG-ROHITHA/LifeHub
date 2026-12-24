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

export const LIFEHUB_DB_NAME = 'LifeHubDB';
export const LIFEHUB_SCHEMA_VERSION = 2;

/**
 * Local-first IndexedDB database managed by Dexie.
 * Version 2 keeps all v1 tables untouched and adds routines, routineLogs, tasks, and plans.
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

  constructor(name: string = LIFEHUB_DB_NAME) {
    super(name);
    this.version(1).stores({
      settings: 'key, updatedAt',
      habits: 'id, category, archived, createdAt',
      habitLogs: 'id, habitId, date, [habitId+date]',
      journalEntries: 'id, createdAt, updatedAt',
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
  };
}

export async function getDatabaseStats(targetDb: LifeHubDatabase = db): Promise<DatabaseStats> {
  const [settings, habits, habitLogs, routines, routineLogs, tasks, plans, journalEntries] =
    await Promise.all([
      targetDb.settings.count(),
      targetDb.habits.count(),
      targetDb.habitLogs.count(),
      targetDb.routines.count(),
      targetDb.routineLogs.count(),
      targetDb.tasks.count(),
      targetDb.plans.count(),
      targetDb.journalEntries.count(),
    ]);

  return {
    schemaVersion: LIFEHUB_SCHEMA_VERSION,
    totalRecords:
      settings + habits + habitLogs + routines + routineLogs + tasks + plans + journalEntries,
    counts: { settings, habits, habitLogs, routines, routineLogs, tasks, plans, journalEntries },
  };
}
