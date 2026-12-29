import { NextResponse } from 'next/server';
import { query } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const { page_path, user_agent } = await request.json();
    await query('insert into visitor_stats (page_path, user_agent) values ($1, $2)', [
      String(page_path || '').slice(0, 500),
      String(user_agent || '').slice(0, 500),
    ]);
    return NextResponse.json({ error: null });
  } catch {
    return NextResponse.json({ error: { message: 'ignored' } });
  }
}
