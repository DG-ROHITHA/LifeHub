import { safeExternalHref } from '../../core/security/sanitize';

export type QrMode = 'text' | 'url' | 'wifi';
export type WifiSecurity = 'WPA' | 'WEP' | 'nopass';

export interface WifiQrInput {
  ssid: string;
  password: string;
  security: WifiSecurity;
  hidden?: boolean;
}

/**
 * Escapes special characters required by the standard Wi-Fi QR code specification.
 */
export function escapeWifiField(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/:/g, '\\:');
}

/**
 * Builds a standard `WIFI:` QR payload recognized by Android and iOS cameras.
 */
export function buildWifiQrPayload({ ssid, password, security, hidden = false }: WifiQrInput): string {
  const trimmedSsid = ssid.trim();
  if (!trimmedSsid) return '';

  const safeSsid = escapeWifiField(trimmedSsid);
  const safePass = security === 'nopass' ? '' : escapeWifiField(password);
  const hiddenFlag = hidden ? 'true' : 'false';

  return `WIFI:T:${security};S:${safeSsid};P:${safePass};H:${hiddenFlag};;`;
}

export const MAX_QR_PAYLOAD_LENGTH = 1500;

export interface DecodedQrInfo {
  rawText: string;
  safeLink: string | null;
  looksUnsafeScheme: boolean;
}

/**
 * Classifies decoded QR text safely without ever executing or rendering HTML.
 */
export function inspectDecodedQr(rawText: string): DecodedQrInfo {
  const trimmed = rawText.trim();
  const lowered = trimmed.toLowerCase();
  const looksUnsafeScheme =
    lowered.startsWith('javascript:') ||
    lowered.startsWith('data:') ||
    lowered.startsWith('vbscript:');

  let safeLink: string | null = null;
  if (/^https?:\/\//i.test(trimmed)) {
    safeLink = safeExternalHref(trimmed);
  }

  return {
    rawText,
    safeLink,
    looksUnsafeScheme,
  };
}
