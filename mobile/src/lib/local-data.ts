import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, Paths } from 'expo-file-system';

import { DRAFT_KEY_PREFIX } from '@/features/reviews/drafts';
import { clearQueue } from '@/features/reviews/offline-queue';
import { PERSISTED_PHOTO_PREFIX } from '@/features/reviews/photos';
import { clearSavedPlaces } from '@/features/saved/store';

/**
 * Removes what an account leaves on the device besides its tokens and the
 * query cache: saved places, unfinished review drafts, reviews and votes
 * queued while offline, and the photos both hold. Run when someone signs out or erases
 * their account — after that the phone may be someone else's. (A forced
 * sign-out, when a session merely expires, keeps all of it: the same person
 * is about to sign back in. Drafts and queued work are keyed to their
 * account; saved places are not — they belong to the device.)
 *
 * Best-effort throughout: a failure here mustn't keep anyone signed in.
 */
export async function wipeLocalAccountData(): Promise<void> {
  await clearQueue().catch(() => undefined);
  await clearSavedPlaces().catch(() => undefined);
  try {
    const keys = await AsyncStorage.getAllKeys();
    await AsyncStorage.multiRemove(keys.filter((key) => key.startsWith(DRAFT_KEY_PREFIX)));
  } catch {
    // Storage unreadable: nothing more we can do.
  }
  try {
    for (const item of new Directory(Paths.document).list()) {
      if (item.name.startsWith(PERSISTED_PHOTO_PREFIX)) item.delete();
    }
  } catch {
    // Directory missing or unreadable: no photos to remove.
  }
}
