import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.lifehub.personal',
  appName: 'LifeHub',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    // Keep cleartext HTTP disabled by default for safer networking.
    cleartext: false,
  },
  android: {
    // Allow mixed content only if ever strictly required; keep false for security.
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
