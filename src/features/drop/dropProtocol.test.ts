import { describe, expect, it } from 'vitest';
import {
  decodeSignalPayload,
  DROP_MAX_FILE_BYTES,
  encodeSignalPayload,
  validateIncomingMeta,
} from './dropProtocol';

describe('dropProtocol', () => {
  it('encodes and decodes WebRTC offer and answer signals', () => {
    const encoded = encodeSignalPayload('offer', 'v=0\r\no=- 123 2 IN IP4 127.0.0.1');
    const decoded = decodeSignalPayload(encoded, 'offer');
    expect(decoded.kind).toBe('offer');
    expect(decoded.sdp).toContain('v=0');
  });

  it('rejects mismatched signal kinds and malformed JSON', () => {
    const offer = encodeSignalPayload('offer', 'sdp-data');
    expect(() => decodeSignalPayload(offer, 'answer')).toThrow(/answer code/i);
    expect(() => decodeSignalPayload('not-json', 'offer')).toThrow(/Invalid transfer code/i);
  });

  it('sanitizes incoming file names and enforces size limits', () => {
    const meta = validateIncomingMeta({
      type: 'meta',
      name: '../../evil/photo.png',
      size: 2048,
      mime: 'image/png',
    });
    expect(meta.name).toBe('photo.png');

    expect(() =>
      validateIncomingMeta({
        type: 'meta',
        name: 'huge.zip',
        size: DROP_MAX_FILE_BYTES + 1,
        mime: 'application/zip',
      }),
    ).toThrow(/250 MB/i);
  });
});
