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

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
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

// Maps: a plain view for the map (its camera methods reachable as mockMapMethods) and a pressable
// marker named by its accessibility label.
jest.mock('react-native-maps', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { Pressable, View } = jest.requireActual<typeof import('react-native')>('react-native');
  const mockMapMethods = {
    animateToRegion: jest.fn(),
    animateCamera: jest.fn(),
    getCamera: jest.fn(async () => ({ zoom: 12, center: { latitude: 0, longitude: 0 }, heading: 0, pitch: 0 })),
  };
  const MapView = React.forwardRef(function MockMapView(props: { children?: React.ReactNode }, ref) {
    React.useImperativeHandle(ref, () => mockMapMethods);
    return React.createElement(View, { testID: 'map' }, props.children);
  });
  const Marker = (props: { accessibilityLabel?: string; onPress?: () => void }) =>
    React.createElement(Pressable, { accessibilityRole: 'button', accessibilityLabel: props.accessibilityLabel, onPress: props.onPress });
  return { __esModule: true, default: MapView, Marker, PROVIDER_GOOGLE: 'google', mockMapMethods };
});

// PDF viewer: reports three pages once mounted, and each page it is asked to show.
jest.mock('react-native-pdf', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  function MockPdf(props: { source: { uri: string }; page?: number; onLoadComplete?: (n: number, path: string) => void; onPageChanged?: (p: number, n: number) => void }) {
    const { source, page, onLoadComplete, onPageChanged } = props;
    React.useEffect(() => onLoadComplete?.(3, source.uri), [onLoadComplete, source.uri]);
    React.useEffect(() => {
      if (page) onPageChanged?.(page, 3);
    }, [page, onPageChanged]);
    return React.createElement(View, { testID: 'pdf' });
  }
  return { __esModule: true, default: MockPdf };
});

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
