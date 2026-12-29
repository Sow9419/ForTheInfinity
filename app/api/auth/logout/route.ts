import { NextResponse } from 'next/server';
import { sessionCookie } from '@/lib/server/auth';

export async function POST() {
  const res = NextResponse.json({ error: null });
  res.headers.set('Set-Cookie', sessionCookie('', 0));
  return res;
}
