import { describe, expect, it } from 'vitest';
import {
  buildDropJoinUrl,
  generateRoomCode,
  isValidRoomCode,
} from './localSignalClient';

describe('localSignalClient', () => {
  it('generates valid short room codes without ambiguous characters', () => {
    const code = generateRoomCode(6);
    expect(code).toHaveLength(6);
    expect(isValidRoomCode(code)).toBe(true);
    expect(isValidRoomCode('ab')).toBe(false);
    expect(isValidRoomCode('bad room!')).toBe(false);
  });

  it('replaces localhost with the LAN IP so phones on the same Wi-Fi can open it', () => {
    const url = buildDropJoinUrl('K7M2P9', {
      origin: 'http://localhost:5173',
      lanIp: '192.168.1.42',
      port: 5173,
    });
    expect(url).toBe('http://192.168.1.42:5173/drop?room=K7M2P9');
  });

  it('preserves existing public or LAN origins when already reachable', () => {
    const url = buildDropJoinUrl('ABC123', {
      origin: 'http://192.168.0.10:5173',
      lanIp: '192.168.0.10',
      port: 5173,
    });
    expect(url).toBe('http://192.168.0.10:5173/drop?room=ABC123');
  });
});
