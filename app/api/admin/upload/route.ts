import { NextResponse } from 'next/server';
import { readSession } from '@/lib/server/auth';
import { putObject } from '@/lib/server/r2';

export const dynamic = 'force-dynamic';

const ALLOWED_PREFIXES = ['products/', 'hero/'];
const MAX_BYTES = 15 * 1024 * 1024;

export async function POST(request: Request) {
  if (!readSession(request)) return NextResponse.json({ error: { message: 'unauthorized' } }, { status: 401 });
  try {
    const form = await request.formData();
    const file = form.get('file');
    const path = String(form.get('path') || '');
    if (!(file instanceof File)) throw new Error('Fichier manquant');
    if (!ALLOWED_PREFIXES.some((p) => path.startsWith(p)) || path.includes('..')) throw new Error('Chemin invalide');
    if (!file.type.startsWith('image/')) throw new Error('Seules les images sont acceptées');
    if (file.size > MAX_BYTES) throw new Error('Image trop volumineuse (15 Mo max)');
    await putObject(path, Buffer.from(await file.arrayBuffer()), file.type);
    return NextResponse.json({ error: null, path });
  } catch (e: any) {
    console.error('POST /api/admin/upload', e);
    return NextResponse.json({ error: { message: e.message || 'Upload impossible' } }, { status: 400 });
  }
}
