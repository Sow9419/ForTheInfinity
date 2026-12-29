import { NextResponse } from 'next/server';
import { query } from '@/lib/server/db';

/** Vérification de santé de la base (sécurisée par CRON_SECRET). */
export async function GET(request: Request) {
  const key = new URL(request.url).searchParams.get('key');
  const SECRET = process.env.CRON_SECRET;
  if (!SECRET || key !== SECRET) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 });
  }
  const startTime = Date.now();
  try {
    await query('select 1');
    return NextResponse.json(
      { status: 'active', duration: `${Date.now() - startTime}ms`, timestamp: new Date().toISOString() },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (error: any) {
    return NextResponse.json({ status: 'error', message: error.message || 'Health check failed' }, { status: 500 });
  }
}

export const dynamic = 'force-dynamic';
export const revalidate = 0;
