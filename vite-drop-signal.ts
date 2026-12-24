import os from 'node:os';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

interface SignalMessage {
  id: number;
  from: string;
  payload: unknown;
  at: number;
}

interface RoomState {
  messages: SignalMessage[];
  updatedAt: number;
}

const ROOM_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_ROOMS = 50;
const MAX_BODY_BYTES = 32 * 1024; // 32 KB cap (only tiny SDP handshakes, never files!)
const ROOM_ID_RE = /^[a-zA-Z0-9]{4,12}$/;

function getLocalLanIp(): string | null {
  const nets = os.networkInterfaces();
  const candidates: string[] = [];

  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === 'IPv4' && !net.internal) {
        candidates.push(net.address);
      }
    }
  }

  // Prefer common home Wi-Fi private IP ranges first
  return (
    candidates.find((ip) => ip.startsWith('192.168.')) ??
    candidates.find((ip) => ip.startsWith('10.')) ??
    candidates[0] ??
    null
  );
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Signal payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/**
 * Tiny in-memory WebRTC signaling relay mounted inside the Vite dev/preview server.
 * Only relays tiny SDP offer/answer handshakes on your local Wi-Fi—never files.
 */
export function localDropSignalPlugin(): Plugin {
  const rooms = new Map<string, RoomState>();
  let nextId = 1;

  const pruneRooms = () => {
    const now = Date.now();
    for (const [id, room] of rooms.entries()) {
      if (now - room.updatedAt > ROOM_TTL_MS) {
        rooms.delete(id);
      }
    }
  };

  return {
    name: 'lifehub-local-drop-signal',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = req.url ?? '';
        if (!rawUrl.startsWith('/__drop-signal/')) {
          next();
          return;
        }

        pruneRooms();
        const parsed = new URL(rawUrl, 'http://localhost');

        if (req.method === 'GET' && parsed.pathname === '/__drop-signal/info') {
          const address = server.httpServer?.address();
          const port =
            typeof address === 'object' && address !== null ? address.port : 5173;
          sendJson(res, 200, {
            available: true,
            lanIp: getLocalLanIp(),
            port,
          });
          return;
        }

        if (req.method === 'POST' && parsed.pathname === '/__drop-signal/send') {
          void (async () => {
            try {
              const raw = await readBody(req);
              const body = JSON.parse(raw) as {
                room?: string;
                from?: string;
                payload?: unknown;
              };

              if (
                typeof body.room !== 'string' ||
                !ROOM_ID_RE.test(body.room) ||
                typeof body.from !== 'string' ||
                body.from.length === 0 ||
                body.from.length > 64 ||
                body.payload === undefined
              ) {
                sendJson(res, 400, { error: 'Invalid signaling request.' });
                return;
              }

              let room = rooms.get(body.room);
              if (!room) {
                if (rooms.size >= MAX_ROOMS) {
                  const oldestKey = rooms.keys().next().value;
                  if (oldestKey) rooms.delete(oldestKey);
                }
                room = { messages: [], updatedAt: Date.now() };
                rooms.set(body.room, room);
              }

              const message: SignalMessage = {
                id: nextId++,
                from: body.from,
                payload: body.payload,
                at: Date.now(),
              };
              room.messages.push(message);
              if (room.messages.length > 40) {
                room.messages.shift();
              }
              room.updatedAt = Date.now();

              sendJson(res, 200, { ok: true, id: message.id });
            } catch {
              sendJson(res, 400, { error: 'Could not parse signaling payload.' });
            }
          })();
          return;
        }

        if (req.method === 'GET' && parsed.pathname === '/__drop-signal/poll') {
          const roomId = parsed.searchParams.get('room') ?? '';
          const after = Number(parsed.searchParams.get('after') ?? '0');
          const exclude = parsed.searchParams.get('from') ?? '';

          if (!ROOM_ID_RE.test(roomId)) {
            sendJson(res, 400, { error: 'Invalid room id.' });
            return;
          }

          const room = rooms.get(roomId);
          const messages = room
            ? room.messages.filter((m) => m.id > after && m.from !== exclude)
            : [];
          sendJson(res, 200, { messages });
          return;
        }

        sendJson(res, 404, { error: 'Unknown signaling endpoint.' });
      });
    },
  };
}
