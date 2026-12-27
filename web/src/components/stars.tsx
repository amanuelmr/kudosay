import { clampStars } from '../lib/format.ts';

// Decorative, so callers give the number in words alongside.
export function Stars({ n }: { n: number }) {
  return (
    <span className="stars" aria-hidden="true">
      {'★'.repeat(clampStars(n))}
      <span className="off">{'★'.repeat(5 - clampStars(n))}</span>
    </span>
  );
}
