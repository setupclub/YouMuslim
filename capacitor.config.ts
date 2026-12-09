import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.youmuslim.app',
  appName: 'You Muslim',
  // The exported web build of the You Muslim preview goes in ./dist
  // (copy the contents of your web export — e.g. www/dist — into dist/).
  webDir: 'dist',
  plugins: {
    Geolocation: {},
    LocalNotifications: {
      // Android: name of the raw resource (android/app/src/main/res/raw/adhan.mp3)
      // iOS: file bundled in the app (adhan.caf, <= 30 s — see README)
      smallIcon: 'ic_stat_icon_config_sample',
      iconColor: '#0B6B4F',
    },
  },
};

export default config;
