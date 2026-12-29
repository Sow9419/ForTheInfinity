import { Pool, types } from 'pg';

// numeric -> nombre JS (sinon pg renvoie du texte, ex. "10000")
types.setTypeParser(1700, (v) => parseFloat(v));
types.setTypeParser(20, (v) => parseInt(v, 10));

/** Pool Postgres (Neon) partagé entre les requêtes serveur. */
const g = globalThis as unknown as { __pgPool?: Pool };

function createPool() {
  const url = (process.env.DATABASE_URL || '').replace(/[?&]channel_binding=[^&]*/g, '');
  return new Pool({
    connectionString: url,
    ssl: { rejectUnauthorized: false },
    max: 5,
    idleTimeoutMillis: 20000,
  });
}

export const pool: Pool = g.__pgPool ?? (g.__pgPool = createPool());

export async function query<T = any>(text: string, params: any[] = []): Promise<T[]> {
  const res = await pool.query(text, params);
  return res.rows as T[];
}

/** Produits avec tailles jointes — même forme que l'ancien select PostgREST. */
const PRODUCT_SELECT = `
  select p.*,
    coalesce((
      select json_agg(json_build_object(
        'size_id', ps.size_id, 'in_stock', ps.in_stock,
        'sizes', json_build_object('id', s.id, 'name', s.name, 'position', s.position)))
      from product_sizes ps join sizes s on s.id = ps.size_id
      where ps.product_id = p.id), '[]'::json) as product_sizes
  from products p`;

export async function getProducts() {
  return query(`${PRODUCT_SELECT} order by p.created_at desc`);
}

export async function getProduct(id: string) {
  const rows = await query(`${PRODUCT_SELECT} where p.id = $1`, [id]);
  return rows[0] || null;
}
