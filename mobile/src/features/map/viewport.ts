export type Bounds = [west: number, south: number, east: number, north: number];

/** Addis Ababa, where the map opens without a location. */
export const DEFAULT_CENTER: [lng: number, lat: number] = [38.74, 9.03];
export const DEFAULT_ZOOM = 12;

/** The server's cap on each side of a query box (MaxBoundsSpanDegrees). */
const MAX_SPAN = 2;
/** The most places one query returns (the server's MaxBoundsLimit). */
export const MAX_PLACES = 200;

function clampAxis(min: number, max: number, limit: number): [number, number, boolean] {
  const clamped = max - min > MAX_SPAN;
  const mid = (min + max) / 2;
  const lo = clamped ? mid - MAX_SPAN / 2 : min;
  const hi = clamped ? mid + MAX_SPAN / 2 : max;
  // Rounded outwards to thousandths, so a zoomed-in box never collapses to
  // nothing; the tolerance ignores float noise on already-round values.
  const bound = (v: number) => Math.max(-limit * 1000, Math.min(limit * 1000, v));
  const low = bound(Math.floor(lo * 1000 + 1e-6));
  const high = bound(Math.ceil(hi * 1000 - 1e-6));
  const capped = Math.min(Math.max(high, low + 1), low + MAX_SPAN * 1000);
  return [low / 1000, capped / 1000, clamped];
}

/**
 * The query for a visible region: its centre part when it is wider than the
 * server allows, rounded to about 100 m so tiny pans reuse the cache.
 */
export function boundsQuery([west, south, east, north]: Bounds) {
  const [min_lat, max_lat, latClamped] = clampAxis(south, north, 90);
  const [min_lng, max_lng, lngClamped] = clampAxis(west, east, 180);
  return { query: { min_lat, min_lng, max_lat, max_lng }, clamped: latClamped || lngClamped };
}
