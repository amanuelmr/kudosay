import { ApiError } from '@/api/client';

export const QUEUES = ['reports', 'places', 'reviews', 'claims'] as const;
export type Queue = (typeof QUEUES)[number];

/** The server caps a page at this many, so a queue this full may hold more. */
export const QUEUE_LIMIT = 50;

export function isQueue(value: unknown): value is Queue {
  return QUEUES.includes(value as Queue);
}

/** Admins hold the moderator role implicitly, as on the server. */
export function canModerate(roles: string[] | undefined): boolean {
  return !!roles && (roles.includes('moderator') || roles.includes('admin'));
}

/** Suspending accounts is for admins only. */
export function canSuspend(roles: string[] | undefined): boolean {
  return !!roles?.includes('admin');
}

export function countLabel(count: number): string {
  return count >= QUEUE_LIMIT ? `${QUEUE_LIMIT}+` : String(count);
}

export function isForbidden(err: unknown): boolean {
  return err instanceof ApiError && err.status === 403;
}

/**
 * The message for a failed action. A 403 while the account still has the role
 * means the item is one's own, which another moderator has to decide.
 */
export function actionErrorKey(err: unknown, stillModerator: boolean, type?: string) {
  if (isForbidden(err)) {
    // Suspending is refused for reasons that have nothing to do with whose item it is.
    if (type === 'suspend') return 'moderation.noPermission';
    return stillModerator ? 'moderation.ownItem' : 'moderation.accessLost';
  }
  if (err instanceof ApiError && err.status === 409) return 'moderation.alreadyDecided';
  return 'errors.generic';
}
