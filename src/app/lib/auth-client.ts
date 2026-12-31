import { hasPersistentApi } from "@/app/lib/api-client";
import { sanitizeRedirectTarget } from "@/app/lib/auth-redirect";
import { setActiveScopeUser } from "@/app/lib/auth-scope";
import { resetDrillingClientCacheForTests } from "@/app/lib/drilling-client";
import {
  buildTotpUriBrowser,
  generateBase32SecretBrowser,
  renderQrSvgDataUrlBrowser,
  verifyTotpBrowser,
} from "@/app/lib/totp-browser";
import { useWorkspaceStore } from "@/app/store/workspace-store";
import {
  SEED_REGULATIONS,
} from "@/data/seed-data";
import type {
  ApiErrorResponse,
  AuthLoginOutcome,
  AuthMfaEnrollResponse,
  AuthMfaFactorInfo,
  AuthOAuthUrlResponse,
  AuthSessionResponse,
  AuthSuccessResponse,
} from "@/types/api";
import type { EducationLevel, UserProfileRecord } from "@/types/domain";

const LOCAL_ACCOUNTS_KEY = "sahabat_cpns_local_auth_accounts_v1";
const LOCAL_ACTIVE_SESSION_KEY = "sahabat_cpns_local_auth_session_v1";
const PKCE_VERIFIER_STORAGE_KEY = "sahabat_cpns_oauth_pkce_verifier_v1";
const OAUTH_REDIRECT_STORAGE_KEY = "sahabat_cpns_oauth_redirect_v1";

interface LocalTotpFactor {
  id: string;
  friendlyName: string;
  secret: string;
  status: "verified" | "unverified";
  createdAt: string;
}

interface LocalAuthRecord {
  user: UserProfileRecord;
  salt: string;
  passwordHash: string;
  mfaFactors?: LocalTotpFactor[];
}

export class AuthClientError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400,
    public readonly errorCode?: string
  ) {
    super(message);
    this.name = "AuthClientError";
  }
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest("SHA-256", encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function base64UrlEncode(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function createPkceChallenge(): Promise<{
  codeVerifier: string;
  codeChallenge: string;
}> {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const codeVerifier = base64UrlEncode(bytes);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(codeVerifier)
  );
  const codeChallenge = base64UrlEncode(new Uint8Array(digest));
  return { codeVerifier, codeChallenge };
}

function randomSalt(): string {
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return Math.random().toString(36).slice(2, 14);
}

function generateLocalUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `local-user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function ensureLocalAccounts(): Promise<LocalAuthRecord[]> {
  try {
    const raw = window.localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalAuthRecord[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Re-seed empty store below
  }

  saveLocalAccounts([]);
  return [];
}

function saveLocalAccounts(accounts: LocalAuthRecord[]): void {
  try {
    window.localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage errors
  }
}

interface LocalSessionState {
  userId: string;
  mfaPending?: boolean;
  mfaFactorId?: string;
}

function getLocalSessionState(): LocalSessionState | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_ACTIVE_SESSION_KEY);
    if (!raw) return null;
    if (!raw.startsWith("{")) {
      return { userId: raw, mfaPending: false };
    }
    return JSON.parse(raw) as LocalSessionState;
  } catch {
    return null;
  }
}

function setLocalSessionState(state: LocalSessionState | null): void {
  try {
    if (state) {
      window.localStorage.setItem(
        LOCAL_ACTIVE_SESSION_KEY,
        JSON.stringify(state)
      );
    } else {
      window.localStorage.removeItem(LOCAL_ACTIVE_SESSION_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function applyAuthenticatedScope(user: UserProfileRecord | null): void {
  setActiveScopeUser(user);
  if (user) {
    useWorkspaceStore.getState().syncScopeFromSession();
  } else {
    useWorkspaceStore.getState().clearSessionTransientState();
  }
  resetDrillingClientCacheForTests();
}

async function postAuthApi<T>(payload: Record<string, unknown>): Promise<T> {
  const res = await fetch("/api/auth", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const text = await res.text();
  let json: (T & Partial<ApiErrorResponse>) | null = null;
  try {
    json = JSON.parse(text) as T & Partial<ApiErrorResponse>;
  } catch {
    throw new AuthClientError(
      `Respon server tidak valid (${res.status})`,
      res.status
    );
  }

  if (!res.ok) {
    const msg =
      json?.error?.message ?? "Autentikasi gagal. Periksa kembali data Anda.";
    throw new AuthClientError(msg, res.status, json?.error?.code);
  }

  return json;
}

export async function fetchCurrentSession(): Promise<AuthSessionResponse> {
  if (await hasPersistentApi()) {
    try {
      const res = await fetch("/api/auth?action=session", {
        method: "GET",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
      });
      if (res.ok) {
        const data = (await res.json()) as AuthSessionResponse;
        applyAuthenticatedScope(data.authenticated ? data.user : null);
        return data;
      }
    } catch {
      // Fall back safely to unauthenticated state
    }
    applyAuthenticatedScope(null);
    return {
      authenticated: false,
      googleOAuthEnabled: false,
      user: null,
      appliedRegulation: null,
      authMode: "supabase",
    };
  }

  const sess = getLocalSessionState();
  if (!sess) {
    applyAuthenticatedScope(null);
    return {
      authenticated: false,
      googleOAuthEnabled: false,
      user: null,
      appliedRegulation: null,
      authMode: "local",
    };
  }

  const accounts = await ensureLocalAccounts();
  const matched = accounts.find((a) => a.user.id === sess.userId);
  if (!matched) {
    setLocalSessionState(null);
    applyAuthenticatedScope(null);
    return {
      authenticated: false,
      googleOAuthEnabled: false,
      user: null,
      appliedRegulation: null,
      authMode: "local",
    };
  }

  if (sess.mfaPending && sess.mfaFactorId) {
    applyAuthenticatedScope(null);
    return {
      authenticated: false,
      mfaRequired: true,
      mfaFactorId: sess.mfaFactorId,
      pendingEmail: matched.user.email,
      googleOAuthEnabled: false,
      user: null,
      appliedRegulation: null,
      authMode: "local",
    };
  }

  const verifiedFactors: AuthMfaFactorInfo[] = (matched.mfaFactors ?? [])
    .filter((f) => f.status === "verified")
    .map((f) => ({
      id: f.id,
      friendlyName: f.friendlyName,
      status: f.status,
      createdAt: f.createdAt,
    }));

  applyAuthenticatedScope(matched.user);
  const reg =
    SEED_REGULATIONS.find((r) => r.track === matched.user.selectedTrack) ??
    SEED_REGULATIONS[0]!;
  return {
    authenticated: true,
    aal: verifiedFactors.length > 0 ? "aal2" : "aal1",
    mfaEnabled: verifiedFactors.length > 0,
    mfaFactors: verifiedFactors,
    googleOAuthEnabled: false,
    user: matched.user,
    appliedRegulation: reg,
    authMode: "local",
  };
}

export async function loginWithEmail(input: {
  email: string;
  password: string;
}): Promise<AuthLoginOutcome> {
  const email = input.email.trim().toLowerCase();
  const password = input.password;

  if (await hasPersistentApi()) {
    const result = await postAuthApi<AuthLoginOutcome>({
      action: "login",
      email,
      password,
    });
    applyAuthenticatedScope(result.authenticated ? result.user : null);
    return result;
  }

  const accounts = await ensureLocalAccounts();
  const matched = accounts.find((a) => a.user.email.toLowerCase() === email);
  if (!matched) {
    throw new AuthClientError("Email atau kata sandi tidak sesuai.", 401);
  }
  const actualHash = await sha256Hex(`${matched.salt}:${password}`);
  if (actualHash !== matched.passwordHash) {
    throw new AuthClientError("Email atau kata sandi tidak sesuai.", 401);
  }

  const verifiedFactor = (matched.mfaFactors ?? []).find(
    (f) => f.status === "verified"
  );
  if (verifiedFactor) {
    setLocalSessionState({
      userId: matched.user.id,
      mfaPending: true,
      mfaFactorId: verifiedFactor.id,
    });
    applyAuthenticatedScope(null);
    return {
      authenticated: false,
      mfaRequired: true,
      mfaFactorId: verifiedFactor.id,
      pendingEmail: matched.user.email,
      aal: "aal1",
    };
  }

  setLocalSessionState({ userId: matched.user.id, mfaPending: false });
  applyAuthenticatedScope(matched.user);
  const reg =
    SEED_REGULATIONS.find((r) => r.track === matched.user.selectedTrack) ??
    SEED_REGULATIONS[0]!;
  return {
    authenticated: true,
    mfaRequired: false,
    aal: "aal1",
    mfaEnabled: false,
    user: matched.user,
    appliedRegulation: reg,
  };
}

export async function registerAccount(input: {
  fullName: string;
  username?: string;
  phoneNumber?: string;
  email: string;
  password: string;
  educationLevel?: EducationLevel;
  major?: string;
}): Promise<AuthSuccessResponse> {
  const fullName = input.fullName.trim();
  const username = input.username?.trim().toLowerCase() || undefined;
  const phoneNumber = input.phoneNumber?.trim() || undefined;
  const email = input.email.trim().toLowerCase();
  const password = input.password;

  if (await hasPersistentApi()) {
    const result = await postAuthApi<AuthSuccessResponse>({
      action: "register",
      fullName,
      username,
      phoneNumber,
      email,
      password,
      educationLevel: input.educationLevel,
      major: input.major,
    });
    applyAuthenticatedScope(result.user);
    return result;
  }

  const accounts = await ensureLocalAccounts();
  if (accounts.some((a) => a.user.email.toLowerCase() === email)) {
    throw new AuthClientError(
      "Email sudah terdaftar. Silakan masuk dengan akun Anda.",
      409
    );
  }

  const salt = randomSalt();
  const passwordHash = await sha256Hex(`${salt}:${password}`);
  const user: UserProfileRecord = {
    id: generateLocalUuid(),
    email,
    fullName,
    username: username ?? null,
    phoneNumber: phoneNumber ?? null,
    selectedTrack: "UMUM",
    educationLevel: input.educationLevel ?? null,
    major: input.major?.trim() || null,
    onboardingCompleted: false,
  };
  saveLocalAccounts([
    ...accounts,
    { user, salt, passwordHash, mfaFactors: [] },
  ]);
  setLocalSessionState({ userId: user.id, mfaPending: false });
  applyAuthenticatedScope(user);

  const reg = SEED_REGULATIONS[0]!;
  return {
    authenticated: true,
    mfaRequired: false,
    aal: "aal1",
    mfaEnabled: false,
    user,
    appliedRegulation: reg,
    isNewUser: true,
  };
}

export async function startGoogleOAuthSignIn(
  intendedRedirect?: string
): Promise<void> {
  if (!(await hasPersistentApi())) {
    throw new AuthClientError(
      "Login Google OAuth memerlukan deployment dengan Supabase Auth aktif. Silakan daftar menggunakan alamat Gmail pada formulir di atas.",
      400,
      "PROVIDER_DISABLED"
    );
  }

  const { codeVerifier, codeChallenge } = await createPkceChallenge();
  try {
    window.sessionStorage.setItem(PKCE_VERIFIER_STORAGE_KEY, codeVerifier);
    const safeRedirect = sanitizeRedirectTarget(intendedRedirect);
    if (safeRedirect && safeRedirect !== "/dashboard") {
      window.sessionStorage.setItem(OAUTH_REDIRECT_STORAGE_KEY, safeRedirect);
    } else {
      window.sessionStorage.removeItem(OAUTH_REDIRECT_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }

  const redirectTo = `${window.location.origin}${window.location.pathname}`;
  const res = await postAuthApi<AuthOAuthUrlResponse>({
    action: "oauthGoogleUrl",
    redirectTo,
    codeChallenge,
  });

  if (!res.enabled || !res.url) {
    throw new AuthClientError(
      res.message ||
        "Google OAuth belum diaktifkan di Supabase Auth Dashboard.",
      400,
      "PROVIDER_DISABLED"
    );
  }

  window.location.assign(res.url);
}

export async function consumeGoogleOAuthCallbackIfPresent(): Promise<
  (AuthLoginOutcome & { redirectTo?: string }) | null
> {
  if (typeof window === "undefined") return null;

  const searchParams = new URLSearchParams(window.location.search);
  const authCode = searchParams.get("code");
  const rawHash = window.location.hash;
  const hashTokenMatch = rawHash.match(/access_token=([^&]+)/);
  const hashRefreshMatch = rawHash.match(/refresh_token=([^&]+)/);

  if (!authCode && !hashTokenMatch) {
    return null;
  }

  let codeVerifier = "";
  let savedRedirect = "";
  try {
    codeVerifier =
      window.sessionStorage.getItem(PKCE_VERIFIER_STORAGE_KEY) ?? "";
    window.sessionStorage.removeItem(PKCE_VERIFIER_STORAGE_KEY);
    const rawSavedRedirect =
      window.sessionStorage.getItem(OAUTH_REDIRECT_STORAGE_KEY) ??
      searchParams.get("redirect") ??
      "";
    window.sessionStorage.removeItem(OAUTH_REDIRECT_STORAGE_KEY);
    const candidate = sanitizeRedirectTarget(rawSavedRedirect);
    if (rawSavedRedirect && candidate !== "/dashboard") {
      savedRedirect = candidate;
    } else if (rawSavedRedirect.startsWith("/dashboard")) {
      savedRedirect = "/dashboard";
    }
  } catch {
    // ignore
  }

  // Bersihkan query code / access_token dari address bar sambil mempertahankan ?redirect=
  const cleanPath = window.location.pathname.endsWith("/login")
    ? window.location.pathname
    : `${window.location.pathname.replace(/\/+$/, "")}/login`;
  const cleanSearch = savedRedirect
    ? `?redirect=${encodeURIComponent(savedRedirect)}`
    : "";
  const cleanUrl = `${window.location.origin}${cleanPath}${cleanSearch}`;
  window.history.replaceState(null, "", cleanUrl);

  if (!(await hasPersistentApi())) return null;

  const result = await postAuthApi<AuthLoginOutcome>({
    action: "oauthExchange",
    authCode: authCode ?? undefined,
    codeVerifier: codeVerifier || undefined,
    accessToken: hashTokenMatch ? decodeURIComponent(hashTokenMatch[1]!) : undefined,
    refreshToken: hashRefreshMatch
      ? decodeURIComponent(hashRefreshMatch[1]!)
      : undefined,
  });

  applyAuthenticatedScope(result.authenticated ? result.user : null);
  return {
    ...result,
    ...(savedRedirect ? { redirectTo: savedRedirect } : {}),
  };
}

export async function enrollAuthenticatorTotp(
  friendlyName = "Google Authenticator / Authy"
): Promise<AuthMfaEnrollResponse> {
  if (await hasPersistentApi()) {
    return postAuthApi<AuthMfaEnrollResponse>({
      action: "mfaEnroll",
      friendlyName,
    });
  }

  const sess = getLocalSessionState();
  if (!sess || sess.mfaPending) {
    throw new AuthClientError("Silakan login terlebih dahulu.", 401);
  }
  const accounts = await ensureLocalAccounts();
  const target = accounts.find((a) => a.user.id === sess.userId);
  if (!target) {
    throw new AuthClientError("Akun tidak ditemukan.", 404);
  }

  const factorId = `totp-${generateLocalUuid()}`;
  const secret = generateBase32SecretBrowser(20);
  const uri = buildTotpUriBrowser(target.user.email, secret);
  const qrCode = await renderQrSvgDataUrlBrowser(uri);

  const verifiedOnly = (target.mfaFactors ?? []).filter(
    (f) => f.status === "verified"
  );
  verifiedOnly.push({
    id: factorId,
    friendlyName,
    secret,
    status: "unverified",
    createdAt: new Date().toISOString(),
  });
  target.mfaFactors = verifiedOnly;
  saveLocalAccounts(accounts);

  return {
    factorId,
    friendlyName,
    qrCode,
    secret,
    uri,
  };
}

export async function verifyAuthenticatorOtp(input: {
  factorId: string;
  code: string;
}): Promise<AuthSuccessResponse> {
  const code = input.code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(code)) {
    throw new AuthClientError("Masukkan tepat 6 digit angka OTP Authenticator.", 400);
  }

  if (await hasPersistentApi()) {
    const result = await postAuthApi<AuthSuccessResponse>({
      action: "mfaVerify",
      factorId: input.factorId,
      code,
    });
    applyAuthenticatedScope(result.user);
    return result;
  }

  const sess = getLocalSessionState();
  if (!sess) {
    throw new AuthClientError("Sesi login tidak ditemukan.", 401);
  }
  const accounts = await ensureLocalAccounts();
  const target = accounts.find((a) => a.user.id === sess.userId);
  const factor = (target?.mfaFactors ?? []).find(
    (f) => f.id === input.factorId
  );
  if (!target || !factor) {
    throw new AuthClientError("Faktor Authenticator tidak ditemukan.", 404);
  }

  const valid = await verifyTotpBrowser(factor.secret, code);
  if (!valid) {
    throw new AuthClientError(
      "Kode OTP 6 digit tidak valid atau sudah kedaluwarsa.",
      401
    );
  }

  factor.status = "verified";
  saveLocalAccounts(accounts);
  setLocalSessionState({ userId: target.user.id, mfaPending: false });
  applyAuthenticatedScope(target.user);

  const reg =
    SEED_REGULATIONS.find((r) => r.track === target.user.selectedTrack) ??
    SEED_REGULATIONS[0]!;
  return {
    authenticated: true,
    mfaRequired: false,
    aal: "aal2",
    mfaEnabled: true,
    user: target.user,
    appliedRegulation: reg,
  };
}

export async function unenrollAuthenticatorTotp(
  factorId: string
): Promise<{ ok: true; enabled: false }> {
  if (await hasPersistentApi()) {
    return postAuthApi<{ ok: true; enabled: false }>({
      action: "mfaUnenroll",
      factorId,
    });
  }

  const sess = getLocalSessionState();
  if (!sess || sess.mfaPending) {
    throw new AuthClientError("Sesi login tidak valid.", 401);
  }
  const accounts = await ensureLocalAccounts();
  const target = accounts.find((a) => a.user.id === sess.userId);
  if (!target) {
    throw new AuthClientError("Akun tidak ditemukan.", 404);
  }
  target.mfaFactors = (target.mfaFactors ?? []).filter(
    (f) => f.id !== factorId
  );
  saveLocalAccounts(accounts);
  return { ok: true, enabled: false };
}

export async function requestPasswordResetEmail(
  email: string
): Promise<{ ok: true; message: string }> {
  const normalized = email.trim().toLowerCase();
  if (await hasPersistentApi()) {
    return postAuthApi<{ ok: true; message: string }>({
      action: "forgot",
      email: normalized,
    });
  }

  return {
    ok: true,
    message:
      "Jika email terdaftar pada sesi lokal, silakan daftar ulang dengan email lain atau masuk menggunakan kredensial Anda.",
  };
}

export async function logoutPortal(): Promise<void> {
  if (await hasPersistentApi()) {
    try {
      await postAuthApi({ action: "logout" });
    } catch {
      // Clear local session state even if offline
    }
  }
  setLocalSessionState(null);
  applyAuthenticatedScope(null);
}
