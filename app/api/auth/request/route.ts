import { NextResponse } from 'next/server';
import { requestOtp } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const { email } = await request.json();
    if (!email || typeof email !== 'string') {
      return NextResponse.json({ error: { message: 'Adresse e-mail requise' } }, { status: 400 });
    }
    const r = await requestOtp(email);
    if (!r.ok) {
      return NextResponse.json({ error: { message: `Patientez ${r.wait}s avant de demander un nouveau code.` } }, { status: 429 });
    }
    return NextResponse.json({ error: null });
  } catch (e: any) {
    console.error('auth/request', e);
    return NextResponse.json({ error: { message: "Impossible d'envoyer le code pour le moment." } }, { status: 500 });
  }
}
