import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

type AnyRecord = Record<string, unknown>;

function getServiceKey(): string {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  const secretJson = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (secretJson) {
    try {
      const parsed = JSON.parse(secretJson) as Record<string, string>;
      if (parsed.default) return parsed.default;
      const first = Object.values(parsed)[0];
      if (first) return first;
    } catch {
      // ignore parse failure
    }
  }
  throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEYS");
}

function createAdminClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL");
  if (!url) throw new Error("Missing SUPABASE_URL");
  return createClient(url, getServiceKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function createAuthVerifyClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL");
  if (!url) throw new Error("Missing SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_ANON_KEY") ?? getServiceKey();
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getSupabaseAuthBase(): { url: string; apiKey: string } {
  const url = Deno.env.get("SUPABASE_URL");
  if (!url) throw new Error("Missing SUPABASE_URL");
  const apiKey = Deno.env.get("SUPABASE_ANON_KEY") ?? getServiceKey();
  return { url: url.replace(/\/+$/, ""), apiKey };
}

async function fetchAuthSettings(): Promise<{ googleOAuthEnabled: boolean }> {
  try {
    const { url, apiKey } = getSupabaseAuthBase();
    const res = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: apiKey },
    });
    if (!res.ok) return { googleOAuthEnabled: false };
    const data = (await res.json()) as { external?: Record<string, boolean> };
    return { googleOAuthEnabled: Boolean(data?.external?.google) };
  } catch {
    return { googleOAuthEnabled: false };
  }
}

async function refreshUserTokensIfNeeded(
  accessToken: string,
  refreshToken: string
): Promise<{ accessToken: string; refreshToken: string } | null> {
  const { url, apiKey } = getSupabaseAuthBase();
  if (accessToken) {
    const userRes = await fetch(`${url}/auth/v1/user`, {
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });
    if (userRes.ok) {
      return { accessToken, refreshToken };
    }
  }
  if (!refreshToken) return null;

  const refRes = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: {
      apikey: apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if (!refRes.ok) return null;
  const refJson = (await refRes.json()) as {
    access_token?: string;
    refresh_token?: string;
  };
  if (!refJson.access_token) return null;
  return {
    accessToken: refJson.access_token,
    refreshToken: refJson.refresh_token ?? refreshToken,
  };
}

async function listVerifiedTotpFactors(
  supabase: SupabaseClient,
  userId: string
): Promise<Array<{ id: string; friendlyName: string; status: "verified" | "unverified"; createdAt: string }>> {
  const { data, error } = await supabase.auth.admin.mfa.listFactors({ userId });
  if (error || !data?.factors) return [];
  return data.factors
    .filter((f) => f.factor_type === "totp")
    .map((f) => ({
      id: f.id,
      friendlyName: f.friendly_name || "Authenticator App",
      status: f.status === "verified" ? ("verified" as const) : ("unverified" as const),
      createdAt: f.created_at,
    }));
}

async function ensurePublicUserProfile(
  supabase: SupabaseClient,
  authUser: {
    id: string;
    email?: string;
    user_metadata?: AnyRecord;
    app_metadata?: AnyRecord;
  },
  provider = "email"
): Promise<AnyRecord> {
  const { data: existingProfile, error: profErr } = await supabase
    .from("users")
    .select("*")
    .eq("id", authUser.id)
    .maybeSingle();
  if (profErr) throw profErr;
  if (existingProfile) return existingProfile;

  const email = (authUser.email ?? "").trim().toLowerCase();
  const metaName =
    typeof authUser.user_metadata?.full_name === "string" &&
    authUser.user_metadata.full_name.trim()
      ? authUser.user_metadata.full_name.trim()
      : typeof authUser.user_metadata?.name === "string" &&
          authUser.user_metadata.name.trim()
        ? authUser.user_metadata.name.trim()
        : email.split("@")[0] || "Peserta CPNS";

  const avatarUrl =
    typeof authUser.user_metadata?.avatar_url === "string"
      ? authUser.user_metadata.avatar_url
      : null;

  const { data: createdProfile, error: createProfErr } = await supabase
    .from("users")
    .upsert(
      {
        id: authUser.id,
        email,
        full_name: metaName,
        avatar_url: avatarUrl,
        auth_provider: provider,
        selected_track: "UMUM",
        onboarding_completed: false,
      },
      { onConflict: "id" }
    )
    .select("*")
    .single();
  if (createProfErr) throw createProfErr;
  return createdProfile;
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

async function fetchAllPages<T>(
  runPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>
): Promise<T[]> {
  const PAGE = 1000;
  const all: T[] = [];
  let from = 0;
  while (true) {
    const { data, error } = await runPage(from, from + PAGE - 1);
    if (error) throw error;
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length < PAGE) break;
    from += PAGE;
  }
  return all;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const body = (await req.json()) as { action?: string; payload?: AnyRecord };
    const action = body.action ?? "";
    const payload = body.payload ?? {};
    const supabase = createAdminClient();

    if (action === "health") {
      const [{ count: questionCount, error: qErr }, { count: packageCount, error: pErr }] =
        await Promise.all([
          supabase.from("questions").select("id", { count: "exact", head: true }),
          supabase.from("exam_packages").select("id", { count: "exact", head: true }),
        ]);
      if (qErr) throw qErr;
      if (pErr) throw pErr;
      return jsonResponse({
        ok: true,
        mode: "supabase",
        questionCount: questionCount ?? 0,
        packageCount: packageCount ?? 0,
      });
    }

    if (action === "getRegulations") {
      const fiscalYear = Number(payload.fiscalYear ?? 2026);
      const { data, error } = await supabase
        .from("exam_regulations")
        .select("*")
        .eq("fiscal_year", fiscalYear)
        .eq("is_active", true)
        .order("track", { ascending: true });
      if (error) throw error;
      return jsonResponse({ data: data ?? [] });
    }

    if (action === "getUserById") {
      const userId = String(payload.userId ?? "");
      const { data, error } = await supabase
        .from("users")
        .select("*")
        .eq("id", userId)
        .maybeSingle();
      if (error) throw error;
      return jsonResponse({ data });
    }

    if (action === "authRegister") {
      const email = String(payload.email ?? "").trim().toLowerCase();
      const fullName = String(payload.fullName ?? "").trim();
      const username =
        typeof payload.username === "string" && payload.username.trim()
          ? payload.username.trim().toLowerCase()
          : null;
      const phoneNumber =
        typeof payload.phoneNumber === "string" && payload.phoneNumber.trim()
          ? payload.phoneNumber.trim()
          : null;
      const password = String(payload.password ?? "");
      const educationLevel = payload.educationLevel
        ? String(payload.educationLevel)
        : null;
      const major =
        typeof payload.major === "string" && payload.major.trim()
          ? payload.major.trim()
          : null;

      if (!email || !email.includes("@") || fullName.length < 2 || password.length < 8) {
        return jsonResponse(
          { error: "Data pendaftaran tidak valid", code: "VALIDATION_ERROR" },
          400
        );
      }

      const { data: createdAuth, error: createErr } =
        await supabase.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: {
            full_name: fullName,
            ...(username ? { username } : {}),
            ...(phoneNumber ? { phone_number: phoneNumber } : {}),
          },
        });

      if (createErr || !createdAuth?.user) {
        const msg = (createErr?.message ?? "").toLowerCase();
        if (
          msg.includes("already") ||
          msg.includes("registered") ||
          msg.includes("duplicate")
        ) {
          return jsonResponse(
            {
              error: "Email sudah terdaftar. Silakan masuk dengan akun Anda.",
              code: "EMAIL_ALREADY_EXISTS",
            },
            409
          );
        }
        return jsonResponse(
          {
            error: createErr?.message ?? "Gagal mendaftarkan akun baru",
            code: "VALIDATION_ERROR",
          },
          400
        );
      }

      const { data: profileRow, error: profileErr } = await supabase
        .from("users")
        .upsert(
          {
            id: createdAuth.user.id,
            email,
            full_name: fullName,
            auth_provider: "email",
            selected_track: "UMUM",
            education_level: educationLevel,
            major,
            onboarding_completed: false,
          },
          { onConflict: "id" }
        )
        .select("*")
        .single();

      if (profileErr) {
        await supabase.auth.admin.deleteUser(createdAuth.user.id);
        if (profileErr.code === "23505") {
          return jsonResponse(
            {
              error: "Email sudah terdaftar. Silakan masuk dengan akun Anda.",
              code: "EMAIL_ALREADY_EXISTS",
            },
            409
          );
        }
        throw profileErr;
      }

      const authClient = createAuthVerifyClient();
      const { data: signedSession } = await authClient.auth.signInWithPassword({
        email,
        password,
      });

      return jsonResponse({
        data: {
          user: profileRow,
          accessToken: signedSession?.session?.access_token ?? "",
          refreshToken: signedSession?.session?.refresh_token ?? "",
          mfaRequired: false,
          mfaFactorId: null,
          aal: "aal1",
        },
      });
    }

    if (action === "authLogin") {
      const email = String(payload.email ?? "").trim().toLowerCase();
      const password = String(payload.password ?? "");
      if (!email || !password) {
        return jsonResponse(
          { error: "Email dan kata sandi wajib diisi.", code: "VALIDATION_ERROR" },
          400
        );
      }

      const authClient = createAuthVerifyClient();
      const { data: authData, error: authErr } =
        await authClient.auth.signInWithPassword({ email, password });

      if (authErr || !authData?.user) {
        return jsonResponse(
          {
            error: "Email atau kata sandi tidak sesuai.",
            code: "INVALID_CREDENTIALS",
          },
          401
        );
      }

      const profileRow = await ensurePublicUserProfile(supabase, authData.user, "email");
      const factors = await listVerifiedTotpFactors(supabase, authData.user.id);
      const verifiedTotp = factors.find((f) => f.status === "verified");

      return jsonResponse({
        data: {
          user: profileRow,
          accessToken: authData.session?.access_token ?? "",
          refreshToken: authData.session?.refresh_token ?? "",
          mfaRequired: Boolean(verifiedTotp),
          mfaFactorId: verifiedTotp?.id ?? null,
          aal: "aal1",
        },
      });
    }

    if (action === "authCapabilities") {
      const settings = await fetchAuthSettings();
      return jsonResponse({
        data: {
          googleOAuthEnabled: settings.googleOAuthEnabled,
          mfaTotpEnabled: true,
        },
      });
    }

    if (action === "authOAuthGoogleUrl") {
      const redirectTo = String(payload.redirectTo ?? "").trim();
      const codeChallenge = String(payload.codeChallenge ?? "").trim();
      const settings = await fetchAuthSettings();
      if (!settings.googleOAuthEnabled) {
        return jsonResponse(
          {
            error:
              "Google OAuth belum diaktifkan di Supabase Dashboard (Authentication -> Sign In / Providers -> Google). Aktifkan Client ID & Client Secret Google terlebih dahulu.",
            code: "PROVIDER_DISABLED",
          },
          400
        );
      }
      if (!redirectTo || !codeChallenge) {
        return jsonResponse(
          { error: "Parameter OAuth Google tidak lengkap.", code: "VALIDATION_ERROR" },
          400
        );
      }
      const { url } = getSupabaseAuthBase();
      const params = new URLSearchParams({
        provider: "google",
        redirect_to: redirectTo,
        code_challenge: codeChallenge,
        code_challenge_method: "s256",
      });
      return jsonResponse({
        data: {
          enabled: true,
          url: `${url}/auth/v1/authorize?${params.toString()}`,
        },
      });
    }

    if (action === "authOAuthExchange") {
      const authCode = typeof payload.authCode === "string" ? payload.authCode.trim() : "";
      const codeVerifier =
        typeof payload.codeVerifier === "string" ? payload.codeVerifier.trim() : "";
      const directAccessToken =
        typeof payload.accessToken === "string" ? payload.accessToken.trim() : "";
      const directRefreshToken =
        typeof payload.refreshToken === "string" ? payload.refreshToken.trim() : "";

      const { url, apiKey } = getSupabaseAuthBase();
      let accessToken = directAccessToken;
      let refreshToken = directRefreshToken;
      let authUser: { id: string; email?: string; user_metadata?: AnyRecord } | null = null;

      if (authCode && codeVerifier) {
        const tokenRes = await fetch(`${url}/auth/v1/token?grant_type=pkce`, {
          method: "POST",
          headers: {
            apikey: apiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            auth_code: authCode,
            code_verifier: codeVerifier,
          }),
        });
        if (!tokenRes.ok) {
          return jsonResponse(
            {
              error: "Gagal menukar kode OAuth Google. Silakan ulangi masuk dengan Google.",
              code: "INVALID_CREDENTIALS",
            },
            401
          );
        }
        const tokenData = (await tokenRes.json()) as {
          access_token?: string;
          refresh_token?: string;
          user?: { id: string; email?: string; user_metadata?: AnyRecord };
        };
        accessToken = tokenData.access_token ?? "";
        refreshToken = tokenData.refresh_token ?? "";
        authUser = tokenData.user ?? null;
      }

      if (!authUser && accessToken) {
        const { data: userData, error: userErr } = await supabase.auth.getUser(accessToken);
        if (!userErr && userData?.user) {
          authUser = userData.user as { id: string; email?: string; user_metadata?: AnyRecord };
        }
      }

      if (!authUser || !accessToken) {
        return jsonResponse(
          { error: "Sesi OAuth Google tidak valid atau sudah kedaluwarsa.", code: "INVALID_CREDENTIALS" },
          401
        );
      }

      const profileRow = await ensurePublicUserProfile(supabase, authUser, "google");
      const factors = await listVerifiedTotpFactors(supabase, authUser.id);
      const verifiedTotp = factors.find((f) => f.status === "verified");

      return jsonResponse({
        data: {
          user: profileRow,
          accessToken,
          refreshToken,
          mfaRequired: Boolean(verifiedTotp),
          mfaFactorId: verifiedTotp?.id ?? null,
          aal: "aal1",
        },
      });
    }

    if (action === "mfaListStatus") {
      const userId = String(payload.userId ?? "").trim();
      const factors = await listVerifiedTotpFactors(supabase, userId);
      const verified = factors.filter((f) => f.status === "verified");
      return jsonResponse({
        data: {
          enabled: verified.length > 0,
          factors: verified,
        },
      });
    }

    if (action === "mfaEnroll") {
      const rawAt = String(payload.accessToken ?? "");
      const rawRt = String(payload.refreshToken ?? "");
      const friendlyName =
        typeof payload.friendlyName === "string" && payload.friendlyName.trim()
          ? payload.friendlyName.trim()
          : "Sahabat CPNS Authenticator";

      const tokens = await refreshUserTokensIfNeeded(rawAt, rawRt);
      if (!tokens) {
        return jsonResponse(
          { error: "Sesi autentikasi Supabase telah kedaluwarsa. Silakan masuk ulang.", code: "INVALID_CREDENTIALS" },
          401
        );
      }

      const { url, apiKey } = getSupabaseAuthBase();
      // Bersihkan factor TOTP unverified lama bila ada agar tidak menumpuk
      const userRes = await fetch(`${url}/auth/v1/user`, {
        headers: { apikey: apiKey, Authorization: `Bearer ${tokens.accessToken}` },
      });
      if (userRes.ok) {
        const userJson = (await userRes.json()) as {
          factors?: Array<{ id: string; factor_type: string; status: string }>;
        };
        for (const f of userJson.factors ?? []) {
          if (f.factor_type === "totp" && f.status === "unverified") {
            await fetch(`${url}/auth/v1/factors/${encodeURIComponent(f.id)}`, {
              method: "DELETE",
              headers: {
                apikey: apiKey,
                Authorization: `Bearer ${tokens.accessToken}`,
              },
            });
          }
        }
      }

      const enrollRes = await fetch(`${url}/auth/v1/factors`, {
        method: "POST",
        headers: {
          apikey: apiKey,
          Authorization: `Bearer ${tokens.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          factor_type: "totp",
          friendly_name: friendlyName,
          issuer: "Sahabat CPNS",
        }),
      });
      const enrollJson = (await enrollRes.json()) as {
        id?: string;
        friendly_name?: string;
        totp?: { qr_code?: string; secret?: string; uri?: string };
        msg?: string;
        message?: string;
      };
      if (!enrollRes.ok || !enrollJson.id || !enrollJson.totp) {
        return jsonResponse(
          {
            error: enrollJson.msg || enrollJson.message || "Gagal menyiapkan QR Authenticator 2FA.",
            code: "VALIDATION_ERROR",
          },
          400
        );
      }

      return jsonResponse({
        data: {
          factorId: enrollJson.id,
          friendlyName: enrollJson.friendly_name ?? friendlyName,
          qrCode: enrollJson.totp.qr_code ?? "",
          secret: enrollJson.totp.secret ?? "",
          uri: enrollJson.totp.uri ?? "",
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        },
      });
    }

    if (action === "mfaVerify") {
      const rawAt = String(payload.accessToken ?? "");
      const rawRt = String(payload.refreshToken ?? "");
      const factorId = String(payload.factorId ?? "").trim();
      const code = String(payload.code ?? "").replace(/\s+/g, "");

      if (!factorId || !/^\d{6}$/.test(code)) {
        return jsonResponse(
          { error: "Masukkan tepat 6 digit kode Authenticator.", code: "VALIDATION_ERROR" },
          400
        );
      }

      const tokens = await refreshUserTokensIfNeeded(rawAt, rawRt);
      if (!tokens) {
        return jsonResponse(
          { error: "Sesi autentikasi kedaluwarsa. Silakan login kembali.", code: "INVALID_CREDENTIALS" },
          401
        );
      }

      const { url, apiKey } = getSupabaseAuthBase();
      const challengeRes = await fetch(
        `${url}/auth/v1/factors/${encodeURIComponent(factorId)}/challenge`,
        {
          method: "POST",
          headers: {
            apikey: apiKey,
            Authorization: `Bearer ${tokens.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({}),
        }
      );
      const challengeJson = (await challengeRes.json()) as {
        id?: string;
        msg?: string;
        message?: string;
      };
      if (!challengeRes.ok || !challengeJson.id) {
        return jsonResponse(
          {
            error: challengeJson.msg || challengeJson.message || "Gagal membuat tantangan OTP.",
            code: "VALIDATION_ERROR",
          },
          400
        );
      }

      const verifyRes = await fetch(
        `${url}/auth/v1/factors/${encodeURIComponent(factorId)}/verify`,
        {
          method: "POST",
          headers: {
            apikey: apiKey,
            Authorization: `Bearer ${tokens.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            challenge_id: challengeJson.id,
            code,
          }),
        }
      );
      const verifyJson = (await verifyRes.json()) as {
        access_token?: string;
        refresh_token?: string;
        user?: { id: string; email?: string; user_metadata?: AnyRecord };
        msg?: string;
        message?: string;
      };

      if (!verifyRes.ok || !verifyJson.access_token || !verifyJson.user) {
        return jsonResponse(
          {
            error: "Kode OTP 6 digit tidak valid atau sudah kedaluwarsa.",
            code: "INVALID_OTP",
          },
          401
        );
      }

      const profileRow = await ensurePublicUserProfile(supabase, verifyJson.user, "email");
      return jsonResponse({
        data: {
          verified: true,
          user: profileRow,
          accessToken: verifyJson.access_token,
          refreshToken: verifyJson.refresh_token ?? tokens.refreshToken,
          aal: "aal2",
        },
      });
    }

    if (action === "mfaUnenroll") {
      const userId = String(payload.userId ?? "").trim();
      const factorId = String(payload.factorId ?? "").trim();
      if (!userId || !factorId) {
        return jsonResponse(
          { error: "Parameter factorId wajib disertakan.", code: "VALIDATION_ERROR" },
          400
        );
      }
      const existing = await listVerifiedTotpFactors(supabase, userId);
      if (!existing.some((f) => f.id === factorId)) {
        return jsonResponse(
          { error: "Faktor Authenticator tidak ditemukan pada akun ini.", code: "NOT_FOUND" },
          404
        );
      }
      const { error } = await supabase.auth.admin.mfa.deleteFactor({
        id: factorId,
        userId,
      });
      if (error) {
        return jsonResponse(
          { error: error.message || "Gagal menonaktifkan Authenticator.", code: "VALIDATION_ERROR" },
          400
        );
      }
      return jsonResponse({ data: { removed: true } });
    }

    if (action === "authForgotPassword") {
      const email = String(payload.email ?? "").trim().toLowerCase();
      if (!email || !email.includes("@")) {
        return jsonResponse(
          { error: "Masukkan alamat email yang valid.", code: "VALIDATION_ERROR" },
          400
        );
      }
      const authClient = createAuthVerifyClient();
      const redirectTo =
        typeof payload.redirectTo === "string" && payload.redirectTo.trim()
          ? payload.redirectTo.trim()
          : undefined;
      await authClient.auth.resetPasswordForEmail(
        email,
        redirectTo ? { redirectTo } : undefined
      );
      return jsonResponse({ data: { accepted: true } });
    }

    if (action === "updateUserTrack") {
      const userId = String(payload.userId ?? "");
      const track = String(payload.track ?? "");
      const updatePatch: AnyRecord = {
        selected_track: track,
        onboarding_completed: true,
      };
      if (payload.educationLevel !== undefined) {
        updatePatch.education_level = payload.educationLevel;
      }
      if (payload.major !== undefined) {
        updatePatch.major = payload.major;
      }
      const { data, error } = await supabase
        .from("users")
        .update(updatePatch)
        .eq("id", userId)
        .select("*")
        .single();
      if (error) throw error;
      return jsonResponse({ data });
    }

    if (action === "listPublishedPackages") {
      const [{ data: packages, error: pkgErr }, pkgRefs] = await Promise.all([
        supabase
          .from("exam_packages")
          .select("*")
          .eq("is_published", true)
          .order("part_number", { ascending: true, nullsFirst: false })
          .order("code", { ascending: true }),
        fetchAllPages((from, to) =>
          supabase
            .from("exam_package_questions")
            .select("package_id, question_id, question_number")
            .order("package_id", { ascending: true })
            .order("question_number", { ascending: true })
            .range(from, to)
        ),
      ]);
      if (pkgErr) throw pkgErr;
      return jsonResponse({ data: { packages: packages ?? [], packageQuestions: pkgRefs } });
    }

    if (action === "getPackageById") {
      const packageId = String(payload.packageId ?? "");
      const [{ data: pkg, error: pkgErr }, { data: refs, error: refErr }] =
        await Promise.all([
          supabase.from("exam_packages").select("*").eq("id", packageId).maybeSingle(),
          supabase
            .from("exam_package_questions")
            .select("package_id, question_id, question_number")
            .eq("package_id", packageId)
            .order("question_number", { ascending: true }),
        ]);
      if (pkgErr) throw pkgErr;
      if (refErr) throw refErr;
      return jsonResponse({ data: { package: pkg, packageQuestions: refs ?? [] } });
    }

    if (action === "getTopicsAndMaterials") {
      const [{ data: topics, error: tErr }, { data: materials, error: mErr }] =
        await Promise.all([
          supabase
            .from("learning_topics")
            .select("*")
            .order("sort_order", { ascending: true }),
          supabase
            .from("learning_materials")
            .select("*")
            .eq("is_published", true)
            .order("sort_order", { ascending: true }),
        ]);
      if (tErr) throw tErr;
      if (mErr) throw mErr;
      return jsonResponse({ data: { topics: topics ?? [], materials: materials ?? [] } });
    }

    if (action === "listQuestionsByIds") {
      const ids = Array.isArray(payload.questionIds)
        ? (payload.questionIds as string[])
        : [];
      if (ids.length === 0) return jsonResponse({ data: [] });

      const { data: topics, error: tErr } = await supabase
        .from("learning_topics")
        .select("id, slug, name");
      if (tErr) throw tErr;
      const topicMap = new Map(
        (topics ?? []).map((t) => [t.id as string, t as { id: string; slug: string; name: string }])
      );

      const questions: AnyRecord[] = [];
      for (const batch of chunkArray(ids, 150)) {
        const [{ data: qRows, error: qErr }, { data: optRows, error: oErr }] =
          await Promise.all([
            supabase.from("questions").select("*").in("id", batch),
            supabase
              .from("question_options")
              .select("*")
              .in("question_id", batch)
              .order("option_key", { ascending: true }),
          ]);
        if (qErr) throw qErr;
        if (oErr) throw oErr;

        const optsByQ = new Map<string, AnyRecord[]>();
        for (const o of optRows ?? []) {
          const qId = String(o.question_id);
          const list = optsByQ.get(qId) ?? [];
          list.push(o);
          optsByQ.set(qId, list);
        }

        for (const q of qRows ?? []) {
          const topic = topicMap.get(String(q.topic_id));
          questions.push({
            ...q,
            topic_slug: topic?.slug ?? "",
            topic_name: topic?.name ?? "",
            options: optsByQ.get(String(q.id)) ?? [],
          });
        }
      }

      return jsonResponse({ data: questions });
    }

    if (action === "listMiniQuizQuestions") {
      const topicId = String(payload.topicId ?? "");
      let { data: qRows, error: qErr } = await supabase
        .from("questions")
        .select("*")
        .eq("topic_id", topicId)
        .eq("is_active", true)
        .eq("is_mini_quiz_only", true)
        .order("difficulty", { ascending: true })
        .limit(5);
      if (qErr) throw qErr;

      if (!qRows || qRows.length === 0) {
        const fallback = await supabase
          .from("questions")
          .select("*")
          .eq("topic_id", topicId)
          .eq("is_active", true)
          .order("difficulty", { ascending: true })
          .limit(5);
        if (fallback.error) throw fallback.error;
        qRows = fallback.data ?? [];
      }

      if (qRows.length === 0) return jsonResponse({ data: [] });

      const qIds = qRows.map((q) => String(q.id));
      const [{ data: topic }, { data: optRows, error: oErr }] = await Promise.all([
        supabase.from("learning_topics").select("id, slug, name").eq("id", topicId).maybeSingle(),
        supabase
          .from("question_options")
          .select("*")
          .in("question_id", qIds)
          .order("option_key", { ascending: true }),
      ]);
      if (oErr) throw oErr;

      const optsByQ = new Map<string, AnyRecord[]>();
      for (const o of optRows ?? []) {
        const qId = String(o.question_id);
        const list = optsByQ.get(qId) ?? [];
        list.push(o);
        optsByQ.set(qId, list);
      }

      return jsonResponse({
        data: qRows.map((q) => ({
          ...q,
          topic_slug: topic?.slug ?? "",
          topic_name: topic?.name ?? "",
          options: optsByQ.get(String(q.id)) ?? [],
        })),
      });
    }

    if (action === "listTopicQuestionCounts") {
      const [{ data: topics, error: tErr }, rows] = await Promise.all([
        supabase
          .from("learning_topics")
          .select("id, slug, name, category, sort_order")
          .order("sort_order", { ascending: true }),
        fetchAllPages((from, to) =>
          supabase
            .from("questions")
            .select("topic_id")
            .eq("is_active", true)
            .range(from, to)
        ),
      ]);
      if (tErr) throw tErr;

      const countsByTopicId: Record<string, number> = {};
      for (const row of rows) {
        const tid = String(row.topic_id);
        countsByTopicId[tid] = (countsByTopicId[tid] ?? 0) + 1;
      }

      return jsonResponse({
        data: {
          topics: topics ?? [],
          countsByTopicId,
        },
      });
    }

    if (action === "listDrillingPoolMeta") {
      const topicIds = Array.isArray(payload.topicIds)
        ? (payload.topicIds as string[])
        : [];
      if (topicIds.length === 0) return jsonResponse({ data: [] });

      const rows = await fetchAllPages((from, to) =>
        supabase
          .from("questions")
          .select("id, topic_id, category, sub_topic_tag, difficulty")
          .eq("is_active", true)
          .in("topic_id", topicIds)
          .order("id", { ascending: true })
          .range(from, to)
      );
      return jsonResponse({ data: rows });
    }

    if (action === "listAttemptsByUser") {
      const userId = String(payload.userId ?? "");
      const { data, error } = await supabase
        .from("exam_attempts")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return jsonResponse({ data: data ?? [] });
    }

    if (action === "getAttemptById") {
      const attemptId = String(payload.attemptId ?? "");
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          attemptId
        )
      ) {
        return jsonResponse({ data: null });
      }
      const { data, error } = await supabase
        .from("exam_attempts")
        .select("*")
        .eq("id", attemptId)
        .maybeSingle();
      if (error) throw error;
      return jsonResponse({ data });
    }

    if (action === "findActiveAttempt") {
      const userId = String(payload.userId ?? "");
      const packageId = String(payload.packageId ?? "");
      const { data, error } = await supabase
        .from("exam_attempts")
        .select("*")
        .eq("user_id", userId)
        .eq("package_id", packageId)
        .eq("status", "IN_PROGRESS")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return jsonResponse({ data });
    }

    if (action === "createAttempt") {
      const row = {
        user_id: payload.userId,
        package_id: payload.packageId,
        regulation_id: payload.regulationId,
        applied_track: payload.appliedTrack,
        status: "IN_PROGRESS",
        duration_minutes: payload.durationMinutes,
        started_at: payload.startedAt,
        server_end_time: payload.serverEndTime,
      };
      const { data, error } = await supabase
        .from("exam_attempts")
        .insert(row)
        .select("*")
        .single();
      if (error) throw error;
      return jsonResponse({ data });
    }

    if (action === "listDraftAnswers") {
      const attemptId = String(payload.attemptId ?? "");
      const { data, error } = await supabase
        .from("exam_draft_answers")
        .select("*")
        .eq("attempt_id", attemptId)
        .order("question_number", { ascending: true });
      if (error) throw error;
      return jsonResponse({ data: data ?? [] });
    }

    if (action === "upsertDraftAnswer") {
      const row = {
        attempt_id: payload.attemptId,
        question_id: payload.questionId,
        question_number: payload.questionNumber,
        selected_option: payload.option ?? null,
        is_doubtful: Boolean(payload.isDoubtful),
        time_spent_sec: Math.max(0, Math.round(Number(payload.timeSpentSec ?? 0))),
        updated_at: payload.updatedAt ?? new Date().toISOString(),
      };
      const { error } = await supabase
        .from("exam_draft_answers")
        .upsert(row, { onConflict: "attempt_id,question_id" });
      if (error) throw error;
      return jsonResponse({ ok: true });
    }

    if (action === "completeAttempt") {
      const attemptId = String(payload.attemptId ?? "");
      const { data: updated, error: updErr } = await supabase
        .from("exam_attempts")
        .update({
          status: "SUBMITTED",
          submitted_at: payload.submittedAt,
          score_twk: payload.scoreTwk,
          score_tiu: payload.scoreTiu,
          score_tkp: payload.scoreTkp,
          total_score: payload.totalScore,
          is_passed_twk: Boolean(payload.isPassedTwk),
          is_passed_tiu: Boolean(payload.isPassedTiu),
          is_passed_tkp: Boolean(payload.isPassedTkp),
          is_passed_pg: Boolean(payload.isPassedPg),
          answered_count: payload.answeredCount,
          total_time_spent_sec: payload.totalTimeSpentSec,
        })
        .eq("id", attemptId)
        .eq("status", "IN_PROGRESS")
        .select("*")
        .maybeSingle();
      if (updErr) throw updErr;
      if (!updated) {
        return jsonResponse({ error: "Attempt already submitted or not found", code: "CONFLICT" }, 409);
      }

      const gradedAnswers = (payload.gradedAnswers as AnyRecord[]) ?? [];
      const { error: delAnsErr } = await supabase
        .from("attempt_answers")
        .delete()
        .eq("attempt_id", attemptId);
      if (delAnsErr) throw delAnsErr;

      if (gradedAnswers.length > 0) {
        const answerRows = gradedAnswers.map((a) => ({
          attempt_id: attemptId,
          question_id: a.questionId,
          question_number: a.questionNumber,
          selected_option: a.selectedOption ?? null,
          is_doubtful: Boolean(a.isDoubtful),
          time_spent_sec: Math.max(0, Math.round(Number(a.timeSpentSec ?? 0))),
          awarded_score: a.awardedScore,
          is_correct: a.isCorrect ?? null,
          last_synced_at: payload.submittedAt,
        }));
        const { error: insErr } = await supabase
          .from("attempt_answers")
          .insert(answerRows);
        if (insErr) throw insErr;
      }

      await supabase.from("exam_draft_answers").delete().eq("attempt_id", attemptId);
      return jsonResponse({ data: updated });
    }

    if (action === "listAnswersByAttempt") {
      const attemptId = String(payload.attemptId ?? "");
      const { data, error } = await supabase
        .from("attempt_answers")
        .select("*")
        .eq("attempt_id", attemptId)
        .order("question_number", { ascending: true });
      if (error) throw error;
      return jsonResponse({ data: data ?? [] });
    }

    if (action === "listFormations") {
      const { data, error } = await supabase
        .from("formations")
        .select("*")
        .eq("is_active", true)
        .eq("fiscal_year", 2026)
        .order("tightening_ratio", { ascending: false });
      if (error) throw error;
      return jsonResponse({ data: data ?? [] });
    }

    if (action === "listPinnedFormations") {
      const userId = String(payload.userId ?? "");
      const { data, error } = await supabase
        .from("user_pinned_formations")
        .select("id, user_id, formation_id, is_primary, slot_order, created_at, formations(*)")
        .eq("user_id", userId)
        .order("slot_order", { ascending: true });
      if (error) throw error;
      return jsonResponse({ data: data ?? [] });
    }

    if (action === "replacePinnedFormations") {
      const userId = String(payload.userId ?? "");
      const pins = (payload.pins as AnyRecord[]) ?? [];
      const { error: delErr } = await supabase
        .from("user_pinned_formations")
        .delete()
        .eq("user_id", userId);
      if (delErr) throw delErr;

      if (pins.length > 0) {
        const { error: insErr } = await supabase
          .from("user_pinned_formations")
          .insert(
            pins.map((p) => ({
              id: p.id,
              user_id: userId,
              formation_id: p.formationId,
              is_primary: Boolean(p.isPrimary),
              slot_order: p.slotOrder,
            }))
          );
        if (insErr) throw insErr;
      }

      const { data, error } = await supabase
        .from("user_pinned_formations")
        .select("id, user_id, formation_id, is_primary, slot_order, created_at, formations(*)")
        .eq("user_id", userId)
        .order("slot_order", { ascending: true });
      if (error) throw error;
      return jsonResponse({ data: data ?? [] });
    }

    if (action === "listRankingSnapshots") {
      let query = supabase.from("formation_ranking_snapshots").select("*");
      if (payload.packageId) {
        query = query.eq("package_id", String(payload.packageId));
      }
      const { data, error } = await query;
      if (error) throw error;
      return jsonResponse({ data: data ?? [] });
    }

    if (action === "createDrillingSession") {
      const { data, error } = await supabase
        .from("drilling_sessions")
        .insert({
          id: payload.id,
          user_id: payload.userId,
          title: payload.title,
          categories: payload.categories,
          selected_topic_slugs: payload.selectedTopicSlugs,
          timing_mode: payload.timingMode,
          duration_minutes: payload.durationMinutes,
          per_question_seconds: payload.perQuestionSeconds,
          status: "IN_PROGRESS",
          current_index: 0,
          question_refs: payload.questionRefs,
          drafts_json: {},
          started_at: payload.startedAt,
          server_end_time: payload.serverEndTime,
        })
        .select("*")
        .single();
      if (error) throw error;
      return jsonResponse({ data });
    }

    if (action === "getActiveDrillingSession") {
      const userId = String(payload.userId ?? "");
      const { data, error } = await supabase
        .from("drilling_sessions")
        .select("*")
        .eq("user_id", userId)
        .eq("status", "IN_PROGRESS")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return jsonResponse({ data });
    }

    if (action === "getDrillingSessionById") {
      const sessionId = String(payload.sessionId ?? "");
      const { data, error } = await supabase
        .from("drilling_sessions")
        .select("*")
        .eq("id", sessionId)
        .maybeSingle();
      if (error) throw error;
      return jsonResponse({ data });
    }

    if (action === "syncDrillingDraft") {
      const sessionId = String(payload.sessionId ?? "");
      const draft = payload.draft as AnyRecord;
      const { data: existing, error: fetchErr } = await supabase
        .from("drilling_sessions")
        .select("drafts_json, current_index")
        .eq("id", sessionId)
        .eq("status", "IN_PROGRESS")
        .maybeSingle();
      if (fetchErr) throw fetchErr;
      if (!existing) {
        return jsonResponse({ error: "Drilling session not found or not active" }, 404);
      }
      const nextDrafts = {
        ...((existing.drafts_json as AnyRecord) ?? {}),
        [String(draft.questionId)]: draft,
      };
      const updateRow: AnyRecord = {
        drafts_json: nextDrafts,
        updated_at: new Date().toISOString(),
      };
      if (typeof payload.currentIndex === "number") {
        updateRow.current_index = payload.currentIndex;
      }
      const { error: updErr } = await supabase
        .from("drilling_sessions")
        .update(updateRow)
        .eq("id", sessionId);
      if (updErr) throw updErr;
      return jsonResponse({ ok: true });
    }

    if (action === "updateDrillingIndex") {
      const sessionId = String(payload.sessionId ?? "");
      const currentIndex = Math.max(0, Math.round(Number(payload.currentIndex ?? 0)));
      const { error } = await supabase
        .from("drilling_sessions")
        .update({ current_index: currentIndex, updated_at: new Date().toISOString() })
        .eq("id", sessionId)
        .eq("status", "IN_PROGRESS");
      if (error) throw error;
      return jsonResponse({ ok: true });
    }

    if (action === "abandonDrillingSession") {
      const sessionId = String(payload.sessionId ?? "");
      const { error } = await supabase
        .from("drilling_sessions")
        .update({ status: "ABANDONED", updated_at: new Date().toISOString() })
        .eq("id", sessionId)
        .eq("status", "IN_PROGRESS");
      if (error) throw error;
      return jsonResponse({ ok: true });
    }

    if (action === "completeDrillingSession") {
      const sessionId = String(payload.sessionId ?? "");
      const { data, error } = await supabase
        .from("drilling_sessions")
        .update({
          status: "SUBMITTED",
          drafts_json: payload.draftsJson ?? {},
          graded_summary: payload.gradedSummary,
          submitted_at: payload.submittedAt,
          updated_at: payload.submittedAt,
        })
        .eq("id", sessionId)
        .eq("status", "IN_PROGRESS")
        .select("*")
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        return jsonResponse({ error: "Drilling session already submitted or not found" }, 409);
      }
      return jsonResponse({ data });
    }

    if (action === "listDrillingHistory") {
      const userId = String(payload.userId ?? "");
      const { data, error } = await supabase
        .from("drilling_sessions")
        .select(
          "id, title, categories, selected_topic_slugs, timing_mode, duration_minutes, per_question_seconds, started_at, submitted_at, graded_summary"
        )
        .eq("user_id", userId)
        .eq("status", "SUBMITTED")
        .order("submitted_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return jsonResponse({ data: data ?? [] });
    }

    if (action === "listDrillingSessionRefs") {
      const userId = String(payload.userId ?? "");
      const limit = Math.min(Math.max(Math.round(Number(payload.limit ?? 30)), 1), 100);
      const { data, error } = await supabase
        .from("drilling_sessions")
        .select("id, question_refs, created_at, started_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .order("started_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return jsonResponse({ data: data ?? [] });
    }

    if (action === "getUserEntitlement") {
      const userId = String(payload.userId ?? "").trim();
      if (!userId) return jsonResponse({ error: "userId required" }, 400);
      const { data: existing, error: selErr } = await supabase
        .from("user_entitlements")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle();
      if (selErr) throw selErr;
      if (existing) return jsonResponse({ data: existing });

      const { data: created, error: insErr } = await supabase
        .from("user_entitlements")
        .upsert({ user_id: userId }, { onConflict: "user_id" })
        .select("*")
        .single();
      if (insErr) throw insErr;
      return jsonResponse({ data: created });
    }

    if (action === "claimTryoutPackageQuota") {
      const userId = String(payload.userId ?? "").trim();
      const packageId = String(payload.packageId ?? "").trim();
      if (!userId || !packageId) {
        return jsonResponse({ error: "userId and packageId required" }, 400);
      }
      const { data, error } = await supabase.rpc("claim_tryout_package_quota", {
        p_user_id: userId,
        p_package_id: packageId,
      });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      return jsonResponse({ data: row ?? null });
    }

    if (action === "consumeDrillingQuota") {
      const userId = String(payload.userId ?? "").trim();
      if (!userId) return jsonResponse({ error: "userId required" }, 400);
      const { data, error } = await supabase.rpc("consume_drilling_quota", {
        p_user_id: userId,
      });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      return jsonResponse({ data: row ?? null });
    }

    if (action === "createTransactionRecord") {
      const { data, error } = await supabase
        .from("transactions")
        .insert({
          id: String(payload.id),
          order_id: String(payload.orderId),
          user_id: String(payload.userId),
          package_code: String(payload.packageCode),
          quota_granted: Number(payload.quotaGranted ?? 0),
          drilling_quota_granted: Number(payload.drillingQuotaGranted ?? 0),
          grant_unlimited_drilling: Boolean(payload.grantUnlimitedDrilling),
          grant_all_access: Boolean(payload.grantAllAccess),
          amount: Number(payload.amount ?? 0),
          status: "pending",
          payment_method: String(payload.paymentMethod ?? "qris_static_sim"),
          payment_payload:
            (payload.paymentPayload as Record<string, unknown>) ?? {},
        })
        .select("*")
        .single();
      if (error) throw error;
      return jsonResponse({ data });
    }

    if (action === "listUserTransactions") {
      const userId = String(payload.userId ?? "").trim();
      const limit = Math.min(Math.max(Number(payload.limit ?? 20), 1), 100);
      const { data, error } = await supabase
        .from("transactions")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return jsonResponse({ data: data ?? [] });
    }

    if (action === "getTransactionByOrderId") {
      const orderId = String(payload.orderId ?? "").trim();
      const { data, error } = await supabase
        .from("transactions")
        .select("*")
        .eq("order_id", orderId)
        .maybeSingle();
      if (error) throw error;
      return jsonResponse({ data });
    }

    if (action === "markTransactionPaidAndGrant") {
      const orderId = String(payload.orderId ?? "").trim();
      const paymentPayload =
        (payload.paymentPayload as Record<string, unknown>) ?? {};
      const { data, error } = await supabase.rpc(
        "mark_transaction_paid_and_grant",
        {
          p_order_id: orderId,
          p_payment_payload: paymentPayload,
        }
      );
      if (error) throw error;
      const rpcRow = Array.isArray(data) ? data[0] : data;
      if (!rpcRow) {
        return jsonResponse({ error: "TRANSACTION_NOT_FOUND" }, 404);
      }
      const { data: txRow, error: txErr } = await supabase
        .from("transactions")
        .select("*")
        .eq("order_id", orderId)
        .single();
      if (txErr) throw txErr;
      return jsonResponse({ data: { rpcRow, transaction: txRow } });
    }

    if (action === "updateTransactionStatus") {
      const orderId = String(payload.orderId ?? "").trim();
      const status = String(payload.status ?? "").trim();
      if (status !== "failed" && status !== "expired") {
        return jsonResponse({ error: "Invalid status transition" }, 400);
      }
      const { data: existing, error: findErr } = await supabase
        .from("transactions")
        .select("*")
        .eq("order_id", orderId)
        .maybeSingle();
      if (findErr) throw findErr;
      if (!existing) {
        return jsonResponse({ error: "TRANSACTION_NOT_FOUND" }, 404);
      }
      let transaction = existing;
      if (existing.status === "pending") {
        const mergedPayload = {
          ...((existing.payment_payload as Record<string, unknown>) ?? {}),
          ...((payload.paymentPayload as Record<string, unknown>) ?? {}),
        };
        const { data: updated, error: updErr } = await supabase
          .from("transactions")
          .update({ status, payment_payload: mergedPayload })
          .eq("id", existing.id)
          .eq("status", "pending")
          .select("*")
          .maybeSingle();
        if (updErr) throw updErr;
        if (updated) transaction = updated;
      }
      const { data: entRow, error: entErr } = await supabase
        .from("user_entitlements")
        .select("*")
        .eq("user_id", transaction.user_id)
        .maybeSingle();
      if (entErr) throw entErr;
      return jsonResponse({ data: { transaction, entitlement: entRow ?? null } });
    }

    return jsonResponse({ error: `Unknown action: ${action}` }, 400);
  } catch (err) {
    console.error("[sahabat-cpns-api] error:", err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Internal Edge Function error" },
      500
    );
  }
});
