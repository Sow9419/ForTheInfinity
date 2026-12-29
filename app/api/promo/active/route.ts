import { NextResponse } from 'next/server';
import { query } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

/** Indique seulement s'il existe un code promo utilisable (aucun code n'est exposé). */
export async function GET() {
  try {
    const rows = await query(
      `select 1 from promo_codes where active = true
         and (expires_at is null or expires_at >= now())
         and (max_uses is null or used_count < max_uses) limit 1`
    );
    return NextResponse.json({ hasActivePromo: rows.length > 0 }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ hasActivePromo: false });
  }
}
