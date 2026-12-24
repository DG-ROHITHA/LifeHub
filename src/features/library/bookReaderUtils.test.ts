import { describe, expect, it } from 'vitest';
import {
  estimateTextBytes,
  paginateBookText,
  trimGutenbergBoilerplate,
} from './bookReaderUtils';

describe('bookReaderUtils', () => {
  it('splits long book text into readable pages without losing words', () => {
    const sample = Array.from({ length: 40 }, (_, i) => `Paragraph ${i + 1}: Cozy reading test.`).join('\n\n');
    const pages = paginateBookText(sample, 160);
    expect(pages.length).toBeGreaterThan(3);
    expect(pages[0]).toContain('Paragraph 1:');
    expect(pages[pages.length - 1]).toContain('Paragraph 40:');
  });

  it('trims Project Gutenberg header and footer markers', () => {
    const raw = `Header noise\n*** START OF THE PROJECT GUTENBERG EBOOK DEMO ***\nChapter 1\nOnce upon a time.\n*** END OF THE PROJECT GUTENBERG EBOOK DEMO ***\nFooter noise`;
    expect(trimGutenbergBoilerplate(raw)).toBe('Chapter 1\nOnce upon a time.');
  });

  it('estimates UTF-8 byte sizes accurately', () => {
    expect(estimateTextBytes('hello')).toBe(5);
    expect(estimateTextBytes('')).toBe(0);
  });
});
