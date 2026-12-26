import { existsSync } from 'node:fs';

import type { ConfigContext, ExpoConfig } from 'expo/config';

import withReleaseSigning from './plugins/with-release-signing.ts';
import { BRAND } from './src/config/brand.ts';

// The app's Expo config. Values that differ per build (server URL, build number, signing) come from
// environment variables set by CI (.github/workflows) or a local .env; nothing secret lives here.

/**
 * The app's identity, in one place. The id (owner's choice, 2026-12-05) is the Android package and
 * the iOS bundle id, and can never change once on a store. The name people see comes from
 * src/config/brand.ts (rebrand, 2026-12-26); the internal name, slug and scheme stay as they were.
 */
const REAL = {
  /** Internal name (Xcode project and scheme); people never see it. */
  name: 'CarFind',
  /** The name under the icon. */
  displayName: BRAND.name,
  slug: 'carfind',
  scheme: 'carfind',
  id: 'com.bittech.carfind',
};

/** The debug app (.github/workflows/android-dev-apk.yml) installs next to the real one. Never for a store. */
const IDENTITY =
  process.env.APP_VARIANT === 'dev' ? { ...REAL, displayName: `${BRAND.name} Dev`, scheme: 'carfind-dev', id: `${REAL.id}.dev` } : REAL;

/**
 * "Open with" (contract 8.3): referral spreadsheets opened from another app (WhatsApp, Files, mail)
 * come to the sorting screen. Android matches by MIME type, iOS by document type.
 */
export const SPREADSHEET_MIME_TYPES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'application/vnd.ms-excel.sheet.macroEnabled.12',
  'application/vnd.ms-excel.sheet.binary.macroEnabled.12',
  'text/csv',
  'text/comma-separated-values',
];
export const SPREADSHEET_UTIS = [
  'org.openxmlformats.spreadsheetml.sheet',
  'com.microsoft.excel.xls',
  'public.comma-separated-values-text',
];

/** Shown in the store and in settings. Raise it for each store release. */
const VERSION = '1.0.0';

/**
 * The store build number (Android versionCode, iOS buildNumber). CI sets APP_BUILD_NUMBER to the
 * commit count, so each upload is higher than the last; local builds use 1.
 */
function buildNumber(): number {
  const raw = process.env.APP_BUILD_NUMBER;
  if (raw === undefined || raw === '') return 1;
  if (!/^\d+$/.test(raw) || Number(raw) < 1 || Number(raw) > 2100000000) {
    throw new Error(`APP_BUILD_NUMBER must be a whole number from 1 to 2100000000, not "${raw}"`);
  }
  return Number(raw);
}

/**
 * The backend has no HTTPS domain yet (contract 18), so test builds may point at plain http.
 * Only then does the build allow cleartext traffic; an https server keeps both platforms strict.
 */
const serverUrl = process.env.EXPO_PUBLIC_API_URL ?? '';
// Read like src/config/env.ts does: spaces trimmed, scheme in any case.
const allowsCleartext = serverUrl.trim().toLowerCase().startsWith('http://');

/**
 * Push notifications (contract 14) need the Firebase app config of the backend's Firebase project. CI
 * writes it from GitHub secrets into /firebase (git-ignored); without it push is off in that build and
 * React Native Firebase is left unconfigured (its plugin refuses to run without the file).
 */
const FIREBASE_ANDROID = './firebase/google-services.json';
const FIREBASE_IOS = './firebase/GoogleService-Info.plist';
const firebaseAndroid = existsSync(FIREBASE_ANDROID);
const firebaseIos = existsSync(FIREBASE_IOS);

export default ({ config }: ConfigContext): ExpoConfig =>
  withReleaseSigning({
    ...config,
    name: IDENTITY.displayName,
    slug: IDENTITY.slug,
    scheme: IDENTITY.scheme,
    version: VERSION,
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'automatic',
    ios: {
      bundleIdentifier: IDENTITY.id,
      // Push on iOS: the APNs entitlement (FCM delivers through APNs).
      ...(firebaseIos ? { googleServicesFile: FIREBASE_IOS, entitlements: { 'aps-environment': 'production' } } : {}),
      buildNumber: String(buildNumber()),
      supportsTablet: true,
      infoPlist: {
        CFBundleDevelopmentRegion: 'ar',
        ITSAppUsesNonExemptEncryption: false,
        CFBundleDocumentTypes: [{ CFBundleTypeName: 'Spreadsheet', CFBundleTypeRole: 'Viewer', LSHandlerRank: 'Alternate', LSItemContentTypes: SPREADSHEET_UTIS }],
        // Opened files are copied into the app (its Inbox), not edited in place.
        LSSupportsOpeningDocumentsInPlace: false,
        ...(allowsCleartext ? { NSAppTransportSecurity: { NSAllowsArbitraryLoads: true } } : {}),
        ...(firebaseIos ? { UIBackgroundModes: ['remote-notification'] } : {}),
      },
    },
    android: {
      package: IDENTITY.id,
      ...(firebaseAndroid ? { googleServicesFile: FIREBASE_ANDROID } : {}),
      versionCode: buildNumber(),
      intentFilters: [
        {
          action: 'VIEW',
          category: ['DEFAULT'],
          data: SPREADSHEET_MIME_TYPES.flatMap((mimeType) => [
            { scheme: 'content', mimeType },
            { scheme: 'file', mimeType },
          ]),
        },
      ],
      adaptiveIcon: {
        backgroundColor: '#141311',
        foregroundImage: './assets/android-icon-foreground.png',
        backgroundImage: './assets/android-icon-background.png',
        monochromeImage: './assets/android-icon-monochrome.png',
      },
    },
    plugins: [
      'expo-router',
      'expo-font',
      'expo-secure-store',
      ['expo-localization', { supportsRTL: true, forcesRTL: true }],
      [
        'expo-splash-screen',
        {
          image: './assets/splash-icon.png',
          imageWidth: 160,
          backgroundColor: '#F6F5F2',
          dark: { image: './assets/splash-icon.png', backgroundColor: '#0F0F0E' },
        },
      ],
      [
        'expo-build-properties',
        // React Native Firebase on iOS needs static frameworks. The keep rules: WorkManager (it came with
        // react-native-maps; kept in case another library still brings it) opens its Room database at
        // app start, and R8 stripped the generated database class, so release builds crashed on launch.
        {
          android: {
            usesCleartextTraffic: allowsCleartext,
            extraProguardRules: [
              '-keep class * extends androidx.room.RoomDatabase { <init>(); }',
              '-keep class androidx.work.impl.WorkDatabase_Impl { *; }',
              // The map's C++ side finds its Java classes by name.
              '-keep class org.maplibre.** { *; }',
            ].join('\n'),
          },
          ...(firebaseIos ? { ios: { useFrameworks: 'static' } } : {}),
        },
      ],
      [
        'expo-location',
        { locationWhenInUsePermission: 'يحتاج كارفايند موقعك لتسجيل مكان كل لوحة تفحصها أو تسجلها.' },
      ],
      [
        'expo-audio',
        {
          microphonePermission: 'يحتاج كارفايند الميكروفون لتسمع اللوحات التي تنطقها في التشييك والتسجيل.',
          // A field recording keeps going with the screen locked.
          enableBackgroundRecording: true,
        },
      ],
      'expo-sharing',
      // Maps (contract 9): MapLibre with OpenStreetMap tiles, no key.
      '@maplibre/maplibre-react-native',
      ...(firebaseAndroid || firebaseIos ? ['@react-native-firebase/app', '@react-native-firebase/messaging'] : []),
    ],
    experiments: { typedRoutes: false },
    // Expo Go reads these two to switch the layout to right-to-left (builds use the plugin above).
    extra: { supportsRTL: true, forcesRTL: true },
  });
