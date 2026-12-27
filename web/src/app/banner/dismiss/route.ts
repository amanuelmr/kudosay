import { safeNext } from '../../../lib/safe-next.ts';

// The install banner is gone, but cached pages may still link here.
export function GET(request: Request) {
  const next = safeNext(new URL(request.url).searchParams.get('next') ?? '');
  // Header values are bytes: anything beyond ASCII is percent-encoded.
  const location = next.replace(/[^\u0020-\u007e]+/g, encodeURIComponent);
  return new Response(null, { status: 303, headers: { Location: location } });
}
