import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.youmuslim.app',
  appName: 'YouMuslim',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#0A3B2E',
    allowMixedContent: true,
  },
  ios: {
    backgroundColor: '#0A3B2E',
    contentInset: 'never',
  },
  plugins: {
    Geolocation: {},
    LocalNotifications: {
      smallIcon: 'ic_stat_icon_config_sample',
      iconColor: '#0A3B2E',
    },
  },
};

export default config;
