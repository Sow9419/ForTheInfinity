import { NextResponse } from 'next/server';
import { readSession } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const s = readSession(request);
  return NextResponse.json({ session: s ? { user: { email: s.email } } : null }, { headers: { 'Cache-Control': 'no-store' } });
}
