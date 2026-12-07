// Turns a place's free-text contact fields into links the phone can open.

// E.164 caps a full international number at 15 digits; anything under 7 is
// too short to be a whole number.
const MIN_PHONE_DIGITS = 7;
const MAX_PHONE_DIGITS = 15;

// Owners type several numbers or an extension into one field:
// "0911 223344 / 0115 556677", "0115 556677 ext. 12".
const NUMBER_SEPARATOR = /[/,;]|\bext\b\.?|\bx(?=\s*\d)/i;

/**
 * The first number in a phone field, as digits with an optional leading +,
 * or undefined when it isn't a plausible length to dial.
 */
export function dialablePhone(raw: string | undefined): string | undefined {
  const first = raw
    ?.split(NUMBER_SEPARATOR)
    .map((part) => part.trim())
    .find(Boolean);
  if (!first) return undefined;
  const digits = first.replace(/\D/g, '');
  if (digits.length < MIN_PHONE_DIGITS || digits.length > MAX_PHONE_DIGITS) return undefined;
  return first.startsWith('+') ? `+${digits}` : digits;
}

/** A website field as a URL, adding https:// when the owner left the scheme off. */
export function websiteUrl(raw: string | undefined): string | undefined {
  const website = raw?.trim();
  if (!website) return undefined;
  return /^https?:\/\//i.test(website) ? website : `https://${website}`;
}

/** Opens the platform's maps app at the place, labelled with its name. */
export function directionsUrl(latitude: number, longitude: number, name: string, platform: 'ios' | 'android'): string {
  // encodeURIComponent leaves ( and ) alone, but Android's geo: URI uses them
  // to wrap the label, so a name like "Mesob (Bole)" would end it early.
  const label = encodeURIComponent(name).replace(/\(/g, '%28').replace(/\)/g, '%29');
  return platform === 'ios'
    ? `maps:?q=${label}&ll=${latitude},${longitude}`
    : `geo:${latitude},${longitude}?q=${latitude},${longitude}(${label})`;
}
