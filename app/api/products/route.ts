import { NextResponse } from 'next/server';
import { getProducts } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return NextResponse.json({ data: await getProducts(), error: null }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e: any) {
    console.error('GET /api/products', e);
    return NextResponse.json({ data: null, error: { message: e.message } }, { status: 500 });
  }
}
