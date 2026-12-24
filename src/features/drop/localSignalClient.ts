const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates a short, easy-to-read room code (no ambiguous 0/O/1/I characters).
 */
export function generateRoomCode(length = 6): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => ROOM_ALPHABET[b % ROOM_ALPHABET.length]).join('');
}

export function isValidRoomCode(value: string): boolean {
  return /^[a-zA-Z0-9]{4,12}$/.test(value.trim());
}

/**
 * Builds a short, mobile-scannable URL pointing straight to LifeHub Drop with the room code.
 */
export function buildDropJoinUrl(
  roomCode: string,
  options: { origin: string; lanIp?: string | null; port?: number | null },
): string {
  const safeRoom = encodeURIComponent(roomCode.trim());
  try {
    const parsed = new URL(options.origin);
    const isLocalhost =
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '[::1]';

    if (isLocalhost && options.lanIp) {
      const portPart = options.port ?? (parsed.port ? Number(parsed.port) : 5173);
      return `${parsed.protocol}//${options.lanIp}:${portPart}/drop?room=${safeRoom}`;
    }

    return `${parsed.origin}/drop?room=${safeRoom}`;
  } catch {
    return `/drop?room=${safeRoom}`;
  }
}

export interface LocalSignalInfo {
  available: boolean;
  lanIp: string | null;
  port: number;
}

export async function fetchLocalSignalInfo(): Promise<LocalSignalInfo> {
  try {
    const res = await fetch('/__drop-signal/info', { cache: 'no-store' });
    if (!res.ok) return { available: false, lanIp: null, port: 5173 };
    const data = (await res.json()) as Partial<LocalSignalInfo>;
    return {
      available: Boolean(data.available),
      lanIp: typeof data.lanIp === 'string' ? data.lanIp : null,
      port: typeof data.port === 'number' ? data.port : 5173,
    };
  } catch {
    return { available: false, lanIp: null, port: 5173 };
  }
}

export async function postRoomSignal(
  room: string,
  from: string,
  payload: unknown,
): Promise<boolean> {
  try {
    const res = await fetch('/__drop-signal/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room, from, payload }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export interface PolledSignal {
  id: number;
  from: string;
  payload: unknown;
  at: number;
}

export async function pollRoomSignals(
  room: string,
  from: string,
  after: number,
): Promise<PolledSignal[]> {
  try {
    const params = new URLSearchParams({
      room,
      from,
      after: String(after),
    });
    const res = await fetch(`/__drop-signal/poll?${params.toString()}`, {
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { messages?: PolledSignal[] };
    return Array.isArray(data.messages) ? data.messages : [];
  } catch {
    return [];
  }
}
