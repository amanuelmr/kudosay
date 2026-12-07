import { dialablePhone, directionsUrl, websiteUrl } from '../place-links';

describe('dialablePhone', () => {
  it('keeps digits and a leading plus', () => {
    expect(dialablePhone('+251 911 234 567')).toBe('+251911234567');
    expect(dialablePhone('0911-22-33-44')).toBe('0911223344');
  });

  it('dials only the first of several numbers', () => {
    expect(dialablePhone('0911 223344 / 0115 556677')).toBe('0911223344');
    expect(dialablePhone('0911 223344, 0115 556677')).toBe('0911223344');
    expect(dialablePhone('0911 223344; 0115 556677')).toBe('0911223344');
    expect(dialablePhone(' / 0911 223344')).toBe('0911223344');
  });

  it('drops an extension rather than merging it into the number', () => {
    expect(dialablePhone('0115 556677 ext. 12')).toBe('0115556677');
    expect(dialablePhone('0115 556677 EXT 12')).toBe('0115556677');
    expect(dialablePhone('0115 556677 x12')).toBe('0115556677');
  });

  it('gives nothing to dial when the length is implausible', () => {
    expect(dialablePhone(undefined)).toBeUndefined();
    expect(dialablePhone('')).toBeUndefined();
    expect(dialablePhone('call us')).toBeUndefined();
    expect(dialablePhone('8123')).toBeUndefined();
    expect(dialablePhone('1234567890123456')).toBeUndefined();
  });
});

describe('websiteUrl', () => {
  it('adds https:// only when the scheme is missing', () => {
    expect(websiteUrl('example.com')).toBe('https://example.com');
    expect(websiteUrl(' http://example.com ')).toBe('http://example.com');
    expect(websiteUrl('  ')).toBeUndefined();
  });
});

describe('directionsUrl', () => {
  it('escapes parentheses in the Android label', () => {
    expect(directionsUrl(9, 38.7, 'Mesob (Bole)', 'android')).toBe('geo:9,38.7?q=9,38.7(Mesob%20%28Bole%29)');
  });

  it('uses Apple Maps on iOS', () => {
    expect(directionsUrl(9, 38.7, 'Mesob', 'ios')).toBe('maps:?q=Mesob&ll=9,38.7');
  });
});
