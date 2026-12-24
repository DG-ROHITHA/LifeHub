export interface FileValidationOptions {
  /** Allowed lowercase file extensions WITH leading dot, e.g. ['.json', '.pdf']. */
  allowedExtensions: readonly string[];
  /** Optional allowed MIME types (checked when the browser reports a non-empty type). */
  allowedMimeTypes?: readonly string[];
  /** Maximum permitted size in bytes. */
  maxBytes: number;
  /** Whether a 0-byte empty file should be rejected. Defaults to true. */
  rejectEmpty?: boolean;
}

export interface FileValidationResult {
  valid: boolean;
  sanitizedName: string;
  extension: string;
  error?: string;
}

export const FILE_PRESETS = {
  backupJson: {
    allowedExtensions: ['.json'],
    allowedMimeTypes: ['application/json', 'text/json', 'text/plain'],
    maxBytes: 10 * 1024 * 1024, // 10 MB
  },
  documents: {
    allowedExtensions: ['.pdf', '.docx', '.xlsx', '.csv', '.pptx', '.txt', '.md'],
    maxBytes: 50 * 1024 * 1024, // 50 MB
  },
  images: {
    allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif'],
    allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
    maxBytes: 20 * 1024 * 1024, // 20 MB
  },
  media: {
    allowedExtensions: ['.mp3', '.m4a', '.wav', '.ogg', '.mp4', '.webm'],
    maxBytes: 250 * 1024 * 1024, // 250 MB
  },
} as const satisfies Record<string, FileValidationOptions>;

const MAX_FILENAME_LENGTH = 120;

/**
 * Removes directory paths and unsafe characters from a user-supplied filename
 * so it is safe to display or save on disk.
 */
export function sanitizeFileName(rawName: string): string {
  // Drop any folder prefix (both forward and backward slashes)
  const baseName = rawName.split(/[\\/]/).pop() ?? '';

  // Remove control characters, reserved filesystem characters, and repeated dots
  const cleaned = [...baseName]
    .filter((ch) => ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) !== 127)
    .join('')
    .replace(/[<>:"|?*]/g, '_')
    .replace(/\.{2,}/g, '.')
    .trim()
    .replace(/^\.+/, '');

  if (!cleaned) return 'file';
  if (cleaned.length <= MAX_FILENAME_LENGTH) return cleaned;

  const dotIndex = cleaned.lastIndexOf('.');
  if (dotIndex > 0 && cleaned.length - dotIndex <= 10) {
    const ext = cleaned.slice(dotIndex);
    const stem = cleaned.slice(0, MAX_FILENAME_LENGTH - ext.length);
    return `${stem}${ext}`;
  }

  return cleaned.slice(0, MAX_FILENAME_LENGTH);
}

export function getFileExtension(fileName: string): string {
  const safe = sanitizeFileName(fileName);
  const dotIndex = safe.lastIndexOf('.');
  if (dotIndex <= 0) return '';
  return safe.slice(dotIndex).toLowerCase();
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/**
 * Validates file name, extension, MIME type (if supplied), and byte size before opening or importing.
 */
export function validateFile(
  file: Pick<File, 'name' | 'size' | 'type'>,
  options: FileValidationOptions,
): FileValidationResult {
  const sanitizedName = sanitizeFileName(file.name);
  const extension = getFileExtension(sanitizedName);
  const rejectEmpty = options.rejectEmpty ?? true;

  if (rejectEmpty && file.size === 0) {
    return {
      valid: false,
      sanitizedName,
      extension,
      error: 'This file is empty and cannot be opened.',
    };
  }

  if (file.size > options.maxBytes) {
    return {
      valid: false,
      sanitizedName,
      extension,
      error: `File is too large (${formatBytes(file.size)}). Maximum allowed is ${formatBytes(options.maxBytes)}.`,
    };
  }

  const allowedExt = new Set(options.allowedExtensions.map((ext) => ext.toLowerCase()));
  if (!extension || !allowedExt.has(extension)) {
    return {
      valid: false,
      sanitizedName,
      extension,
      error: `Unsupported file type "${extension || 'unknown'}". Allowed: ${options.allowedExtensions.join(', ')}.`,
    };
  }

  // Some browsers/OSes report an empty MIME type for valid files (e.g. .md or .csv).
  // When a non-empty MIME type IS reported, verify it matches the allowlist.
  const reportedMime = file.type.trim().toLowerCase();
  if (reportedMime && options.allowedMimeTypes && options.allowedMimeTypes.length > 0) {
    const allowedMime = new Set(options.allowedMimeTypes.map((mime) => mime.toLowerCase()));
    if (!allowedMime.has(reportedMime)) {
      return {
        valid: false,
        sanitizedName,
        extension,
        error: `Unexpected file content type "${reportedMime}".`,
      };
    }
  }

  return {
    valid: true,
    sanitizedName,
    extension,
  };
}
