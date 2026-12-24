import { describe, expect, it } from 'vitest';
import {
  FILE_PRESETS,
  formatBytes,
  sanitizeFileName,
  validateFile,
} from './fileValidation';

describe('sanitizeFileName', () => {
  it('removes folder traversal prefixes and unsafe characters', () => {
    expect(sanitizeFileName('../../secret/my:file*name?.pdf')).toBe('my_file_name_.pdf');
    expect(sanitizeFileName('C:\\Users\\demo\\notes.txt')).toBe('notes.txt');
  });

  it('falls back to "file" when input is empty or only dots', () => {
    expect(sanitizeFileName('')).toBe('file');
    expect(sanitizeFileName('...')).toBe('file');
  });
});

describe('validateFile', () => {
  it('accepts a valid JSON backup file', () => {
    const result = validateFile(
      { name: 'lifehub-backup.json', size: 1024, type: 'application/json' },
      FILE_PRESETS.backupJson,
    );
    expect(result.valid).toBe(true);
    expect(result.extension).toBe('.json');
  });

  it('rejects empty files', () => {
    const result = validateFile(
      { name: 'empty.json', size: 0, type: 'application/json' },
      FILE_PRESETS.backupJson,
    );
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/empty/i);
  });

  it('rejects oversized files', () => {
    const result = validateFile(
      { name: 'huge.json', size: FILE_PRESETS.backupJson.maxBytes + 1, type: 'application/json' },
      FILE_PRESETS.backupJson,
    );
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/too large/i);
  });

  it('rejects disallowed extensions and mismatched MIME types', () => {
    const badExt = validateFile(
      { name: 'script.exe', size: 200, type: 'application/octet-stream' },
      FILE_PRESETS.documents,
    );
    expect(badExt.valid).toBe(false);

    const badMime = validateFile(
      { name: 'fake.json', size: 200, type: 'text/html' },
      FILE_PRESETS.backupJson,
    );
    expect(badMime.valid).toBe(false);
  });

  it('allows valid extension when OS reports empty MIME type', () => {
    const result = validateFile(
      { name: 'notes.md', size: 512, type: '' },
      FILE_PRESETS.documents,
    );
    expect(result.valid).toBe(true);
  });
});

describe('formatBytes', () => {
  it('formats bytes cleanly across units', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});
