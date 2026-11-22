import {
  secureStore,
  appLock,
  crypto,
  notifications,
  location,
  audio,
  imagePicker,
  imageCompressor,
  localDb,
} from '../index';

describe('Platform Wrappers Skeleton', () => {
  it('crypto hashes pin and generates salt', async () => {
    const salt = await crypto.generateSalt(16);
    expect(salt).toBeTruthy();
    const hash1 = await crypto.hashPin('1234', salt);
    const hash2 = await crypto.hashPin('1234', salt);
    const hashOther = await crypto.hashPin('5678', salt);
    expect(hash1).toBe(hash2);
    expect(hash1).not.toBe(hashOther);
    expect(crypto.generateUUID()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
  });
  it('secureStore sets, gets, and deletes items', async () => {
    await secureStore.setItem('test_key', 'test_val');
    expect(await secureStore.getItem('test_key')).toBe('test_val');
    await secureStore.deleteItem('test_key');
    expect(await secureStore.getItem('test_key')).toBeNull();
  });

  it('appLock checks enrollment and authentication', async () => {
    expect(await appLock.isEnrolledAsync()).toBe(true);
    const authResult = await appLock.authenticateAsync();
    expect(authResult.success).toBe(true);
  });

  it('notifications requests permissions and schedules notifications', async () => {
    expect(await notifications.requestPermissionsAsync()).toBe(true);
    const id = await notifications.scheduleDailyNotificationAsync(20, 0, 'Title', 'Body');
    expect(id).toBeDefined();
    await expect(notifications.cancelAllScheduledNotificationsAsync()).resolves.toBeUndefined();
  });

  it('location requests permissions and returns coordinates', async () => {
    expect(await location.requestPermissionsAsync()).toBe(true);
    const coords = await location.getCurrentLocationAsync();
    expect(coords).toHaveProperty('lat');
    expect(coords).toHaveProperty('lng');
    const name = await location.reverseGeocodeAsync(15.2993, 74.124);
    expect(name).toBeDefined();
  });

  it('audio handles recording and playback lifecycle', async () => {
    expect(await audio.requestPermissionsAsync()).toBe(true);
    await audio.startRecordingAsync();
    const recResult = await audio.stopRecordingAsync();
    expect(recResult.uri).toContain('recording.m4a');
    expect(recResult.durationSec).toBeGreaterThan(0);
    await expect(audio.playAsync(recResult.uri)).resolves.toBeUndefined();
    await expect(audio.pauseAsync()).resolves.toBeUndefined();
    await expect(audio.stopAsync()).resolves.toBeUndefined();
  });

  it('imagePicker requests permissions and launches picker/camera', async () => {
    expect(await imagePicker.requestMediaLibraryPermissionsAsync()).toBe(true);
    expect(await imagePicker.requestCameraPermissionsAsync()).toBe(true);
    const libraryResult = await imagePicker.launchImageLibraryAsync();
    expect(libraryResult?.uri).toBeDefined();
    const cameraResult = await imagePicker.launchCameraAsync();
    expect(cameraResult?.uri).toBeDefined();
  });

  it('imageCompressor compresses images and returns sizeBytes', async () => {
    const compResult = await imageCompressor.compressAsync('file:///test.jpg');
    expect(compResult.uri).toBeDefined();
    expect(compResult.sizeBytes).toBeGreaterThan(0);
  });

  it('localDb executes queries and returns results', async () => {
    await localDb.init();
    await localDb.execAsync('CREATE TABLE test (id INT);');
    const runResult = await localDb.runAsync('INSERT INTO test VALUES (1);');
    expect(runResult.changes).toBe(1);
    const all = await localDb.getAllAsync('SELECT * FROM test;');
    expect(Array.isArray(all)).toBe(true);
  });
});
