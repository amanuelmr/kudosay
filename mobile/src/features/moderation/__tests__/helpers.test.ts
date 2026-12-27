import { ApiError } from '@/api/client';

import { actionErrorKey, canModerate, canSuspend, countLabel, isQueue } from '../helpers';

const apiError = (status: number) => new ApiError(status, {});

it('gates the console to moderators and admins', () => {
  expect(canModerate(['moderator'])).toBe(true);
  expect(canModerate(['customer', 'admin'])).toBe(true);
  expect(canModerate(['customer', 'business_owner'])).toBe(false);
  expect(canModerate(undefined)).toBe(false);
});

it('lets only admins suspend', () => {
  expect(canSuspend(['admin'])).toBe(true);
  expect(canSuspend(['moderator'])).toBe(false);
  expect(canSuspend(undefined)).toBe(false);
});

it('marks a full page as possibly more', () => {
  expect(countLabel(0)).toBe('0');
  expect(countLabel(49)).toBe('49');
  expect(countLabel(50)).toBe('50+');
});

it('knows the queues', () => {
  expect(isQueue('claims')).toBe(true);
  expect(isQueue('users')).toBe(false);
});

it('explains a refused action', () => {
  expect(actionErrorKey(apiError(403), false)).toBe('moderation.accessLost');
  expect(actionErrorKey(apiError(403), true)).toBe('moderation.ownItem');
  expect(actionErrorKey(apiError(403), true, 'suspend')).toBe('moderation.noPermission');
  expect(actionErrorKey(apiError(409), true)).toBe('moderation.alreadyDecided');
  expect(actionErrorKey(new Error('offline'), true)).toBe('errors.generic');
});
