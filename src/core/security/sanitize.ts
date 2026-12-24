import DOMPurify from 'dompurify';

const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

/**
 * Cleans untrusted HTML (for example, converted DOCX content or RSS summaries)
 * so embedded scripts, event handlers, iframes, and dangerous links cannot run.
 */
export function sanitizeHtml(dirtyHtml: string): string {
  if (!dirtyHtml) return '';

  return DOMPurify.sanitize(dirtyHtml, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'style'],
  });
}

/**
 * Checks whether a URL uses a safe protocol before rendering it in links.
 * Blocks `javascript:`, `data:`, `vbscript:`, and malformed URLs.
 */
export function isSafeUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;

  // Reject protocol-relative URLs or control characters
  if (trimmed.startsWith('//') || [...trimmed].some((ch) => ch.charCodeAt(0) < 32)) {
    return false;
  }

  // Allow safe relative paths
  if (trimmed.startsWith('/') || trimmed.startsWith('./') || trimmed.startsWith('../')) {
    return true;
  }

  try {
    const parsed = new URL(trimmed);
    return SAFE_PROTOCOLS.has(parsed.protocol.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Returns the trimmed URL if it is safe to use as an `<a href>`, otherwise `null`.
 */
export function safeExternalHref(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  return isSafeUrl(trimmed) ? trimmed : null;
}
