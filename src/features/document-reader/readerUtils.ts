import { getFileExtension, sanitizeFileName, validateFile } from '../../core/validation/fileValidation';

export type DocumentKind =
  | 'pdf'
  | 'docx'
  | 'xlsx'
  | 'csv'
  | 'text'
  | 'image'
  | 'audio'
  | 'video'
  | 'pptx'
  | 'unsupported';

export const READER_MAX_ROWS = 500;
export const READER_MAX_COLS = 50;

export const READER_ACCEPT = [
  '.pdf',
  '.docx',
  '.xlsx',
  '.csv',
  '.txt',
  '.md',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.mp3',
  '.m4a',
  '.wav',
  '.ogg',
  '.mp4',
  '.webm',
  '.pptx',
].join(',');

const EXT_TO_KIND: Record<string, DocumentKind> = {
  '.pdf': 'pdf',
  '.docx': 'docx',
  '.xlsx': 'xlsx',
  '.csv': 'csv',
  '.txt': 'text',
  '.md': 'text',
  '.png': 'image',
  '.jpg': 'image',
  '.jpeg': 'image',
  '.webp': 'image',
  '.gif': 'image',
  '.mp3': 'audio',
  '.m4a': 'audio',
  '.wav': 'audio',
  '.ogg': 'audio',
  '.mp4': 'video',
  '.webm': 'video',
  '.pptx': 'pptx',
};

export function detectDocumentKind(fileName: string): DocumentKind {
  const ext = getFileExtension(fileName);
  return EXT_TO_KIND[ext] ?? 'unsupported';
}

export const DOCUMENT_MAX_BYTES: Record<DocumentKind, number> = {
  pdf: 50 * 1024 * 1024,
  docx: 25 * 1024 * 1024,
  xlsx: 25 * 1024 * 1024,
  csv: 15 * 1024 * 1024,
  text: 5 * 1024 * 1024,
  image: 20 * 1024 * 1024,
  audio: 200 * 1024 * 1024,
  video: 250 * 1024 * 1024,
  pptx: 50 * 1024 * 1024,
  unsupported: 0,
};

export interface ReaderValidation {
  ok: boolean;
  kind: DocumentKind;
  sanitizedName: string;
  error?: string;
}

export function validateReaderFile(file: Pick<File, 'name' | 'size' | 'type'>): ReaderValidation {
  const sanitizedName = sanitizeFileName(file.name);
  const kind = detectDocumentKind(sanitizedName);

  if (kind === 'unsupported') {
    const ext = getFileExtension(sanitizedName);
    return {
      ok: false,
      kind,
      sanitizedName,
      error: `Unsupported file type "${ext || 'unknown'}". LifeHub Reader does not execute files (like .html, .svg, or .exe).`,
    };
  }

  if (kind === 'pptx') {
    return {
      ok: false,
      kind,
      sanitizedName,
      error:
        'PPTX preview is not included yet because pure-JS slide rendering loses layout accuracy. Tip: export your slides to PDF and open the PDF right here!',
    };
  }

  const result = validateFile(file, {
    allowedExtensions: [getFileExtension(sanitizedName)],
    maxBytes: DOCUMENT_MAX_BYTES[kind],
  });

  if (!result.valid) {
    return {
      ok: false,
      kind,
      sanitizedName,
      error: result.error,
    };
  }

  return { ok: true, kind, sanitizedName };
}

/**
 * Truncates huge spreadsheet/CSV grids safely so mobile browsers never freeze.
 */
export function capTableRows(rows: unknown[][]): {
  headers: string[];
  body: string[][];
  truncatedRows: boolean;
  truncatedCols: boolean;
} {
  const truncatedRows = rows.length > READER_MAX_ROWS;
  const limitedRows = rows.slice(0, READER_MAX_ROWS);

  let maxCols = 0;
  for (const row of limitedRows) {
    if (row.length > maxCols) maxCols = row.length;
  }
  const truncatedCols = maxCols > READER_MAX_COLS;
  const colCount = Math.min(maxCols, READER_MAX_COLS);

  const normalize = (row: unknown[]): string[] =>
    Array.from({ length: colCount }, (_, i) => {
      const value = row[i];
      if (value === null || value === undefined) return '';
      if (value instanceof Date) return value.toISOString().slice(0, 10);
      return String(value);
    });

  const [first, ...rest] = limitedRows;
  return {
    headers: first ? normalize(first) : [],
    body: rest.map(normalize),
    truncatedRows,
    truncatedCols,
  };
}
