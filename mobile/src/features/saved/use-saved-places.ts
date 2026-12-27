import { useEffect, useState, useSyncExternalStore } from 'react';

import {
  getSavedPlacesSnapshot,
  hydrateSavedPlaces,
  removeSavedPlace,
  subscribeSavedPlaces,
  toggleSavedPlace,
  type SavedPlace,
} from './store';

const EMPTY: SavedPlace[] = [];

// A failed write leaves the change on screen for this run; there is nothing
// more useful to do with the error.
const ignore = () => undefined;

export function useSavedPlaces() {
  const places = useSyncExternalStore(subscribeSavedPlaces, getSavedPlacesSnapshot);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    hydrateSavedPlaces().catch(() => setFailed(true));
  }, []);
  return {
    places: places ?? EMPTY,
    loaded: places !== undefined || failed,
    isSaved: (id: string | undefined) => !!places?.some((p) => p.id === id),
    toggle: (place: Omit<SavedPlace, 'savedAt'>) => void toggleSavedPlace(place).catch(ignore),
    remove: (id: string) => void removeSavedPlace(id).catch(ignore),
  };
}
