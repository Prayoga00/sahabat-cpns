import { hasPersistentApi } from "@/app/lib/api-client";
import { setActiveScopeUser } from "@/app/lib/auth-scope";
import { resetDrillingClientCacheForTests } from "@/app/lib/drilling-client";
import { useWorkspaceStore } from "@/app/store/workspace-store";
import {
  DEMO_USER_ID,
  SEED_REGULATIONS,
  SEED_USERS,
} from "@/data/seed-data";
import type {
  ApiErrorResponse,
  AuthSessionResponse,
  AuthSuccessResponse,
} from "@/types/api";
import type { EducationLevel, UserProfileRecord } from "@/types/domain";

const LOCAL_ACCOUNTS_KEY = "sahabat_cpns_local_auth_accounts_v1";
const LOCAL_ACTIVE_SESSION_KEY = "sahabat_cpns_local_auth_session_v1";

interface LocalAuthRecord {
  user: UserProfileRecord;
  salt: string;
  passwordHash: string;
}

export class AuthClientError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400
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
  // Safe fallback for non-HTTPS test environments without SubtleCrypto
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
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
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Re-seed below
  }

  const demoUser = structuredClone(SEED_USERS[0]!);
  const demoSalt = "demo-seed-salt-2026";
  const demoHash = await sha256Hex(`${demoSalt}:SahabatCPNS2026!`);
  const seeded: LocalAuthRecord[] = [
    {
      user: demoUser,
      salt: demoSalt,
      passwordHash: demoHash,
    },
  ];
  saveLocalAccounts(seeded);
  return seeded;
}

function saveLocalAccounts(accounts: LocalAuthRecord[]): void {
  try {
    window.localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage errors
  }
}

function getLocalActiveUserId(): string | null {
  try {
    return window.localStorage.getItem(LOCAL_ACTIVE_SESSION_KEY);
  } catch {
    return null;
  }
}

function setLocalActiveUserId(userId: string | null): void {
  try {
    if (userId) {
      window.localStorage.setItem(LOCAL_ACTIVE_SESSION_KEY, userId);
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
    throw new AuthClientError(msg, res.status);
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
      user: null,
      appliedRegulation: null,
      authMode: "supabase",
    };
  }

  const activeId = getLocalActiveUserId();
  if (!activeId) {
    applyAuthenticatedScope(null);
    return {
      authenticated: false,
      user: null,
      appliedRegulation: null,
      authMode: "local",
    };
  }

  const accounts = await ensureLocalAccounts();
  const matched = accounts.find((a) => a.user.id === activeId);
  if (!matched) {
    setLocalActiveUserId(null);
    applyAuthenticatedScope(null);
    return {
      authenticated: false,
      user: null,
      appliedRegulation: null,
      authMode: "local",
    };
  }

  applyAuthenticatedScope(matched.user);
  const reg =
    SEED_REGULATIONS.find((r) => r.track === matched.user.selectedTrack) ??
    SEED_REGULATIONS[0]!;
  return {
    authenticated: true,
    user: matched.user,
    appliedRegulation: reg,
    authMode: "local",
  };
}

export async function loginWithEmail(input: {
  email: string;
  password: string;
}): Promise<AuthSuccessResponse> {
  const email = input.email.trim().toLowerCase();
  const password = input.password;

  if (await hasPersistentApi()) {
    const result = await postAuthApi<AuthSuccessResponse>({
      action: "login",
      email,
      password,
    });
    applyAuthenticatedScope(result.user);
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

  setLocalActiveUserId(matched.user.id);
  applyAuthenticatedScope(matched.user);
  const reg =
    SEED_REGULATIONS.find((r) => r.track === matched.user.selectedTrack) ??
    SEED_REGULATIONS[0]!;
  return {
    authenticated: true,
    user: matched.user,
    appliedRegulation: reg,
  };
}

export async function registerAccount(input: {
  fullName: string;
  email: string;
  password: string;
  educationLevel?: EducationLevel;
  major?: string;
}): Promise<AuthSuccessResponse> {
  const fullName = input.fullName.trim();
  const email = input.email.trim().toLowerCase();
  const password = input.password;

  if (await hasPersistentApi()) {
    const result = await postAuthApi<AuthSuccessResponse>({
      action: "register",
      fullName,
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
    selectedTrack: "UMUM",
    educationLevel: input.educationLevel ?? null,
    major: input.major?.trim() || null,
    onboardingCompleted: false,
  };
  saveLocalAccounts([...accounts, { user, salt, passwordHash }]);
  setLocalActiveUserId(user.id);
  applyAuthenticatedScope(user);

  const reg = SEED_REGULATIONS[0]!;
  return {
    authenticated: true,
    user,
    appliedRegulation: reg,
    isNewUser: true,
  };
}

export async function loginDemoAccount(): Promise<AuthSuccessResponse> {
  if (await hasPersistentApi()) {
    const result = await postAuthApi<AuthSuccessResponse>({
      action: "demo",
    });
    applyAuthenticatedScope(result.user);
    return result;
  }

  const accounts = await ensureLocalAccounts();
  const demo =
    accounts.find((a) => a.user.id === DEMO_USER_ID)?.user ??
    structuredClone(SEED_USERS[0]!);
  setLocalActiveUserId(demo.id);
  applyAuthenticatedScope(demo);
  const reg =
    SEED_REGULATIONS.find((r) => r.track === demo.selectedTrack) ??
    SEED_REGULATIONS[0]!;
  return {
    authenticated: true,
    user: demo,
    appliedRegulation: reg,
  };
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
      "Jika email terdaftar pada sesi lokal, silakan daftar akun baru atau gunakan Akun Demo untuk masuk portal.",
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
  setLocalActiveUserId(null);
  applyAuthenticatedScope(null);
}
