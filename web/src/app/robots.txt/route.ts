import { connection } from 'next/server';
import { config } from '../../lib/config.ts';
import { robotsTxt } from '../../lib/robots.ts';

export async function GET() {
  await connection();
  return new Response(robotsTxt(config().baseUrl), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=86400' },
  });
}
