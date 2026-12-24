import { describe, expect, it } from 'vitest';
import { estimateReadingMinutes, parseRssXml, stripHtmlToText } from './libraryUtils';

describe('libraryUtils', () => {
  it('estimates reading time sensibly', () => {
    expect(estimateReadingMinutes('')).toBe(0);
    expect(estimateReadingMinutes('A short sentence.')).toBe(1);
    expect(estimateReadingMinutes(Array(450).fill('word').join(' '))).toBe(3);
  });

  it('strips unsafe HTML into clean plain text', () => {
    const text = stripHtmlToText('<p>Hello <script>alert(1)</script><strong>world</strong>!</p>');
    expect(text).toContain('Hello');
    expect(text).toContain('world');
    expect(text).not.toContain('alert(1)');
    expect(text).not.toContain('<script');
  });

  it('parses RSS 2.0 XML safely and blocks unsafe links', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0"><channel><title>Demo</title>
        <item>
          <title>Safe Post</title>
          <link>https://example.com/post</link>
          <description>&lt;p&gt;Read this &lt;b&gt;now&lt;/b&gt;.&lt;/p&gt;</description>
          <pubDate>Thu, 24 Dec 2026 10:00:00 GMT</pubDate>
        </item>
        <item>
          <title>Bad Link</title>
          <link>javascript:alert(1)</link>
          <description>Unsafe scheme test</description>
        </item>
      </channel></rss>`;

    const items = parseRssXml(xml, 'demo', 'Demo Feed');
    expect(items).toHaveLength(2);
    expect(items[0].title).toBe('Safe Post');
    expect(items[0].link).toBe('https://example.com/post');
    expect(items[0].summary).toContain('Read this now.');
    expect(items[1].link).toBeUndefined();
  });

  it('parses Atom XML feeds', () => {
    const atom = `<?xml version="1.0" encoding="utf-8"?>
      <feed xmlns="http://www.w3.org/2005/Atom">
        <title>Atom Feed</title>
        <entry>
          <title>Atom Entry</title>
          <id>tag:example.com,2026:1</id>
          <link rel="alternate" href="https://example.com/atom"/>
          <summary>Hello from Atom.</summary>
          <updated>2026-12-24T12:00:00Z</updated>
        </entry>
      </feed>`;

    const items = parseRssXml(atom, 'atom', 'Atom Feed');
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('Atom Entry');
    expect(items[0].link).toBe('https://example.com/atom');
    expect(items[0].summary).toBe('Hello from Atom.');
  });
});
