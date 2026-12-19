import { NextResponse } from 'next/server';
import { pool, query } from '@/lib/server/db';
import { readSession } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

/** Tables modifiables depuis l'admin (liste blanche). */
const TABLES = new Set(['categories', 'products', 'hero_sections', 'sizes', 'product_sizes', 'promo_codes', 'orders']);
const colCache = new Map<string, Set<string>>();

async function columnsOf(table: string) {
  let cols = colCache.get(table);
  if (!cols) {
    const rows = await query<{ column_name: string }>(
      `select column_name from information_schema.columns where table_schema = 'public' and table_name = $1`, [table]);
    cols = new Set(rows.map((r) => r.column_name));
    colCache.set(table, cols);
  }
  return cols;
}

const q = (id: string) => `"${id.replace(/"/g, '""')}"`;

function buildWhere(match: Record<string, any> | undefined, cols: Set<string>, params: any[]) {
  const keys = Object.keys(match || {});
  if (keys.length === 0) throw new Error('Filtre requis');
  return keys.map((k) => {
    if (!cols.has(k)) throw new Error(`Colonne inconnue: ${k}`);
    params.push(match![k]);
    return `${q(k)} = $${params.length}`;
  }).join(' and ');
}

export async function POST(request: Request) {
  if (!readSession(request)) return NextResponse.json({ data: null, error: { message: 'unauthorized' } }, { status: 401 });
  try {
    const { table, op, values, match } = await request.json();
    if (!TABLES.has(table)) throw new Error('Table non autorisée');
    const cols = await columnsOf(table);

    if (op === 'insert') {
      const rows: Record<string, any>[] = Array.isArray(values) ? values : [values];
      if (rows.length === 0) return NextResponse.json({ data: [], error: null });
      const keys = Object.keys(rows[0]).filter((k) => cols.has(k));
      const params: any[] = [];
      const tuples = rows.map((r) => `(${keys.map((k) => { params.push(Array.isArray(r[k]) || (r[k] && typeof r[k] === 'object') ? (Array.isArray(r[k]) ? r[k] : JSON.stringify(r[k])) : r[k]); return `$${params.length}`; }).join(',')})`);
      const sql = `insert into ${q(table)} (${keys.map(q).join(',')}) values ${tuples.join(',')} returning *`;
      return NextResponse.json({ data: await query(sql, params), error: null });
    }
    if (op === 'update') {
      const keys = Object.keys(values || {}).filter((k) => cols.has(k));
      if (keys.length === 0) throw new Error('Aucune colonne à modifier');
      const params: any[] = [];
      const set = keys.map((k) => { const v = values[k]; params.push(v && typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(v) : v); return `${q(k)} = $${params.length}`; }).join(', ');
      const where = buildWhere(match, cols, params);
      return NextResponse.json({ data: await query(`update ${q(table)} set ${set} where ${where} returning *`, params), error: null });
    }
    if (op === 'delete') {
      const params: any[] = [];
      const where = buildWhere(match, cols, params);
      return NextResponse.json({ data: await query(`delete from ${q(table)} where ${where} returning *`, params), error: null });
    }
    throw new Error('Opération inconnue');
  } catch (e: any) {
    const msg: string = e?.message || 'Erreur';
    console.error('POST /api/admin/db', msg);
    return NextResponse.json({ data: null, error: { message: msg, code: e?.code } }, { status: 400 });
  }
}
