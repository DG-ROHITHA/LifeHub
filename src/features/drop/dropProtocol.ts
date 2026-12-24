import { sanitizeFileName } from '../../core/validation/fileValidation';

export const DROP_CHUNK_SIZE = 16 * 1024; // 16 KB safe WebRTC DataChannel chunk size
export const DROP_MAX_FILE_BYTES = 250 * 1024 * 1024; // 250 MB safety cap

export interface DropFileMeta {
  type: 'meta';
  name: string;
  size: number;
  mime: string;
}

export interface DropCompleteSignal {
  type: 'done';
}

export interface DropGrabSignal {
  type: 'grab';
  name: string;
  size: number;
}

export interface DropReleaseSignal {
  type: 'drop';
}

export type DropControlMessage =
  | DropFileMeta
  | DropCompleteSignal
  | DropGrabSignal
  | DropReleaseSignal;

export interface DropSignalPayload {
  v: 1;
  kind: 'offer' | 'answer';
  sdp: string;
}

/**
 * Encodes a WebRTC SDP offer/answer into a compact string for QR codes or copy-paste.
 */
export function encodeSignalPayload(kind: 'offer' | 'answer', sdp: string): string {
  const payload: DropSignalPayload = { v: 1, kind, sdp };
  return JSON.stringify(payload);
}

/**
 * Parses and validates a pasted or scanned WebRTC offer/answer string.
 */
export function decodeSignalPayload(
  raw: string,
  expectedKind: 'offer' | 'answer',
): DropSignalPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.trim());
  } catch {
    throw new Error('Invalid transfer code. Make sure you copied or scanned the full code.');
  }

  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    (parsed as DropSignalPayload).v !== 1 ||
    (parsed as DropSignalPayload).kind !== expectedKind ||
    typeof (parsed as DropSignalPayload).sdp !== 'string' ||
    (parsed as DropSignalPayload).sdp.length === 0
  ) {
    throw new Error(`Expected a valid LifeHub Drop ${expectedKind} code.`);
  }

  return parsed as DropSignalPayload;
}

/**
 * Validates incoming file metadata before accepting chunks over WebRTC.
 */
export function validateIncomingMeta(raw: unknown): DropFileMeta {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error('Invalid file metadata received.');
  }
  const candidate = raw as Partial<DropFileMeta>;
  if (
    candidate.type !== 'meta' ||
    typeof candidate.name !== 'string' ||
    typeof candidate.size !== 'number' ||
    !Number.isFinite(candidate.size) ||
    candidate.size <= 0 ||
    candidate.size > DROP_MAX_FILE_BYTES
  ) {
    throw new Error('Incoming file metadata is invalid or exceeds the 250 MB limit.');
  }

  return {
    type: 'meta',
    name: sanitizeFileName(candidate.name),
    size: candidate.size,
    mime: typeof candidate.mime === 'string' ? candidate.mime : 'application/octet-stream',
  };
}
