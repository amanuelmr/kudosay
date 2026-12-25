import { privacyNoticeUrl, termsUrl } from '../notice';

jest.mock('@/features/share/share', () => ({ WEB_BASE_URL: 'https://kudosay.example' }));

it('links to the notice in the reader’s language', () => {
  expect(privacyNoticeUrl('am')).toBe('https://kudosay.example/privacy?lang=am');
  expect(privacyNoticeUrl('en')).toMatch(/\/privacy\?lang=en$/);
  expect(privacyNoticeUrl('om')).toMatch(/\/privacy\?lang=en$/); // no Oromo notice yet
});

it('links to the terms in the reader’s language', () => {
  expect(termsUrl('am')).toBe('https://kudosay.example/terms?lang=am');
  expect(termsUrl('en')).toBe('https://kudosay.example/terms?lang=en');
  expect(termsUrl('om')).toMatch(/\/terms\?lang=en$/);
});
