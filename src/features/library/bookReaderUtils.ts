export const BOOK_PAGE_CHAR_LIMIT = 2000;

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
    const paraBreak = cleaned.lastIndexOf('\n\n', splitAt);
    if (paraBreak > cursor + charsPerPage * 0.55) {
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
 * Trims Project Gutenberg license header/footer boilerplate AND unwraps hard
 * 70-character line breaks into smooth, mobile-friendly paragraphs.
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

  // Unwrap hard single-newline wraps inside paragraphs while preserving blank-line paragraph breaks.
  const paragraphs = text
    .trim()
    .split(/\n{2,}/)
    .map((para) => {
      const trimmed = para.trim();
      if (!trimmed) return '';
      // Keep short headings / verse lines intact if they look like a title
      const lines = trimmed.split('\n').map((l) => l.trim());
      if (lines.length === 1) return lines[0];
      return lines.join(' ').replace(/\s{2,}/g, ' ');
    })
    .filter(Boolean);

  return paragraphs.join('\n\n');
}
