import { NextResponse } from 'next/server';
import { verifyOtp, signSession, sessionCookie } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const { email, token } = await request.json();
    if (!email || !token || !(await verifyOtp(String(email), String(token)))) {
      return NextResponse.json({ error: { message: 'Code invalide ou expiré' } }, { status: 401 });
    }
    const res = NextResponse.json({ error: null });
    res.headers.set('Set-Cookie', sessionCookie(signSession(String(email).trim().toLowerCase())));
    return res;
  } catch (e: any) {
    console.error('auth/verify', e);
    return NextResponse.json({ error: { message: 'Erreur serveur' } }, { status: 500 });
  }
}
