import { connection } from 'next/server';

// Says the web server is up; it deliberately doesn't call the API.
export async function GET() {
  await connection();
  return Response.json({ data: { status: 'ok' } }, { headers: { 'Cache-Control': 'no-store' } });
}
