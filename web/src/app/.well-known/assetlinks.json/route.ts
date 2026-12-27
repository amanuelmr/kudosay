import { connection } from 'next/server';
import { config } from '../../../lib/config.ts';

export async function GET() {
  await connection();
  const { androidPackage, androidCertSha256s } = config();
  if (!androidPackage || androidCertSha256s.length === 0) {
    return new Response('404 page not found\n', { status: 404 });
  }
  return Response.json(
    [{
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: androidPackage, sha256_cert_fingerprints: androidCertSha256s },
    }],
    { headers: { 'Cache-Control': 'public, max-age=3600' } },
  );
}
