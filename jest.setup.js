global.WebSocket = require('ws');

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

// Mock @expo/vector-icons
jest.mock('@expo/vector-icons', () => {
  const React = require('react');
  const { Text } = require('react-native');
  const MockIcon = (props) => React.createElement(Text, props, props.name || 'icon');
  return {
    Ionicons: MockIcon,
    MaterialIcons: MockIcon,
    FontAwesome: MockIcon,
    Feather: MockIcon,
  };
});

// Mock expo-location
jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
  getForegroundPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
  getCurrentPositionAsync: jest.fn(async () => ({
    coords: {
      latitude: 15.2993,
      longitude: 74.124,
      altitude: 0,
      accuracy: 5,
      altitudeAccuracy: 5,
      heading: 0,
      speed: 0,
    },
    timestamp: Date.now(),
  })),
  reverseGeocodeAsync: jest.fn(async ({ latitude, longitude }) => [
    {
      name: 'Baga Beach',
      street: 'Baga Road',
      district: 'North Goa',
      city: 'Calangute',
      subregion: 'Goa',
      region: 'Goa',
      postalCode: '403516',
      country: 'India',
      isoCountryCode: 'IN',
    },
  ]),
  geocodeAsync: jest.fn(async (address) => [
    {
      latitude: 15.2993,
      longitude: 74.124,
      altitude: 0,
      accuracy: 5,
    },
  ]),
  Accuracy: {
    Lowest: 1,
    Low: 2,
    Balanced: 3,
    High: 4,
    Highest: 5,
    BestForNavigation: 6,
  },
  PermissionStatus: {
    GRANTED: 'granted',
    DENIED: 'denied',
    UNDETERMINED: 'undetermined',
  },
}));

// Mock expo-notifications
let mockScheduledNotifications = [];
jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: {
    DAILY: 'daily',
  },
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  scheduleNotificationAsync: jest.fn(async (req) => {
    const id = `mock-notification-${Date.now()}-${Math.random()}`;
    mockScheduledNotifications.push({
      identifier: id,
      content: req?.content,
      trigger: req?.trigger,
    });
    return id;
  }),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => {
    mockScheduledNotifications = [];
  }),
  getAllScheduledNotificationsAsync: jest.fn(async () => [...mockScheduledNotifications]),
}));

// In-memory mock for expo-secure-store (variable prefixed with mock for Jest)
const mockSecureStore = new Map();
jest.mock('expo-secure-store', () => ({
  isAvailableAsync: jest.fn(async () => true),
  getItemAsync: jest.fn(async (key) => mockSecureStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key, value) => {
    mockSecureStore.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key) => {
    mockSecureStore.delete(key);
  }),
}));

// Mock expo-local-authentication
jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn(async () => true),
  isEnrolledAsync: jest.fn(async () => true),
  supportedAuthenticationTypesAsync: jest.fn(async () => [1, 2]),
  authenticateAsync: jest.fn(async () => ({ success: true })),
}));

// Mock expo-crypto
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: {
    SHA256: 'SHA-256',
  },
  digestStringAsync: jest.fn(async (_alg, data) => {
    let hash = 0;
    for (let i = 0; i < data.length; i++) {
      hash = (hash << 5) - hash + data.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash).toString(16).padStart(64, '0');
  }),
  getRandomBytesAsync: jest.fn(async (byteCount) => new Uint8Array(byteCount).fill(7)),
}));

// Mock expo-image-picker
jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestCameraPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  launchImageLibraryAsync: jest.fn(async () => ({
    canceled: false,
    assets: [
      {
        uri: 'file:///mock/library_photo.jpg',
        assetId: 'mock-gallery-asset-1',
        type: 'image',
        width: 1920,
        height: 1080,
        fileSize: 200 * 1024,
        mimeType: 'image/jpeg',
        fileName: 'library_photo.jpg',
      },
    ],
  })),
  launchCameraAsync: jest.fn(async () => ({
    canceled: false,
    assets: [
      {
        uri: 'file:///mock/camera_photo.jpg',
        type: 'image',
        width: 1920,
        height: 1080,
        fileSize: 250 * 1024,
        mimeType: 'image/jpeg',
        fileName: 'camera_photo.jpg',
      },
    ],
  })),
}));

// Mock expo-image-manipulator
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: {
    JPEG: 'jpeg',
    PNG: 'png',
  },
  manipulateAsync: jest.fn(async (uri) => ({
    uri: `${uri}_compressed.jpg`,
    width: 1920,
    height: 1080,
  })),
}));

// Mock expo-audio
class MockAudioPlayer {
  constructor(source) {
    this.source = source;
    this.playing = false;
    this.currentTime = 0;
    this.duration = 15;
    this.listeners = new Map();
  }
  play() {
    this.playing = true;
    this.emitStatus();
  }
  pause() {
    this.playing = false;
    this.emitStatus();
  }
  seekTo(seconds) {
    this.currentTime = seconds;
    this.emitStatus();
  }
  remove() {
    this.playing = false;
  }
  addListener(event, cb) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(cb);
    return {
      remove: () => {
        this.listeners.get(event)?.delete(cb);
      },
    };
  }
  emitStatus() {
    const listeners = this.listeners.get('playbackStatusUpdate');
    if (listeners) {
      listeners.forEach((cb) =>
        cb({
          playing: this.playing,
          currentTime: this.currentTime,
          duration: this.duration,
          isLoaded: true,
          isBuffering: false,
        }),
      );
    }
  }
}

class MockAudioRecorder {
  constructor(options) {
    this.options = options;
    this.isRecording = false;
    this.currentTime = 0;
    this.uri = 'file:///mock/recording.m4a';
    this.listeners = new Map();
  }
  async prepareToRecordAsync() {}
  record() {
    this.isRecording = true;
  }
  pause() {
    this.isRecording = false;
  }
  async stop() {
    this.isRecording = false;
  }
  getStatus() {
    return {
      isRecording: this.isRecording,
      durationMillis: this.currentTime * 1000,
    };
  }
}

jest.mock('expo-audio', () => ({
  requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
  getRecordingPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
  setAudioModeAsync: jest.fn(async () => {}),
  setIsAudioActiveAsync: jest.fn(async () => {}),
  createAudioPlayer: jest.fn((source) => new MockAudioPlayer(source)),
  AudioRecorder: MockAudioRecorder,
  RecordingPresets: {
    HIGH_QUALITY: { extension: '.m4a' },
    LOW_QUALITY: { extension: '.m4a' },
  },
}));

// Mock expo-file-system
const mockFileSystem = {
  documentDirectory: 'file:///mock-document-directory/',
  cacheDirectory: 'file:///mock-cache-directory/',
  writeAsStringAsync: jest.fn(async () => {}),
  readAsStringAsync: jest.fn(async () => ''),
  deleteAsync: jest.fn(async () => {}),
  makeDirectoryAsync: jest.fn(async () => {}),
  copyAsync: jest.fn(async () => {}),
  moveAsync: jest.fn(async () => {}),
  readDirectoryAsync: jest.fn(async () => []),
  getInfoAsync: jest.fn(async () => ({ exists: true, size: 120 * 1024 })),
  EncodingType: {
    UTF8: 'utf8',
    Base64: 'base64',
  },
};
jest.mock('expo-file-system', () => mockFileSystem);
jest.mock('expo-file-system/legacy', () => mockFileSystem);

// Mock expo-media-library
const mockMediaLibrary = {
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  getAssetInfoAsync: jest.fn(async (id) => ({
    id: typeof id === 'string' ? id : id?.id || 'mock-asset',
    uri: 'file:///storage/emulated/0/DCIM/Camera/IMG_MOCK.jpg',
    localUri: 'file:///storage/emulated/0/DCIM/Camera/IMG_MOCK.jpg',
    mediaType: 'photo',
    width: 1920,
    height: 1080,
    duration: 0,
  })),
  saveToLibraryAsync: jest.fn(async () => {}),
};
jest.mock('expo-media-library', () => mockMediaLibrary);
jest.mock('expo-media-library/legacy', () => mockMediaLibrary);

// Mock expo-video-thumbnails
jest.mock('expo-video-thumbnails', () => ({
  getThumbnailAsync: jest.fn(async (uri) => ({
    uri: `file:///mock-cache-directory/thumb_${Date.now()}.jpg`,
    width: 640,
    height: 360,
  })),
}));

// Mock expo-video
jest.mock('expo-video', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    useVideoPlayer: jest.fn((source, setup) => {
      const player = {
        source,
        loop: false,
        playing: false,
        play: jest.fn(() => {
          player.playing = true;
        }),
        pause: jest.fn(() => {
          player.playing = false;
        }),
        replay: jest.fn(),
        replace: jest.fn(),
      };
      if (typeof setup === 'function') {
        setup(player);
      }
      return player;
    }),
    VideoView: (props) => React.createElement(View, { testID: props.testID || 'expo-video-view', ...props }),
  };
});

// Mock expo-sharing
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => {}),
}));

// Mock expo-web-browser
jest.mock('expo-web-browser', () => ({
  maybeCompleteAuthSession: jest.fn(() => ({ type: 'dismiss' })),
  openAuthSessionAsync: jest.fn(async () => ({ type: 'cancel' })),
  openBrowserAsync: jest.fn(async () => ({ type: 'cancel' })),
  dismissBrowser: jest.fn(),
}));

// Mock expo-linking
jest.mock('expo-linking', () => ({
  createURL: jest.fn((path) => `tap-a-day://${path || ''}`),
  openURL: jest.fn(async () => {}),
  canOpenURL: jest.fn(async () => true),
  getInitialURL: jest.fn(async () => null),
  addEventListener: jest.fn(() => ({ remove: jest.fn() })),
}));

// Mock react-native-purchases (RevenueCat) cleanly for unit & screen tests
jest.mock('react-native-purchases', () => ({
  __esModule: true,
  default: {
    configure: jest.fn(),
    getOfferings: jest.fn(async () => ({ current: null })),
    purchasePackage: jest.fn(async () => ({
      customerInfo: { entitlements: { active: {} } },
    })),
    restorePurchases: jest.fn(async () => ({
      entitlements: { active: {} },
    })),
    getCustomerInfo: jest.fn(async () => ({
      entitlements: { active: {} },
    })),
    addCustomerInfoUpdateListener: jest.fn(),
  },
}));

// Mock @sentry/react-native cleanly for unit & screen tests
jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  captureMessage: jest.fn(),
  captureException: jest.fn(),
}));
