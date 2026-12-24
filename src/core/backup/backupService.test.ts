import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LifeHubDatabase, getDatabaseStats } from '../db/lifehubDb';
import {
  createBackupPayload,
  parseAndValidateBackup,
  restoreBackupPayload,
} from './backupService';

let testDb: LifeHubDatabase;

describe('backupService (with real IndexedDB v2)', () => {
  beforeEach(() => {
    testDb = new LifeHubDatabase(`LifeHubTest-${crypto.randomUUID()}`);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('exports and restores all planner and journal records cleanly', async () => {
    await testDb.habits.put({
      id: 'h1',
      title: 'Read 20 minutes',
      category: 'Learning',
      frequency: 'daily',
      targetPerWeek: 7,
      createdAt: '2026-12-24T10:00:00.000Z',
      archived: false,
    });
    await testDb.routines.put({
      id: 'r1',
      name: 'Morning Reset',
      timeOfDay: 'morning',
      steps: [{ id: 's1', title: 'Drink warm water' }],
      createdAt: '2026-12-24T10:01:00.000Z',
    });
    await testDb.tasks.put({
      id: 't1',
      title: 'Organize desk',
      category: 'Home',
      priority: 'medium',
      completed: false,
      createdAt: '2026-12-24T10:02:00.000Z',
    });
    await testDb.plans.put({
      id: 'p1',
      title: 'Sketching week',
      description: 'Draw 3 cozy objects',
      category: 'Creative',
      status: 'active',
      milestones: [{ id: 'm1', title: 'Draw mug', done: true }],
      createdAt: '2026-12-24T10:03:00.000Z',
      updatedAt: '2026-12-24T10:03:00.000Z',
    });
    await testDb.journalEntries.put({
      id: 'j1',
      title: 'First note',
      content: 'Setting up LifeHub locally.',
      createdAt: '2026-12-24T10:05:00.000Z',
      updatedAt: '2026-12-24T10:05:00.000Z',
    });

    const payload = await createBackupPayload(testDb, 'dark');
    const serialized = JSON.stringify(payload);
    const validated = parseAndValidateBackup(serialized);

    const targetDb = new LifeHubDatabase(`LifeHubRestore-${crypto.randomUUID()}`);
    try {
      const result = await restoreBackupPayload(validated, targetDb);
      expect(result.restoredRecords).toBe(5);
      expect(result.theme).toBe('dark');

      const stats = await getDatabaseStats(targetDb);
      expect(stats.counts.habits).toBe(1);
      expect(stats.counts.routines).toBe(1);
      expect(stats.counts.tasks).toBe(1);
      expect(stats.counts.plans).toBe(1);
      expect(stats.counts.journalEntries).toBe(1);
    } finally {
      await targetDb.delete();
    }
  });

  it('stays compatible with older v1 backups missing planner tables', () => {
    const v1Json = JSON.stringify({
      app: 'lifehub',
      schemaVersion: 1,
      exportedAt: '2026-12-24T00:00:00.000Z',
      data: { settings: [], habits: [], habitLogs: [], journalEntries: [] },
    });
    const parsed = parseAndValidateBackup(v1Json);
    expect(parsed.data.routines).toEqual([]);
    expect(parsed.data.tasks).toEqual([]);
    expect(parsed.data.plans).toEqual([]);
  });

  it('rejects invalid JSON, foreign files, unsupported versions, and malformed records', () => {
    expect(() => parseAndValidateBackup('not-json')).toThrow(/not valid JSON/i);

    expect(() =>
      parseAndValidateBackup(JSON.stringify({ app: 'other-app', schemaVersion: 1 })),
    ).toThrow(/not a LifeHub backup/i);

    expect(() =>
      parseAndValidateBackup(
        JSON.stringify({
          app: 'lifehub',
          schemaVersion: 99,
          exportedAt: '2026-12-24T00:00:00.000Z',
          data: { settings: [], habits: [], habitLogs: [], journalEntries: [] },
        }),
      ),
    ).toThrow(/Unsupported backup version/i);

    expect(() =>
      parseAndValidateBackup(
        JSON.stringify({
          app: 'lifehub',
          schemaVersion: 2,
          exportedAt: '2026-12-24T00:00:00.000Z',
          data: {
            settings: [],
            habits: [{ id: 'bad' }],
            habitLogs: [],
            journalEntries: [],
          },
        }),
      ),
    ).toThrow(/malformed item/i);
  });
});
