import AsyncStorage from '@react-native-async-storage/async-storage';

/** What the Saved list needs to show a place without fetching it. */
export type SavedPlace = {
  id: string;
  slug?: string;
  name: string;
  categoryId?: string;
  area?: string;
  savedAt: string;
};

export const SAVED_PLACES_KEY = 'kudosay.saved-places.v1';

// Newest first. Undefined until read from the device.
let places: SavedPlace[] | undefined;
let hydrating: Promise<void> | undefined;
const listeners = new Set<() => void>();

function set(next: SavedPlace[]): void {
  places = next;
  listeners.forEach((listener) => listener());
}

function isSavedPlace(value: unknown): value is SavedPlace {
  const place = value as Partial<SavedPlace> | null;
  return typeof place?.id === 'string' && typeof place.name === 'string';
}

function parse(raw: string | null): SavedPlace[] {
  try {
    const value: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(value) ? value.filter(isSavedPlace) : [];
  } catch {
    return [];
  }
}

/** Reads the list once; a failed read is retried by the next caller. */
export function hydrateSavedPlaces(): Promise<void> {
  if (places) return Promise.resolve();
  hydrating ??= AsyncStorage.getItem(SAVED_PLACES_KEY)
    .then((raw) => {
      // Not if the list was cleared while this was reading.
      if (!places) set(parse(raw));
    })
    .finally(() => {
      hydrating = undefined;
    });
  return hydrating;
}

async function update(change: (current: SavedPlace[]) => SavedPlace[]): Promise<void> {
  await hydrateSavedPlaces();
  set(change(places ?? []));
  await AsyncStorage.setItem(SAVED_PLACES_KEY, JSON.stringify(places));
}

export function toggleSavedPlace(place: Omit<SavedPlace, 'savedAt'>): Promise<void> {
  return update((current) =>
    current.some((p) => p.id === place.id)
      ? current.filter((p) => p.id !== place.id)
      : [{ ...place, savedAt: new Date().toISOString() }, ...current]
  );
}

export function removeSavedPlace(id: string): Promise<void> {
  return update((current) => current.filter((p) => p.id !== id));
}

export async function clearSavedPlaces(): Promise<void> {
  set([]);
  await AsyncStorage.removeItem(SAVED_PLACES_KEY);
}

export function subscribeSavedPlaces(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSavedPlacesSnapshot(): SavedPlace[] | undefined {
  return places;
}
