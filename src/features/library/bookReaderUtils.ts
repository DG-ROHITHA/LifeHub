export const BOOK_PAGE_CHAR_LIMIT = 2400;

/**
 * Splits a downloaded plain-text book into comfortable, page-sized reading chunks
 * without breaking words in half.
 */
export function paginateBookText(
  rawText: string,
  charsPerPage: number = BOOK_PAGE_CHAR_LIMIT,
): string[] {
  const cleaned = rawText.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  const pages: string[] = [];
  let cursor = 0;

  while (cursor < cleaned.length) {
    if (cursor + charsPerPage >= cleaned.length) {
      pages.push(cleaned.slice(cursor).trim());
      break;
    }

    let splitAt = cursor + charsPerPage;
    // Prefer breaking at a paragraph boundary first, then newline, then space.
    const paraBreak = cleaned.lastIndexOf('\n\n', splitAt);
    if (paraBreak > cursor + charsPerPage * 0.6) {
      splitAt = paraBreak;
    } else {
      const lineBreak = cleaned.lastIndexOf('\n', splitAt);
      if (lineBreak > cursor + charsPerPage * 0.65) {
        splitAt = lineBreak;
      } else {
        const spaceBreak = cleaned.lastIndexOf(' ', splitAt);
        if (spaceBreak > cursor + charsPerPage * 0.7) {
          splitAt = spaceBreak;
        }
      }
    }

    pages.push(cleaned.slice(cursor, splitAt).trim());
    cursor = splitAt;
  }

  return pages.filter(Boolean);
}

/**
 * Estimates UTF-8 byte size of a stored string (for honest storage display).
 */
export function estimateTextBytes(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return text.length;
}

/**
 * Trims Project Gutenberg license header/footer boilerplate when present
 * so the reader opens straight into the actual book.
 */
export function trimGutenbergBoilerplate(rawText: string): string {
  let text = rawText.replace(/\r\n/g, '\n');
  const startMatch = text.match(/\*\*\* START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^*]*\*\*\*/i);
  if (startMatch && startMatch.index !== undefined) {
    text = text.slice(startMatch.index + startMatch[0].length);
  }
  const endMatch = text.match(/\*\*\* END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^*]*\*\*\*/i);
  if (endMatch && endMatch.index !== undefined) {
    text = text.slice(0, endMatch.index);
  }
  return text.trim();
}
