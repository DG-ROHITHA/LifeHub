import { describe, expect, it } from 'vitest';
import {
  capTableRows,
  detectDocumentKind,
  READER_MAX_COLS,
  READER_MAX_ROWS,
  validateReaderFile,
} from './readerUtils';

describe('readerUtils', () => {
  it('detects supported document and media extensions', () => {
    expect(detectDocumentKind('report.pdf')).toBe('pdf');
    expect(detectDocumentKind('notes.DOCX')).toBe('docx');
    expect(detectDocumentKind('budget.xlsx')).toBe('xlsx');
    expect(detectDocumentKind('data.csv')).toBe('csv');
    expect(detectDocumentKind('readme.md')).toBe('text');
    expect(detectDocumentKind('photo.webp')).toBe('image');
    expect(detectDocumentKind('song.mp3')).toBe('audio');
    expect(detectDocumentKind('clip.mp4')).toBe('video');
    expect(detectDocumentKind('script.html')).toBe('unsupported');
  });

  it('rejects executable/HTML/SVG files and explains PPTX honestly', () => {
    const html = validateReaderFile({ name: 'evil.html', size: 120, type: 'text/html' });
    expect(html.ok).toBe(false);
    expect(html.error).toMatch(/does not execute/i);

    const pptx = validateReaderFile({
      name: 'slides.pptx',
      size: 4096,
      type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    });
    expect(pptx.ok).toBe(false);
    expect(pptx.error).toMatch(/export your slides to PDF/i);

    const validPdf = validateReaderFile({ name: 'book.pdf', size: 2048, type: 'application/pdf' });
    expect(validPdf.ok).toBe(true);
    expect(validPdf.kind).toBe('pdf');
  });

  it('caps huge spreadsheet tables to protect mobile performance', () => {
    const hugeRows = Array.from({ length: READER_MAX_ROWS + 25 }, (_, r) =>
      Array.from({ length: READER_MAX_COLS + 5 }, (_, c) => `r${r}c${c}`),
    );
    const result = capTableRows(hugeRows);
    expect(result.truncatedRows).toBe(true);
    expect(result.truncatedCols).toBe(true);
    expect(result.headers).toHaveLength(READER_MAX_COLS);
    expect(result.body).toHaveLength(READER_MAX_ROWS - 1);
  });
});
