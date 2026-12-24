import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LifeHubDatabase, getDatabaseStats } from '../db/lifehubDb';
import {
  createBackupPayload,
  parseAndValidateBackup,
  restoreBackupPayload,
} from './backupService';

let testDb: LifeHubDatabase;

describe('backupService (with real IndexedDB)', () => {
  beforeEach(() => {
    testDb = new LifeHubDatabase(`LifeHubTest-${crypto.randomUUID()}`);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('exports and restores database records cleanly', async () => {
    await testDb.habits.put({
      id: 'h1',
      title: 'Read 20 minutes',
      category: 'Learning',
      frequency: 'daily',
      targetPerWeek: 7,
      createdAt: '2026-12-24T10:00:00.000Z',
      archived: false,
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
      expect(result.restoredRecords).toBe(2);
      expect(result.theme).toBe('dark');

      const stats = await getDatabaseStats(targetDb);
      expect(stats.counts.habits).toBe(1);
      expect(stats.counts.journalEntries).toBe(1);
    } finally {
      await targetDb.delete();
    }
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
          schemaVersion: 1,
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
