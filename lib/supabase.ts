/**
 * Couche de compatibilité : ancien client Supabase remplacé par des appels
 * à nos routes API (Neon pour les données, Cloudflare R2 pour les images).
 * Gardée sous le même nom/interface pour ne pas réécrire tous les écrans.
 *
 * - Lectures publiques : routes dédiées (/api/products, /api/categories, ...)
 * - Écritures admin    : /api/admin/db  (session admin obligatoire)
 * - Images             : /api/admin/upload -> R2
 * - Connexion admin    : /api/auth/*  (code à 6 chiffres envoyé par e-mail)
 */

type Result<T = any> = { data: T; error: { message: string; code?: string } | null };

const MEDIA_URL = (process.env.NEXT_PUBLIC_MEDIA_URL || '').replace(/\/$/, '');

async function post(url: string, body: any): Promise<any> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'same-origin',
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok && !json.error) json.error = { message: `Erreur ${res.status}` };
    return json;
  } catch (e: any) {
    return { data: null, error: { message: 'Failed to fetch' } };
  }
}

/** Mini query-builder pour les écritures : insert / update / delete + eq(). */
class WriteBuilder implements PromiseLike<Result> {
  private op: 'insert' | 'update' | 'delete' | null = null;
  private values: any;
  private match: Record<string, any> = {};
  private wantSingle = false;

  constructor(private table: string) {}

  insert(values: any) { this.op = 'insert'; this.values = values; return this; }
  update(values: any) { this.op = 'update'; this.values = values; return this; }
  delete() { this.op = 'delete'; return this; }
  eq(col: string, val: any) { this.match[col] = val; return this; }
  /** select() après insert/update : le serveur renvoie déjà les lignes. */
  select(_cols?: string) { return this; }
  single() { this.wantSingle = true; return this; }

  private async run(): Promise<Result> {
    if (!this.op) return { data: null, error: { message: 'Opération non supportée côté client' } };
    const r = await post('/api/admin/db', { table: this.table, op: this.op, values: this.values, match: this.match });
    if (r.error) return { data: null, error: r.error };
    return { data: this.wantSingle ? (r.data?.[0] ?? null) : r.data, error: null };
  }

  then<A = Result, B = never>(
    onfulfilled?: ((value: Result) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: any) => B | PromiseLike<B>) | null
  ): PromiseLike<A | B> {
    return this.run().then(onfulfilled, onrejected);
  }
}

const auth = {
  async getSession() {
    try {
      const res = await fetch('/api/auth/session', { cache: 'no-store', credentials: 'same-origin' });
      const json = await res.json();
      return { data: { session: json.session || null }, error: null };
    } catch {
      return { data: { session: null }, error: null };
    }
  },
  async signOut() {
    await post('/api/auth/logout', {});
    return { error: null };
  },
  async signInWithOtp({ email }: { email: string }) {
    const r = await post('/api/auth/request', { email });
    return { data: {}, error: r.error || null };
  },
  async verifyOtp({ email, token }: { email: string; token: string; type?: string }) {
    const r = await post('/api/auth/verify', { email, token });
    return { data: {}, error: r.error || null };
  },
};

const storage = {
  from(_bucket: string) {
    return {
      async upload(path: string, file: File) {
        const form = new FormData();
        form.append('file', file);
        form.append('path', path);
        try {
          const res = await fetch('/api/admin/upload', { method: 'POST', body: form, credentials: 'same-origin' });
          const json = await res.json().catch(() => ({}));
          if (!res.ok || json.error) return { data: null, error: json.error || { message: `Erreur ${res.status}` } };
          return { data: { path }, error: null };
        } catch {
          return { data: null, error: { message: 'Failed to fetch' } };
        }
      },
      getPublicUrl(path: string) {
        return { data: { publicUrl: `${MEDIA_URL}/${path}` } };
      },
    };
  },
};

export const supabase = {
  from: (table: string) => new WriteBuilder(table),
  auth,
  storage,
};

/**
 * URL publique d'une image (stockée sur Cloudflare R2).
 * Les chemins déjà complets (http...) sont conservés tels quels.
 */
export const getProductImageUrl = (path: string) => {
  if (!path) return '';
  if (path.startsWith('http')) return path;
  return `${MEDIA_URL}/${path}`;
};
