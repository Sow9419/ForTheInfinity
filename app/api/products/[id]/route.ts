import { NextResponse } from 'next/server';
import { getProduct } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ data: null, error: { message: 'Product not found' } }, { status: 404 });
    const data = await getProduct(id);
    if (!data) return NextResponse.json({ data: null, error: { message: 'Product not found' } }, { status: 404 });
    return NextResponse.json({ data, error: null }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e: any) {
    console.error('GET /api/products/[id]', e);
    return NextResponse.json({ data: null, error: { message: e.message } }, { status: 500 });
  }
}
