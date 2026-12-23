import type { Context } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';

const VISITOR_COOKIE = 'db_vid';
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function getUtcDayBucket(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function isValidDayBucket(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function getClientIp(c: Context): string {
  const cfIp = c.req.header('cf-connecting-ip');
  if (cfIp) return cfIp.trim();
  const forwarded = c.req.header('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return '127.0.0.1';
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const arr = Array.from(new Uint8Array(digest));
  return arr.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function resolveVoterIdentity(
  c: Context,
  salt: string
): Promise<{ voterHash: string; ipHash: string }> {
  let visitorId = getCookie(c, VISITOR_COOKIE);
  if (!visitorId || !UUID_REGEX.test(visitorId)) {
    visitorId = crypto.randomUUID();
    const isHttps = c.req.url.startsWith('https://');
    setCookie(c, VISITOR_COOKIE, visitorId, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: isHttps,
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    });
  }

  const clientIp = getClientIp(c);
  const [voterHash, ipHash] = await Promise.all([
    sha256Hex(`${salt}:voter:${clientIp}:${visitorId}`),
    sha256Hex(`${salt}:ip:${clientIp}`),
  ]);

  return { voterHash, ipHash };
}

export async function checkRateLimit(
  db: D1Database,
  ipHash: string,
  action: string,
  maxPerMinute: number
): Promise<boolean> {
  const windowBucket = `${action}:${new Date().toISOString().slice(0, 16)}`;
  const row = await db
    .prepare(
      `INSERT INTO rate_limits (key_hash, window_bucket, hit_count)
       VALUES (?, ?, 1)
       ON CONFLICT(key_hash, window_bucket)
       DO UPDATE SET hit_count = hit_count + 1
       RETURNING hit_count`
    )
    .bind(ipHash, windowBucket)
    .first<{ hit_count: number }>();

  return (row?.hit_count ?? 1) <= maxPerMinute;
}

export async function cleanupOldRateLimits(db: D1Database): Promise<void> {
  const cutoff = new Date(Date.now() - 10 * 60 * 1000).toISOString().slice(0, 16);
  await db
    .prepare(`DELETE FROM rate_limits WHERE substr(window_bucket, instr(window_bucket, ':') + 1) < ?`)
    .bind(cutoff)
    .run();
}

export async function verifyTurnstileToken(opts: {
  token: string | undefined;
  secretKey: string | undefined;
  clientIp: string;
  expectedAction: string;
  allowedHostnamesCsv: string | undefined;
}): Promise<{ ok: boolean; error?: string }> {
  if (!opts.secretKey) {
    return { ok: true };
  }

  const token = typeof opts.token === 'string' ? opts.token.trim() : '';
  if (!token || token.length > 2048) {
    return { ok: false, error: 'Please complete the human verification check.' };
  }

  const allowedHostnames = new Set(
    (opts.allowedHostnamesCsv || '')
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean)
  );
  if (allowedHostnames.size === 0) {
    return { ok: false, error: 'Verification hostnames are not configured.' };
  }

  try {
    const body = new URLSearchParams({
      secret: opts.secretKey,
      response: token,
      remoteip: opts.clientIp,
    });
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      return { ok: false, error: 'Verification service temporarily unavailable.' };
    }
    const payload = (await res.json()) as {
      success?: boolean;
      action?: string;
      hostname?: string;
    };
    const returnedHostname = (payload.hostname || '').toLowerCase();
    if (
      payload.success !== true ||
      payload.action !== opts.expectedAction ||
      !allowedHostnames.has(returnedHostname)
    ) {
      return { ok: false, error: 'Verification failed. Please retry.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Verification timed out. Please retry.' };
  }
}
