/**
 * Keeps the banner-dismiss redirect on this site: only a local absolute path,
 * never "//host" or a full URL. Browsers drop tabs and newlines and read a
 * backslash as "/", so control characters and backslashes are refused.
 */
export function safeNext(next: string): string {
  const fallback = '/trust';
  if (!next.startsWith('/') || next.startsWith('//')) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return fallback;
  if (/%(?![0-9a-fA-F]{2})/.test(next.split(/[?#]/)[0]!)) return fallback;
  return next;
}
