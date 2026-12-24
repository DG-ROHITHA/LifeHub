import { describe, expect, it } from 'vitest';
import { isSafeUrl, safeExternalHref, sanitizeHtml } from './sanitize';

describe('sanitizeHtml', () => {
  it('keeps safe formatting tags and text', () => {
    const output = sanitizeHtml('<p>Hello <strong>LifeHub</strong></p>');
    expect(output).toBe('<p>Hello <strong>LifeHub</strong></p>');
  });

  it('strips scripts, iframes, and inline event handlers', () => {
    const dirty =
      '<div onclick="alert(1)"><script>alert("xss")</script><iframe src="https://evil.test"></iframe><img src="x" onerror="alert(2)">Safe</div>';
    const clean = sanitizeHtml(dirty);

    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('<iframe');
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('onerror');
    expect(clean).toContain('Safe');
  });

  it('removes javascript: links', () => {
    const clean = sanitizeHtml('<a href="javascript:alert(1)">Click</a>');
    expect(clean).not.toContain('javascript:');
  });
});

describe('isSafeUrl & safeExternalHref', () => {
  it('allows https, http, mailto, and safe relative paths', () => {
    expect(isSafeUrl('https://example.com')).toBe(true);
    expect(isSafeUrl('http://localhost:5173')).toBe(true);
    expect(isSafeUrl('mailto:hello@example.com')).toBe(true);
    expect(isSafeUrl('/settings')).toBe(true);
    expect(safeExternalHref('  https://example.com  ')).toBe('https://example.com');
  });

  it('blocks javascript:, data:, vbscript:, and protocol-relative URLs', () => {
    expect(isSafeUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeUrl('vbscript:msgbox(1)')).toBe(false);
    expect(isSafeUrl('//evil.example/script.js')).toBe(false);
    expect(safeExternalHref('javascript:alert(1)')).toBeNull();
  });
});
