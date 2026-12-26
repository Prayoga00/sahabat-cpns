import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { DEMO_USER_ID } from '../../src/data/seed-data.js';
import { DomainApiError } from './services.js';

export const SESSION_COOKIE_NAME = 'sc_session';
const SESSION_TTL_SEC = 60 * 60 * 24 * 7; // 7 hari
const MFA_PENDING_TTL_SEC = 60 * 10; // 10 menit untuk menyelesaikan tantangan OTP 2FA

export interface SessionPayload {
  uid: string;
  email: string;
  exp: number;
  at?: string;
  rt?: string;
  mfa?: boolean;
  fid?: string;
  aal?: 'aal1' | 'aal2';
}

function getEncryptionKey(): Buffer {
  const configured =
    process.env.AUTH_SESSION_SECRET?.trim() ||
    (process.env.SUPABASE_ANON_KEY?.trim()
      ? `sahabat-cpns-session:${process.env.SUPABASE_ANON_KEY.trim()}`
      : 'sahabat-cpns-local-dev-session-secret');

  return createHash('sha256').update(configured).digest();
}

function parseCookies(
  cookieHeader: string | string[] | undefined
): Record<string, string> {
  const raw = Array.isArray(cookieHeader)
    ? cookieHeader.join('; ')
    : (cookieHeader ?? '');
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

export function createSessionToken(input: {
  uid: string;
  email: string;
  at?: string;
  rt?: string;
  mfa?: boolean;
  fid?: string;
  aal?: 'aal1' | 'aal2';
}): string {
  const ttlSec = input.mfa ? MFA_PENDING_TTL_SEC : SESSION_TTL_SEC;
  const payload: SessionPayload = {
    uid: input.uid,
    email: input.email,
    exp: Date.now() + ttlSec * 1000,
    ...(input.at ? { at: input.at } : {}),
    ...(input.rt ? { rt: input.rt } : {}),
    ...(input.mfa ? { mfa: true } : {}),
    ...(input.fid ? { fid: input.fid } : {}),
    ...(input.aal ? { aal: input.aal } : {}),
  };

  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(payload), 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return `v2.${iv.toString('base64url')}.${encrypted.toString('base64url')}.${tag.toString('base64url')}`;
}

export function verifySessionToken(
  token: string | undefined
): SessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== 'v2') return null;

  try {
    const iv = Buffer.from(parts[1]!, 'base64url');
    const encrypted = Buffer.from(parts[2]!, 'base64url');
    const tag = Buffer.from(parts[3]!, 'base64url');
    if (iv.length !== 12 || tag.length !== 16) return null;

    const decipher = createDecipheriv('aes-256-gcm', getEncryptionKey(), iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]).toString('utf8');

    const decoded = JSON.parse(plain) as Partial<SessionPayload>;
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
      at: typeof decoded.at === 'string' ? decoded.at : undefined,
      rt: typeof decoded.rt === 'string' ? decoded.rt : undefined,
      mfa: decoded.mfa === true ? true : undefined,
      fid: typeof decoded.fid === 'string' ? decoded.fid : undefined,
      aal: decoded.aal === 'aal2' ? 'aal2' : decoded.aal === 'aal1' ? 'aal1' : undefined,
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
  input: {
    uid: string;
    email: string;
    at?: string;
    rt?: string;
    mfa?: boolean;
    fid?: string;
    aal?: 'aal1' | 'aal2';
  }
): void {
  const token = createSessionToken(input);
  const maxAge = input.mfa ? MFA_PENDING_TTL_SEC : SESSION_TTL_SEC;
  const securePart = shouldUseSecureCookie(req) ? '; Secure' : '';
  const cookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${securePart}`;
  res.setHeader('Set-Cookie', cookie);
}

export function clearSessionCookie(req: VercelRequest, res: VercelResponse): void {
  const securePart = shouldUseSecureCookie(req) ? '; Secure' : '';
  const cookie = `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${securePart}`;
  res.setHeader('Set-Cookie', cookie);
}

/**
 * Mengambil userId dari cookie sesi yang sudah terverifikasi penuh (bukan mfa pending).
 * Pada Vercel produksi, request tanpa sesi penuh ditolak dengan 401 UNAUTHORIZED.
 */
export function resolveActorUserId(
  req: VercelRequest,
  fallbackUserId?: string
): string {
  const session = readSessionFromRequest(req);
  if (session?.mfa) {
    throw new DomainApiError(
      401,
      'UNAUTHORIZED',
      'Selesaikan verifikasi Authenticator (OTP 6 digit) sebelum mengakses portal.'
    );
  }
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
