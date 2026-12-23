import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';

const ADMIN_COOKIE = 'disliked_admin';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

async function sha256Bytes(input: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return new Uint8Array(digest);
}

async function hmacSignHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  const subtle = crypto.subtle as SubtleCrypto & {
    timingSafeEqual?: (a: BufferSource, b: BufferSource) => boolean;
  };
  if (typeof subtle.timingSafeEqual === 'function') {
    return subtle.timingSafeEqual(a, b);
  }
  let diff = 0;
  for (let i = 0; i < a.byteLength; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function verifyAdminPassword(provided: string, expected: string): Promise<boolean> {
  if (!provided || !expected) return false;
  const [a, b] = await Promise.all([sha256Bytes(provided), sha256Bytes(expected)]);
  return timingSafeEqualBytes(a, b);
}

export async function createAdminSessionToken(secret: string): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const nonceBytes = new Uint8Array(12);
  crypto.getRandomValues(nonceBytes);
  const nonce = Array.from(nonceBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const payload = `${exp}.${nonce}`;
  const sig = await hmacSignHex(secret, payload);
  return `${payload}.${sig}`;
}

export async function verifyAdminSessionCookie(c: Context, secret: string | undefined): Promise<boolean> {
  if (!secret) return false;
  const raw = getCookie(c, ADMIN_COOKIE);
  if (!raw) return false;

  const parts = raw.split('.');
  if (parts.length !== 3) return false;
  const [expStr, nonce, sigHex] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp <= Math.floor(Date.now() / 1000)) {
    return false;
  }
  if (!/^[a-f0-9]{24}$/i.test(nonce) || !/^[a-f0-9]{64}$/i.test(sigHex)) {
    return false;
  }

  const expectedSig = await hmacSignHex(secret, `${expStr}.${nonce}`);
  const [a, b] = await Promise.all([sha256Bytes(sigHex.toLowerCase()), sha256Bytes(expectedSig)]);
  return timingSafeEqualBytes(a, b);
}

export function setAdminSessionCookie(c: Context, token: string): void {
  const isHttps = c.req.url.startsWith('https://');
  setCookie(c, ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Strict',
    secure: isHttps,
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearAdminSessionCookie(c: Context): void {
  deleteCookie(c, ADMIN_COOKIE, { path: '/' });
}
