import crypto from 'crypto';
import { query } from './db';
import { Resend } from 'resend';

export const COOKIE_NAME = 'inf_admin';
const SESSION_DAYS = 7;
const OTP_TTL_MIN = 10;
const MAX_ATTEMPTS = 5;

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error('SESSION_SECRET manquant');
  return s;
}

export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

const hashCode = (email: string, code: string) =>
  crypto.createHmac('sha256', secret()).update(`${email}:${code}`).digest('hex');

/** Génère et envoie un code à 6 chiffres. Ne révèle jamais si l'adresse est autorisée. */
export async function requestOtp(rawEmail: string): Promise<{ ok: boolean; wait?: number }> {
  const email = rawEmail.trim().toLowerCase();
  if (!adminEmails().includes(email)) return { ok: true };

  const recent = await query<{ age: number }>(
    `select extract(epoch from (now() - created_at))::int as age from admin_otp where email = $1`,
    [email]
  );
  if (recent[0] && recent[0].age < 45) return { ok: false, wait: 45 - recent[0].age };

  const code = crypto.randomInt(0, 1000000).toString().padStart(6, '0');
  await query(
    `insert into admin_otp (email, code_hash, expires_at, attempts, created_at)
     values ($1, $2, now() + interval '${OTP_TTL_MIN} minutes', 0, now())
     on conflict (email) do update set code_hash = $2, expires_at = excluded.expires_at, attempts = 0, created_at = now()`,
    [email, hashCode(email, code)]
  );

  try {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const { error } = await resend.emails.send({
      from: '4TheInfinity <contact@4theinfinity.com>',
      to: email,
      subject: `Votre code de connexion : ${code}`,
      html: `<div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:24px">
        <h2 style="margin:0 0 12px">4TheInfinity — Admin</h2>
        <p>Votre code de connexion est :</p>
        <p style="font-size:34px;letter-spacing:8px;font-weight:700;margin:16px 0">${code}</p>
        <p style="color:#666">Il expire dans ${OTP_TTL_MIN} minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.</p></div>`,
    });
    if (error) throw error;
  } catch (e) {
    console.error('OTP email error:', e);
    if (process.env.NODE_ENV !== 'production') console.log(`[DEV] code OTP pour ${email} : ${code}`);
  }
  return { ok: true };
}

export async function verifyOtp(rawEmail: string, code: string): Promise<boolean> {
  const email = rawEmail.trim().toLowerCase();
  const rows = await query<{ code_hash: string; attempts: number; valid: boolean }>(
    `select code_hash, attempts, expires_at > now() as valid from admin_otp where email = $1`,
    [email]
  );
  const row = rows[0];
  if (!row || !row.valid || row.attempts >= MAX_ATTEMPTS) return false;

  const a = Buffer.from(row.code_hash);
  const b = Buffer.from(hashCode(email, code.trim()));
  const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!ok) {
    await query(`update admin_otp set attempts = attempts + 1 where email = $1`, [email]);
    return false;
  }
  await query(`delete from admin_otp where email = $1`, [email]);
  return adminEmails().includes(email);
}

export function signSession(email: string): string {
  const payload = Buffer.from(JSON.stringify({ email, exp: Date.now() + SESSION_DAYS * 86400000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function readSession(req: Request): { email: string } | null {
  const cookie = req.headers.get('cookie') || '';
  const m = cookie.split(/;\s*/).find((c) => c.startsWith(`${COOKIE_NAME}=`));
  if (!m) return null;
  const token = decodeURIComponent(m.slice(COOKIE_NAME.length + 1));
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (!data.email || data.exp < Date.now()) return null;
    if (!adminEmails().includes(String(data.email).toLowerCase())) return null;
    return { email: data.email };
  } catch {
    return null;
  }
}

export function sessionCookie(value: string, maxAgeSec = SESSION_DAYS * 86400): string {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${COOKIE_NAME}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`;
}
