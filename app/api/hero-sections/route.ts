import { NextResponse } from 'next/server';
import { query } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const data = await query('select * from hero_sections order by created_at desc');
    return NextResponse.json({ data, error: null }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e: any) {
    return NextResponse.json({ data: null, error: { message: e.message } }, { status: 500 });
  }
}
