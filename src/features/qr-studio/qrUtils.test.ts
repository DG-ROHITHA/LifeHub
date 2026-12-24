import { describe, expect, it } from 'vitest';
import { buildWifiQrPayload, escapeWifiField, inspectDecodedQr } from './qrUtils';

describe('qrUtils', () => {
  it('escapes special characters inside Wi-Fi fields', () => {
    expect(escapeWifiField('My;Home:Net,1\\2')).toBe('My\\;Home\\:Net\\,1\\\\2');
  });

  it('builds valid Wi-Fi QR strings and ignores empty SSID', () => {
    expect(
      buildWifiQrPayload({ ssid: '', password: 'secret', security: 'WPA' }),
    ).toBe('');

    expect(
      buildWifiQrPayload({
        ssid: 'HomeNet',
        password: 'pass;word',
        security: 'WPA',
        hidden: true,
      }),
    ).toBe('WIFI:T:WPA;S:HomeNet;P:pass\\;word;H:true;;');

    expect(
      buildWifiQrPayload({
        ssid: 'Guest',
        password: 'ignored',
        security: 'nopass',
      }),
    ).toBe('WIFI:T:nopass;S:Guest;P:;H:false;;');
  });

  it('classifies safe URLs vs unsafe schemes when scanning QR codes', () => {
    const safe = inspectDecodedQr('https://example.com/notes');
    expect(safe.looksUnsafeScheme).toBe(false);
    expect(safe.safeLink).toBe('https://example.com/notes');

    const unsafe = inspectDecodedQr('javascript:alert(1)');
    expect(unsafe.looksUnsafeScheme).toBe(true);
    expect(unsafe.safeLink).toBeNull();

    const plain = inspectDecodedQr('Buy milk and eggs');
    expect(plain.looksUnsafeScheme).toBe(false);
    expect(plain.safeLink).toBeNull();
  });
});
