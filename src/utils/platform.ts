export type ClientPlatform = 'windows' | 'mac' | 'android' | 'ios' | 'linux';

export function detectClientPlatform(userAgent: string): ClientPlatform {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  if (/android/.test(ua)) return 'android';
  if (/win/.test(ua)) return 'windows';
  if (/mac/.test(ua)) return 'mac';
  return 'linux';
}

export function isRunningStandalone(
  matchMediaStandalone: boolean,
  navigatorStandalone?: boolean
): boolean {
  return Boolean(matchMediaStandalone || navigatorStandalone === true);
}

export interface NativeBuildTarget {
  id: 'exe' | 'apk' | 'ios';
  platformLabel: string;
  packageFormat: string;
  runtimeLabel: string;
  configPath: string;
  commands: string[];
  outputHint: string;
}

export const NATIVE_BUILD_TARGETS: NativeBuildTarget[] = [
  {
    id: 'exe',
    platformLabel: 'Laptop / PC Windows',
    packageFormat: '.EXE Windows',
    runtimeLabel: 'Electron Desktop Wrapper',
    configPath: 'electron/main.cjs & electron-builder.json',
    commands: [
      'npm install && npm run build',
      'npm install --no-save electron electron-builder',
      'npx electron-builder --config electron-builder.json --win',
    ],
    outputHint: 'release/GURU-ADMIN-PRO-Setup.exe & Portable.exe',
  },
  {
    id: 'apk',
    platformLabel: 'HP / Tablet Android',
    packageFormat: '.APK Android',
    runtimeLabel: 'Capacitor Android WebView',
    configPath: 'capacitor.config.json',
    commands: [
      'npm install && npm run build',
      'npm install --no-save @capacitor/core @capacitor/cli @capacitor/android',
      'npx cap add android && npx cap sync android',
      'cd android && ./gradlew assembleDebug',
    ],
    outputHint: 'android/app/build/outputs/apk/debug/app-debug.apk',
  },
  {
    id: 'ios',
    platformLabel: 'iPhone / iPad (iOS)',
    packageFormat: '.IPA / iOS',
    runtimeLabel: 'Capacitor iOS WKWebView',
    configPath: 'capacitor.config.json',
    commands: [
      'npm install && npm run build',
      'npm install --no-save @capacitor/core @capacitor/cli @capacitor/ios',
      'npx cap add ios && npx cap sync ios',
      'npx cap open ios',
    ],
    outputHint: 'Arsip & ekspor .IPA melalui Xcode (macOS)',
  },
];
