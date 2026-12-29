import { NextResponse } from 'next/server';
import { query } from '@/lib/server/db';
import { readSession } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!readSession(request)) return NextResponse.json({ error: { message: 'Non autorisé' } }, { status: 401 });
  try {
    const [products, categories, heroSections, sizes, promoCodes, orders, visitors] = await Promise.all([
      query(`select p.*, coalesce((
          select json_agg(json_build_object('size_id', ps.size_id, 'in_stock', ps.in_stock,
            'sizes', json_build_object('id', s.id, 'name', s.name, 'position', s.position)))
          from product_sizes ps join sizes s on s.id = ps.size_id where ps.product_id = p.id), '[]'::json) as product_sizes
        from products p order by p.created_at desc`),
      query('select * from categories order by created_at desc'),
      query('select * from hero_sections order by created_at desc'),
      query('select * from sizes order by position asc'),
      query('select * from promo_codes order by created_at desc'),
      query(`select o.*, coalesce((
          select json_agg(json_build_object('id', oi.id, 'order_id', oi.order_id, 'product_id', oi.product_id,
            'quantity', oi.quantity, 'size', oi.size, 'price', oi.price, 'created_at', oi.created_at,
            'products', to_json(p)) order by oi.created_at)
          from order_items oi left join products p on p.id = oi.product_id where oi.order_id = o.id), '[]'::json) as order_items
        from orders o order by o.created_at desc`),
      query('select count(*)::int as n from visitor_stats'),
    ]);
    return NextResponse.json(
      { error: null, products, categories, heroSections, sizes, promoCodes, orders, visitorCount: visitors[0]?.n ?? 0 },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (e: any) {
    console.error('GET /api/admin/data', e);
    return NextResponse.json({ error: { message: e.message } }, { status: 500 });
  }
}
