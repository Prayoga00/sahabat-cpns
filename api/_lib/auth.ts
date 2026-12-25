import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { DEMO_USER_ID } from '../../src/data/seed-data.js';
import { DomainApiError } from './services.js';

export const SESSION_COOKIE_NAME = 'sc_session';
const SESSION_TTL_SEC = 60 * 60 * 24 * 7; // 7 hari

export interface SessionPayload {
  uid: string;
  email: string;
  exp: number;
}

function getSessionSecret(): string {
  const configured = process.env.AUTH_SESSION_SECRET?.trim();
  if (configured) return configured;

  const supaAnon = process.env.SUPABASE_ANON_KEY?.trim();
  if (supaAnon) {
    return createHash('sha256')
      .update(`sahabat-cpns-session:${supaAnon}`)
      .digest('hex');
  }

  return 'sahabat-cpns-local-dev-session-secret';
}

function parseCookies(cookieHeader: string | string[] | undefined): Record<string, string> {
  const raw = Array.isArray(cookieHeader) ? cookieHeader.join('; ') : (cookieHeader ?? '');
  const out: Record<string, string> = {};
  if (!raw) return out;

  for (const part of raw.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function signBody(bodyB64Url: string): string {
  return createHmac('sha256', getSessionSecret())
    .update(bodyB64Url)
    .digest('base64url');
}

export function createSessionToken(input: { uid: string; email: string }): string {
  const payload: SessionPayload = {
    uid: input.uid,
    email: input.email,
    exp: Date.now() + SESSION_TTL_SEC * 1000,
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signBody(body);
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;

  const body = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!body || !sig || sig.includes('.')) return null;

  const expectedSig = signBody(body);
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const decoded = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8')
    ) as Partial<SessionPayload>;
    if (
      typeof decoded.uid !== 'string' ||
      !decoded.uid ||
      typeof decoded.email !== 'string' ||
      typeof decoded.exp !== 'number' ||
      decoded.exp <= Date.now()
    ) {
      return null;
    }
    return {
      uid: decoded.uid,
      email: decoded.email,
      exp: decoded.exp,
    };
  } catch {
    return null;
  }
}

export function readSessionFromRequest(req: VercelRequest): SessionPayload | null {
  const cookies = parseCookies(req.headers?.cookie);
  return verifySessionToken(cookies[SESSION_COOKIE_NAME]);
}

function shouldUseSecureCookie(req: VercelRequest): boolean {
  const proto = req.headers?.['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.includes('https')) return true;
  if (process.env.VERCEL === '1') return true;
  return false;
}

export function setSessionCookie(
  req: VercelRequest,
  res: VercelResponse,
  input: { uid: string; email: string }
): void {
  const token = createSessionToken(input);
  const securePart = shouldUseSecureCookie(req) ? '; Secure' : '';
  const cookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_SEC}${securePart}`;
  res.setHeader('Set-Cookie', cookie);
}

export function clearSessionCookie(req: VercelRequest, res: VercelResponse): void {
  const securePart = shouldUseSecureCookie(req) ? '; Secure' : '';
  const cookie = `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${securePart}`;
  res.setHeader('Set-Cookie', cookie);
}

/**
 * Mengambil userId dari cookie sesi terverifikasi bila tersedia.
 * Pada environment Vercel produksi dengan auth aktif, request user-scoped
 * tanpa cookie sesi yang valid akan ditolak dengan 401 UNAUTHORIZED.
 */
export function resolveActorUserId(
  req: VercelRequest,
  fallbackUserId?: string
): string {
  const session = readSessionFromRequest(req);
  if (session) {
    return session.uid;
  }

  if (
    process.env.VERCEL === '1' &&
    process.env.ALLOW_UNAUTHENTICATED_API !== 'true'
  ) {
    throw new DomainApiError(
      401,
      'UNAUTHORIZED',
      'Sesi login tidak ditemukan atau telah berakhir. Silakan masuk kembali.'
    );
  }

  return fallbackUserId && fallbackUserId.trim()
    ? fallbackUserId.trim()
    : DEMO_USER_ID;
}
