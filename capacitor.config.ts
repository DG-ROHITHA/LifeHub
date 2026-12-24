import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.lifehub.personal',
  appName: 'LifeHub',
  webDir: 'dist',
  plugins: {
    // Routes fetch() through native Android networking so books & feeds are never blocked by CORS.
    CapacitorHttp: {
      enabled: true,
    },
  },
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
