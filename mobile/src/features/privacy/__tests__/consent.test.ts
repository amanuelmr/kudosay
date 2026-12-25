import { needsConsent } from '../consent';

it('asks until the current notice is accepted', () => {
  expect(needsConsent({ current_version: '2026-10-13' })).toBe(true); // older account, never asked
  expect(needsConsent({ accepted_version: '2026-01-01', current_version: '2026-10-13' })).toBe(true);
  expect(needsConsent({ accepted_version: '2026-10-13', current_version: '2026-10-13' })).toBe(false);
});
