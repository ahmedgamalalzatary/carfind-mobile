import { settleQueries } from './utils/settle';

// Runs before every test file.

// AsyncStorage has no native module under Jest, so use its official mock.
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Safe-area insets need native code; use the library's own mock (zero insets).
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);

// No test reaches a real server: a test that forgets to fake fetch fails loudly.
beforeEach(() => {
  global.fetch = (async (url: string) => {
    throw new Error(`Unexpected request to ${url}: fake it with tests/utils/api.ts`);
  }) as unknown as typeof fetch;
});

// Secure storage (tokens, the iOS device id): an in-memory keychain, emptied before each test.
const mockSecureItems = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK: 'AFTER_FIRST_UNLOCK',
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY',
  getItemAsync: jest.fn(async (key: string) => mockSecureItems.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureItems.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockSecureItems.delete(key);
  }),
}));
beforeEach(() => mockSecureItems.clear());

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true), getStringAsync: jest.fn(async () => '') }));
jest.mock('expo-application', () => ({
  getAndroidId: jest.fn(() => 'a1b2c3d4e5f60718'),
  getIosIdForVendorAsync: jest.fn(async () => null),
  nativeApplicationVersion: '1.0.0',
  nativeBuildVersion: '1',
}));
jest.mock('expo-device', () => ({ deviceName: 'هاتف أحمد', modelName: 'Pixel 9', manufacturer: 'Google' }));

// Sound: one fake player, reachable in tests as jest.requireMock('expo-audio').mockPlayer.
jest.mock('expo-audio', () => {
  const mockPlayer = { play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(async () => undefined), volume: 0 };
  return {
    mockPlayer,
    createAudioPlayer: jest.fn(() => mockPlayer),
    setAudioModeAsync: jest.fn(async () => undefined),
    requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted', canAskAgain: true })),
    useAudioStream: jest.fn(() => ({ stream: { start: jest.fn(async () => undefined), stop: jest.fn() }, isStreaming: false })),
    useAudioRecorder: jest.fn(() => ({ prepareToRecordAsync: jest.fn(), record: jest.fn(), pause: jest.fn(), stop: jest.fn(), currentTime: 0, uri: null })),
    useAudioPlayer: jest.fn(() => mockPlayer),
    useAudioPlayerStatus: jest.fn(() => ({ playing: false, currentTime: 0, duration: 0 })),
    AudioQuality: { MIN: 0, LOW: 32, MEDIUM: 64, HIGH: 96, MAX: 127 },
    IOSOutputFormat: { MPEG4AAC: 'aac ' },
  };
});

// Maps (MapLibre): a plain view for the map, a camera whose moves are recorded (mockCameraMethods),
// and a pressable marker named by its accessibility label.
jest.mock('@maplibre/maplibre-react-native', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { Pressable, View } = jest.requireActual<typeof import('react-native')>('react-native');
  const mockCameraMethods = { fitBounds: jest.fn(), flyTo: jest.fn(), zoomTo: jest.fn() };
  const mockMapMethods = { getZoom: jest.fn(async () => 12) };
  function Map(props: { children?: React.ReactNode; ref?: React.Ref<unknown> }) {
    React.useImperativeHandle(props.ref, () => mockMapMethods);
    return React.createElement(View, { testID: 'map' }, props.children);
  }
  function Camera(props: { ref?: React.Ref<unknown> }) {
    React.useImperativeHandle(props.ref, () => mockCameraMethods);
    return null;
  }
  const Marker = (props: { accessibilityLabel?: string; onPress?: () => void; children: React.ReactNode }) =>
    React.createElement(Pressable, { accessibilityRole: 'button', accessibilityLabel: props.accessibilityLabel, onPress: props.onPress }, props.children);
  return {
    Map,
    Camera,
    Marker,
    NativeUserLocation: () => null,
    TransformRequestManager: { addHeader: jest.fn() },
    mockCameraMethods,
    mockMapMethods,
  };
});

// Small taps: recorded, never felt.
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(async () => undefined),
  impactAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
}));

// Firebase: no app configured (like a build without the config files), so push is unavailable.
jest.mock('@react-native-firebase/app', () => ({ getApps: jest.fn(() => []) }));
jest.mock('@react-native-firebase/messaging', () => ({
  AuthorizationStatus: { NOT_DETERMINED: -1, DENIED: 0, AUTHORIZED: 1, PROVISIONAL: 2, EPHEMERAL: 3 },
  getMessaging: jest.fn(() => ({})),
  getToken: jest.fn(async () => 'fcm-token'),
  onMessage: jest.fn(() => () => undefined),
  onTokenRefresh: jest.fn(() => () => undefined),
  requestPermission: jest.fn(async () => 1),
}));

jest.mock('expo-keep-awake', () => ({ activateKeepAwakeAsync: jest.fn(async () => undefined), deactivateKeepAwake: jest.fn() }));

jest.mock('@react-native-community/netinfo', () => jest.requireActual('@react-native-community/netinfo/jest/netinfo-mock.js'));

// Native uploads and downloads: a fake the tests program through tests/utils/api.ts (transfers()).
jest.mock('@/api/transfers', () => ({
  nativeTransfers: {
    upload: jest.fn(async ({ url }: { url: string }) => {
      throw new Error(`Unexpected upload to ${url}: fake it with transfers()`);
    }),
    download: jest.fn(async ({ url }: { url: string }) => {
      throw new Error(`Unexpected download from ${url}: fake it with transfers()`);
    }),
    writeFile: jest.fn(async () => undefined),
  },
}));

// Every screen test ends only after its requests and the renders they cause have landed, so no
// React update escapes the test (an "update not wrapped in act" warning).
afterEach(settleQueries);
