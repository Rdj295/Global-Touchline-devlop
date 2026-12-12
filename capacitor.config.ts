import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.globaltouchline.game',
  appName: 'Global Touchline',
  webDir: 'dist',
  backgroundColor: '#070D1A',
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    backgroundColor: '#070D1A',
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
