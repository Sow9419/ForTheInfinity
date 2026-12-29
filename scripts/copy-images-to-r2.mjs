/**
 * Copie les images du bucket Supabase "product" vers Cloudflare R2.
 *
 * Usage (depuis la racine du projet) :
 *   node --env-file=.env.local scripts/copy-images-to-r2.mjs
 *       -> télécharge chaque image depuis Supabase (nécessite que le quota soit rétabli)
 *   node --env-file=.env.local scripts/copy-images-to-r2.mjs --from-dir ./export-supabase
 *       -> lit les fichiers depuis un dossier local (ex. export du bucket "product" :
 *          ./export-supabase/products/xxx.png, ./export-supabase/hero/yyy.jpg)
 *
 * Idempotent : les fichiers déjà présents dans R2 sont ignorés.
 * Variables requises : DATABASE_URL, R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY
 * et, pour le mode réseau, NEXT_PUBLIC_SUPABASE_URL.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import { S3Client, HeadObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';

const fromDirIdx = process.argv.indexOf('--from-dir');
const fromDir = fromDirIdx > -1 ? process.argv[fromDirIdx + 1] : null;

for (const k of ['DATABASE_URL', 'R2_ACCOUNT_ID', 'R2_BUCKET', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY']) {
  if (!process.env[k]) { console.error(`Variable manquante : ${k}`); process.exit(1); }
}

const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml' };
const s3 = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY },
});

const db = new pg.Client({ connectionString: process.env.DATABASE_URL.replace(/[?&]channel_binding=[^&]*/g, ''), ssl: { rejectUnauthorized: false } });
await db.connect();
const { rows } = await db.query(`
  select image as p from products where image <> ''
  union select unnest(images) from products
  union select image from hero_sections where image <> ''`);
await db.end();
let keys = [...new Set(rows.map((r) => r.p).filter((p) => p && !p.startsWith('http')))];
console.log(`${keys.length} image(s) référencée(s) en base`);
// --keys-file <fichier> : un chemin par ligne (ex. tout le contenu du bucket, y compris les fichiers non référencés)
const kfIdx = process.argv.indexOf('--keys-file');
if (kfIdx > -1) {
  const extra = (await readFile(process.argv[kfIdx + 1], 'utf8')).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  keys = [...new Set([...keys, ...extra])];
  console.log(`${keys.length} image(s) au total avec le fichier de clés`);
}

const exists = async (Key) => {
  try { await s3.send(new HeadObjectCommand({ Bucket: process.env.R2_BUCKET, Key })); return true; } catch { return false; }
};

let ok = 0, skipped = 0; const failed = [];
for (const key of keys) {
  try {
    if (await exists(key)) { skipped++; continue; }
    let body;
    if (fromDir) {
      body = await readFile(path.join(fromDir, key));
    } else {
      const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, '')}/storage/v1/object/public/product/${key}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      body = Buffer.from(await res.arrayBuffer());
    }
    const ext = key.split('.').pop().toLowerCase();
    await s3.send(new PutObjectCommand({
      Bucket: process.env.R2_BUCKET, Key: key, Body: body,
      ContentType: MIME[ext] || 'application/octet-stream',
      CacheControl: 'public, max-age=31536000, immutable',
    }));
    ok++;
    console.log(`✔ ${key} (${(body.length / 1024).toFixed(0)} Ko)`);
  } catch (e) {
    failed.push(key);
    console.error(`✘ ${key} : ${e.message}`);
  }
}
console.log(`\nCopiées : ${ok} · déjà présentes : ${skipped} · en échec : ${failed.length}`);
if (failed.length) process.exit(2);
