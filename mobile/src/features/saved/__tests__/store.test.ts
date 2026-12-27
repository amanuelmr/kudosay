/* eslint-disable @typescript-eslint/no-require-imports -- each test loads a fresh module */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

type Store = typeof import('../store');

let store: Store;
let AsyncStorage: typeof import('@react-native-async-storage/async-storage').default;

beforeEach(async () => {
  jest.resetModules();
  const storage = require('@react-native-async-storage/async-storage');
  AsyncStorage = storage.default ?? storage;
  await AsyncStorage.clear();
  store = require('../store');
});

const stored = async () => JSON.parse((await AsyncStorage.getItem(store.SAVED_PLACES_KEY)) ?? '[]');
const ids = () => store.getSavedPlacesSnapshot()?.map((p) => p.id);

it('saves newest first, persists, and notifies', async () => {
  const listener = jest.fn();
  store.subscribeSavedPlaces(listener);

  await store.toggleSavedPlace({ id: 'a', name: 'A', area: 'Piassa' });
  await store.toggleSavedPlace({ id: 'b', name: 'B' });

  expect(ids()).toEqual(['b', 'a']);
  expect((await stored())[1]).toMatchObject({ id: 'a', area: 'Piassa', savedAt: expect.any(String) });
  expect(listener).toHaveBeenCalled();
});

it('toggles off and removes', async () => {
  await store.toggleSavedPlace({ id: 'a', name: 'A' });
  await store.toggleSavedPlace({ id: 'b', name: 'B' });
  await store.toggleSavedPlace({ id: 'a', name: 'A' });
  expect(ids()).toEqual(['b']);

  await store.removeSavedPlace('b');
  expect(ids()).toEqual([]);
  expect(await stored()).toEqual([]);
});

it('keeps what was stored when several changes arrive before the first read', async () => {
  await AsyncStorage.setItem(store.SAVED_PLACES_KEY, JSON.stringify([{ id: 'old', name: 'Old' }]));
  await Promise.all([store.toggleSavedPlace({ id: 'a', name: 'A' }), store.toggleSavedPlace({ id: 'b', name: 'B' })]);
  expect(ids()).toEqual(['b', 'a', 'old']);
  expect(await stored()).toHaveLength(3);
});

it('reads corrupt data as an empty list', async () => {
  await AsyncStorage.setItem(store.SAVED_PLACES_KEY, '{nope');
  await store.hydrateSavedPlaces();
  expect(ids()).toEqual([]);
});

it('drops entries that are not places', async () => {
  const good = { id: 'a', name: 'A' };
  await AsyncStorage.setItem(
    store.SAVED_PLACES_KEY,
    JSON.stringify([null, 'x', 3, {}, { id: 1, name: 'n' }, { id: 'b' }, good])
  );
  await store.hydrateSavedPlaces();
  expect(store.getSavedPlacesSnapshot()).toEqual([good]);
});

it('retries a failed read rather than overwriting the list', async () => {
  await AsyncStorage.setItem(store.SAVED_PLACES_KEY, JSON.stringify([{ id: 'old', name: 'Old' }]));
  jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('unreadable'));
  await expect(store.toggleSavedPlace({ id: 'a', name: 'A' })).rejects.toThrow('unreadable');
  expect(await stored()).toHaveLength(1);

  await store.toggleSavedPlace({ id: 'a', name: 'A' });
  expect(ids()).toEqual(['a', 'old']);
});

it('clears', async () => {
  await store.toggleSavedPlace({ id: 'a', name: 'A' });
  await store.clearSavedPlaces();
  expect(ids()).toEqual([]);
  expect(await AsyncStorage.getItem(store.SAVED_PLACES_KEY)).toBeNull();
});
