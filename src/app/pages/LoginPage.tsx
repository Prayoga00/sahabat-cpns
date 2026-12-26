import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Lock,
  MailPlus,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Target,
  UserCheck,
} from "lucide-react";
import { useTheme } from "next-themes";
import {
  type FormEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  AuthenticatorQrSetupCard,
  CopyableValueRow,
  TotpVerifyForm,
} from "@/app/components/AuthenticatorDialog";
import {
  AuthClientError,
  consumeGoogleOAuthCallbackIfPresent,
  enrollAuthenticatorTotp,
  fetchCurrentSession,
  loginDemoAccount,
  loginWithEmail,
  logoutPortal,
  registerAccount,
  requestPasswordResetEmail,
  startGoogleOAuthSignIn,
} from "@/app/lib/auth-client";
import { resolvePublicUrl } from "@/app/lib/exam-helpers";
import {
  type GeneratedGmailIdentity,
  generateGmailTestIdentity,
} from "@/app/lib/totp-browser";
import type { AuthMfaEnrollResponse, AuthSuccessResponse } from "@/types/api";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

type AuthMode = "login" | "register" | "generate-gmail" | "forgot";

interface MfaChallengeState {
  factorId: string;
  email: string;
}

interface GeneratedMfaSetupState {
  identity: GeneratedGmailIdentity;
  authRes: AuthSuccessResponse;
  enrollment: AuthMfaEnrollResponse;
}

function GoogleLogoMark() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-4 shrink-0"
      aria-hidden="true"
    >
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.11-2.96l-3.88-3.05c-1.09.74-2.48 1.18-4.23 1.18-3.25 0-6-2.19-6.98-5.14H1.01v3.14C3.05 21.22 7.21 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.02 14.03c-.25-.74-.39-1.53-.39-2.34s.14-1.6.39-2.34V6.21H1.01A11.98 11.98 0 0 0 0 11.69c0 1.94.46 3.77 1.01 5.48l4.01-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.78 1.01 6.79l4.01 3.14C6 6.98 8.75 4.75 12 4.75Z"
      />
    </svg>
  );
}

interface FieldErrors {
  fullName?: string;
  email?: string;
  password?: string;
}

function getSafeRedirectTarget(search: string): string {
  const params = new URLSearchParams(search);
  const raw = params.get("redirect") ?? "/dashboard";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/login") || raw.startsWith("/register")) {
    return "/dashboard";
  }
  return raw;
}

function isValidEmailFormat(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

export function LoginPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { resolvedTheme, setTheme } = useTheme();

  const initialMode: AuthMode = location.pathname.startsWith("/register")
    ? "register"
    : "login";

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [touched, setTouched] = useState<{
    fullName?: boolean;
    email?: boolean;
    password?: boolean;
  }>({});
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [oauthNotice, setOauthNotice] = useState<string | null>(null);
  const [forgotNotice, setForgotNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDemoLoading, setIsDemoLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isConsumingOAuth, setIsConsumingOAuth] = useState(false);

  const [gmailPrefix, setGmailPrefix] = useState("");
  const [generatedIdentity, setGeneratedIdentity] =
    useState<GeneratedGmailIdentity>(() => generateGmailTestIdentity());
  const [setupTotpAfterGenerate, setSetupTotpAfterGenerate] = useState(true);
  const [generatedMfaSetup, setGeneratedMfaSetup] =
    useState<GeneratedMfaSetupState | null>(null);
  const [mfaChallenge, setMfaChallenge] = useState<MfaChallengeState | null>(
    null
  );

  const fullNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const liveAnnouncerRef = useRef<HTMLDivElement>(null);

  const headingId = useId();
  const gmailCheckboxId = useId();
  const redirectTarget = getSafeRedirectTarget(location.search);

  const {
    data: sessionData,
    isLoading: sessionLoading,
    refetch: refetchSession,
  } = useQuery({
    queryKey: ["auth-session"],
    queryFn: fetchCurrentSession,
    staleTime: 10_000,
  });

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("expired") === "1") {
      setServerError(
        "Sesi login Anda telah berakhir atau tidak valid. Silakan masuk kembali."
      );
    }
    const oauthErr =
      params.get("error_description") ?? params.get("oauth_error");
    if (oauthErr) {
      setServerError(oauthErr);
    }
  }, [location.search]);

  useEffect(() => {
    let active = true;
    const rawSearch = window.location.search;
    const rawHash = window.location.hash;
    if (
      !rawSearch.includes("code=") &&
      !rawHash.includes("access_token=")
    ) {
      return;
    }

    setIsConsumingOAuth(true);
    consumeGoogleOAuthCallbackIfPresent()
      .then(async (outcome) => {
        if (!active || !outcome) return;
        if (outcome.authenticated) {
          await completeAuthAndNavigate(outcome);
        } else if (outcome.mfaRequired) {
          setMfaChallenge({
            factorId: outcome.mfaFactorId,
            email: outcome.pendingEmail,
          });
        }
      })
      .catch((err) => {
        if (!active) return;
        const msg =
          err instanceof AuthClientError
            ? err.message
            : "Gagal menyelesaikan login Google OAuth.";
        setServerError(msg);
      })
      .finally(() => {
        if (active) setIsConsumingOAuth(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (sessionData && !sessionData.authenticated && sessionData.mfaRequired && sessionData.mfaFactorId) {
      setMfaChallenge((prev) =>
        prev ?? {
          factorId: sessionData.mfaFactorId!,
          email: sessionData.pendingEmail ?? "",
        }
      );
    }
  }, [sessionData]);

  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute(
        "content",
        resolvedTheme === "dark" ? "#17162e" : "#f5f6fb"
      );
    }
  }, [resolvedTheme]);

  if (!sessionLoading && sessionData?.authenticated && !generatedMfaSetup) {
    return <Navigate to={redirectTarget} replace />;
  }

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setFieldErrors({});
    setTouched({});
    setServerError(null);
    setOauthNotice(null);
    setForgotNotice(null);
    setShowPassword(false);
  };

  const validateSingleField = (
    field: keyof FieldErrors,
    value: string,
    targetMode: AuthMode
  ): string | undefined => {
    if (field === "fullName" && targetMode === "register") {
      const trimmed = value.trim();
      if (!trimmed) return "Nama lengkap wajib diisi.";
      if (trimmed.length < 2) return "Masukkan minimal 2 karakter nama lengkap.";
    }
    if (field === "email") {
      const trimmed = value.trim();
      if (!trimmed) return "Alamat email wajib diisi.";
      if (!isValidEmailFormat(trimmed)) {
        return "Masukkan email dengan format yang benar (mis. nama@domain.id).";
      }
    }
    if (field === "password" && targetMode !== "forgot") {
      if (!value) return "Kata sandi wajib diisi.";
      if (targetMode === "register" && value.length < 8) {
        return "Kata sandi minimal 8 karakter.";
      }
    }
    return undefined;
  };

  const handleFieldBlur = (field: keyof FieldErrors, value: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const err = validateSingleField(field, value, mode);
    setFieldErrors((prev) => ({ ...prev, [field]: err }));
    if (err && liveAnnouncerRef.current) {
      liveAnnouncerRef.current.textContent = err;
    }
  };

  const handleFieldChange = (
    field: keyof FieldErrors,
    value: string,
    setter: (v: string) => void
  ) => {
    setter(value);
    setServerError(null);
    if (touched[field] || fieldErrors[field]) {
      const nextErr = validateSingleField(field, value, mode);
      setFieldErrors((prev) => ({
        ...prev,
        [field]: nextErr,
      }));
    }
  };

  const completeAuthAndNavigate = async (authRes: AuthSuccessResponse) => {
    queryClient.clear();
    queryClient.setQueryData(["auth-session"], {
      authenticated: true,
      aal: authRes.aal ?? "aal1",
      mfaEnabled: authRes.mfaEnabled ?? authRes.aal === "aal2",
      user: authRes.user,
      appliedRegulation: authRes.appliedRegulation,
      authMode: "supabase",
    });
    toast.success(`Selamat datang, ${authRes.user.fullName}!`);
    navigate(redirectTarget, { replace: true });
  };

  const handleFormSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setServerError(null);
    setOauthNotice(null);
    setForgotNotice(null);

    const nextErrors: FieldErrors = {
      fullName: validateSingleField("fullName", fullName, mode),
      email: validateSingleField("email", email, mode),
      password: validateSingleField("password", password, mode),
    };

    setTouched({ fullName: true, email: true, password: true });
    setFieldErrors(nextErrors);

    if (nextErrors.fullName) {
      fullNameRef.current?.focus();
      return;
    }
    if (nextErrors.email) {
      emailRef.current?.focus();
      return;
    }
    if (nextErrors.password) {
      passwordRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === "login") {
        const res = await loginWithEmail({ email, password });
        if (res.authenticated) {
          await completeAuthAndNavigate(res);
        } else if (res.mfaRequired) {
          setMfaChallenge({
            factorId: res.mfaFactorId,
            email: res.pendingEmail,
          });
          toast.info("Masukkan kode 6 digit dari aplikasi Authenticator Anda.");
        }
      } else if (mode === "register") {
        const res = await registerAccount({
          fullName,
          email,
          password,
        });
        await completeAuthAndNavigate(res);
      } else {
        const res = await requestPasswordResetEmail(email);
        setForgotNotice(res.message);
      }
    } catch (err) {
      const msg =
        err instanceof AuthClientError
          ? err.message
          : "Terjadi kendala saat memproses akun. Coba lagi sebentar.";
      setServerError(msg);
      if (liveAnnouncerRef.current) {
        liveAnnouncerRef.current.textContent = msg;
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGenerateAndRegisterGmail = async (
    e: FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();
    setServerError(null);
    setOauthNotice(null);
    setIsSubmitting(true);
    try {
      const authRes = await registerAccount({
        fullName: generatedIdentity.fullName,
        email: generatedIdentity.email,
        password: generatedIdentity.password,
      });

      if (setupTotpAfterGenerate) {
        try {
          const enrollment = await enrollAuthenticatorTotp(
            "Google Authenticator / Authy"
          );
          setGeneratedMfaSetup({
            identity: generatedIdentity,
            authRes,
            enrollment,
          });
          toast.success(
            "Akun Gmail dibuat! Silakan pindai QR Code Authenticator di bawah."
          );
          return;
        } catch {
          toast.warning(
            "Akun Gmail berhasil dibuat. Anda dapat mengaktifkan Authenticator nanti dari menu profil."
          );
        }
      }

      await completeAuthAndNavigate(authRes);
    } catch (err) {
      const msg =
        err instanceof AuthClientError
          ? err.message
          : "Gagal membuat akun Gmail. Coba acak ulang alamat Gmail.";
      setServerError(msg);
      if (err instanceof AuthClientError && err.statusCode === 409) {
        setGeneratedIdentity(generateGmailTestIdentity(gmailPrefix));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleOAuth = async () => {
    setServerError(null);
    setOauthNotice(null);
    setIsGoogleLoading(true);
    try {
      await startGoogleOAuthSignIn();
    } catch (err) {
      if (
        err instanceof AuthClientError &&
        err.errorCode === "PROVIDER_DISABLED"
      ) {
        setOauthNotice(err.message);
      } else {
        const msg =
          err instanceof AuthClientError
            ? err.message
            : "Gagal memulai login Google OAuth.";
        setServerError(msg);
      }
      setIsGoogleLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setServerError(null);
    setOauthNotice(null);
    setIsDemoLoading(true);
    try {
      const res = await loginDemoAccount();
      await completeAuthAndNavigate(res);
    } catch (err) {
      const msg =
        err instanceof AuthClientError
          ? err.message
          : "Gagal masuk ke akun demo. Silakan coba lagi.";
      setServerError(msg);
    } finally {
      setIsDemoLoading(false);
    }
  };

  const handleCancelMfaChallenge = async () => {
    await logoutPortal();
    setMfaChallenge(null);
    setServerError(null);
    await refetchSession();
  };

  const isBusy =
    isSubmitting || isDemoLoading || isGoogleLoading || isConsumingOAuth;

  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col">
      <a href="#login-form-region" className="skip-link">
        Langsung ke formulir masuk portal
      </a>

      <div
        ref={liveAnnouncerRef}
        aria-live="polite"
        className="sr-only"
      />

      {/* Header */}
      <header className="border-b border-border/70 bg-sidebar/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <a
            href={resolvePublicUrl("")}
            aria-label="Kembali ke beranda Sahabat CPNS"
            className="flex items-center gap-2 rounded-xl px-1 py-1"
          >
            <img
              src={resolvePublicUrl(
                "logos/logo-Sahabat-CPNS-logo-with-text-default.svg"
              )}
              alt="Sahabat CPNS"
              width={142}
              height={42}
              className="block h-9 w-auto object-contain dark:hidden"
            />
            <img
              src={resolvePublicUrl(
                "logos/logo-Sahabat-CPNS-logo-with-text-black-white.svg"
              )}
              alt="Sahabat CPNS"
              width={142}
              height={42}
              className="hidden h-9 w-auto object-contain dark:block"
            />
          </a>

          <div className="flex items-center gap-2">
            <Button
              asChild
              variant="ghost"
              className="h-10 rounded-xl px-3 text-sm font-semibold"
            >
              <a href={resolvePublicUrl("")}>
                <ArrowLeft data-icon="inline-start" />
                <span className="hidden sm:inline">Beranda Publik</span>
                <span className="sm:hidden">Beranda</span>
              </a>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-10 rounded-xl bg-card"
              onClick={() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              }
              aria-label={
                resolvedTheme === "dark"
                  ? "Aktifkan mode terang"
                  : "Aktifkan mode gelap"
              }
            >
              {resolvedTheme === "dark" ? <Sun /> : <Moon />}
            </Button>
          </div>
        </div>
      </header>

      {/* Main Split Portal Gate */}
      <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-center gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:py-12">
        {/* Auth Card appears first on mobile so virtual keyboard never obscures the Sign In CTA */}
        <section
          id="login-form-region"
          aria-labelledby={headingId}
          className="order-1 lg:order-2 lg:col-span-6"
        >
          <Card className="mx-auto w-full max-w-lg rounded-2xl border-border/80 bg-card shadow-lg">
            <CardHeader className="gap-4 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge
                  variant="secondary"
                  className="gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-accent-foreground"
                >
                  <ShieldCheck className="size-3.5 text-primary" />
                  <span>Portal Peserta CPNS 2026</span>
                </Badge>

                {(mfaChallenge || generatedMfaSetup) && (
                  <Badge
                    variant="outline"
                    className="gap-1 rounded-full border-primary/30 bg-primary/5 px-2.5 py-0.5 text-[11px] font-semibold text-primary"
                  >
                    <KeyRound className="size-3" aria-hidden="true" />
                    <span>Verifikasi 2FA</span>
                  </Badge>
                )}
              </div>

              {!mfaChallenge && !generatedMfaSetup && mode !== "forgot" && (
                <div
                  role="tablist"
                  aria-label="Pilih mode autentikasi"
                  className="grid grid-cols-3 rounded-xl border border-border bg-muted p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === "login"}
                    onClick={() => switchMode("login")}
                    className={cn(
                      "min-h-9 rounded-lg px-2 text-xs font-bold transition-colors",
                      mode === "login"
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Masuk
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === "register"}
                    onClick={() => switchMode("register")}
                    className={cn(
                      "min-h-9 rounded-lg px-2 text-xs font-bold transition-colors",
                      mode === "register"
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Daftar Akun
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === "generate-gmail"}
                    onClick={() => switchMode("generate-gmail")}
                    className={cn(
                      "min-h-9 rounded-lg px-2 text-xs font-bold transition-colors inline-flex items-center justify-center gap-1",
                      mode === "generate-gmail"
                        ? "bg-card text-primary shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <MailPlus className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">Generate Gmail</span>
                  </button>
                </div>
              )}

              <div className="space-y-1.5">
                <CardTitle
                  id={headingId}
                  className="text-2xl font-extrabold tracking-tight"
                >
                  {mfaChallenge
                    ? "Verifikasi Authenticator (2FA)"
                    : generatedMfaSetup
                      ? "Aktifkan Authenticator Akun Gmail"
                      : mode === "login"
                        ? "Masuk ke Portal Belajar"
                        : mode === "register"
                          ? "Daftar Akun Peserta Baru"
                          : mode === "generate-gmail"
                            ? "Buat Akun Gmail Instan"
                            : "Pemulihan Kata Sandi"}
                </CardTitle>
                <CardDescription className="text-sm leading-relaxed">
                  {mfaChallenge
                    ? `Akun ${mfaChallenge.email || "Anda"} dilindungi 2FA. Masukkan kode OTP 6 digit dari aplikasi Authenticator untuk melanjutkan.`
                    : generatedMfaSetup
                      ? "Akun Gmail baru Anda siap dipakai. Simpan kredensial di bawah lalu pindai QR Code dengan Google Authenticator atau Authy."
                      : mode === "login"
                        ? "Simpan progres Tryout CAT, riwayat Drilling 3.052 soal, dan target formasi di akun Anda."
                        : mode === "register"
                          ? "Buat akun pribadi gratis dalam 1 langkah agar skor dan pembahasan Anda tersimpan rapi."
                          : mode === "generate-gmail"
                            ? "Generate alamat @gmail.com unik beserta sandi kuat otomatis, lalu langsung pasang 2FA Authenticator untuk login aman."
                            : "Masukkan email akun terdaftar untuk memproses pemulihan akses portal Anda."}
                </CardDescription>
              </div>
            </CardHeader>

            <CardContent className="space-y-5">
              {serverError && (
                <Alert variant="destructive" role="alert">
                  <AlertCircle className="size-4" />
                  <AlertTitle>Autentikasi Memerlukan Perhatian</AlertTitle>
                  <AlertDescription>{serverError}</AlertDescription>
                </Alert>
              )}

              {oauthNotice && (
                <Alert className="border-primary/30 bg-primary/5">
                  <MailPlus className="size-4 text-primary" aria-hidden="true" />
                  <AlertTitle className="text-foreground">
                    Google OAuth Belum Aktif di Supabase Dashboard
                  </AlertTitle>
                  <AlertDescription className="space-y-2.5 text-xs leading-relaxed text-muted-foreground">
                    <p>{oauthNotice}</p>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setGeneratedIdentity(
                          generateGmailTestIdentity(gmailPrefix)
                        );
                        switchMode("generate-gmail");
                      }}
                      className="min-h-9 rounded-lg border border-primary/30 bg-card font-bold text-primary hover:bg-primary/10"
                    >
                      <MailPlus data-icon="inline-start" />
                      <span>Gunakan Generator Gmail Cepat</span>
                    </Button>
                  </AlertDescription>
                </Alert>
              )}

              {forgotNotice && (
                <Alert role="status">
                  <CheckCircle2 className="size-4 text-success" />
                  <AlertTitle>Permintaan Diproses</AlertTitle>
                  <AlertDescription>{forgotNotice}</AlertDescription>
                </Alert>
              )}

              {mfaChallenge ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-3 rounded-xl border border-border/80 bg-muted/40 p-3.5">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                      <UserCheck className="size-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-foreground">
                        Kredensial Terverifikasi (Langkah 1/2)
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {mfaChallenge.email || "Peserta Sahabat CPNS"}
                      </p>
                    </div>
                  </div>

                  <TotpVerifyForm
                    factorId={mfaChallenge.factorId}
                    submitLabel="Verifikasi & Masuk Portal"
                    secondaryLabel="Ganti Akun Lain"
                    onSecondaryAction={handleCancelMfaChallenge}
                    onVerified={completeAuthAndNavigate}
                    autoFocus
                  />
                </div>
              ) : generatedMfaSetup ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-success/40 bg-success/10 p-3.5 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                      <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
                      <span>Akun Gmail Terdaftar ({generatedMfaSetup.identity.fullName})</span>
                    </div>
                    <CopyableValueRow
                      label="Email Gmail Login"
                      value={generatedMfaSetup.identity.email}
                      copyAriaLabel="Salin alamat Gmail akun"
                      mono={false}
                    />
                    <CopyableValueRow
                      label="Kata Sandi Akun"
                      value={generatedMfaSetup.identity.password}
                      copyAriaLabel="Salin kata sandi akun Gmail"
                    />
                  </div>

                  <AuthenticatorQrSetupCard
                    enrollment={generatedMfaSetup.enrollment}
                    userEmail={generatedMfaSetup.identity.email}
                    submitLabel="Aktifkan 2FA & Masuk Portal"
                    secondaryLabel="Lewati Dulu & Masuk Portal"
                    onVerified={completeAuthAndNavigate}
                    onCancel={() =>
                      completeAuthAndNavigate(generatedMfaSetup.authRes)
                    }
                  />
                </div>
              ) : mode === "generate-gmail" ? (
                <form
                  noValidate
                  method="POST"
                  aria-labelledby={headingId}
                  onSubmit={handleGenerateAndRegisterGmail}
                  className="space-y-4"
                >
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="gen-gmail-prefix"
                      className="text-sm font-semibold"
                    >
                      Prefix Username Gmail (Opsional)
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      Kosongkan untuk membuat nama &amp; alamat acak otomatis, atau ketik awalan khusus.
                    </p>
                    <div className="flex items-center gap-2">
                      <Input
                        id="gen-gmail-prefix"
                        name="gmailPrefix"
                        type="text"
                        autoComplete="off"
                        spellCheck={false}
                        autoCapitalize="none"
                        autoCorrect="off"
                        placeholder="misal: raka.cpns"
                        disabled={isBusy}
                        value={gmailPrefix}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setGmailPrefix(nextVal);
                          setGeneratedIdentity(
                            generateGmailTestIdentity(nextVal)
                          );
                        }}
                        className="auth-input min-h-11 flex-1 rounded-xl px-3.5"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() =>
                          setGeneratedIdentity(
                            generateGmailTestIdentity(gmailPrefix)
                          )
                        }
                        className="min-h-11 shrink-0 rounded-xl px-3 font-semibold"
                      >
                        <RefreshCw data-icon="inline-start" />
                        <span>Acak Baru</span>
                      </Button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-border/80 bg-muted/35 p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-foreground">
                        Kredensial Gmail Siap Pakai
                      </span>
                      <Badge variant="outline" className="text-[11px]">
                        {generatedIdentity.fullName}
                      </Badge>
                    </div>
                    <CopyableValueRow
                      label="Alamat Gmail"
                      value={generatedIdentity.email}
                      copyAriaLabel="Salin alamat Gmail yang di-generate"
                      mono={false}
                    />
                    <CopyableValueRow
                      label="Kata Sandi Otomatis (12 Karakter)"
                      value={generatedIdentity.password}
                      copyAriaLabel="Salin kata sandi Gmail yang di-generate"
                    />
                  </div>

                  <div className="flex items-start gap-2.5 rounded-xl border border-border/70 bg-card p-3">
                    <input
                      id={gmailCheckboxId}
                      type="checkbox"
                      checked={setupTotpAfterGenerate}
                      onChange={(e) =>
                        setSetupTotpAfterGenerate(e.target.checked)
                      }
                      className="mt-0.5 size-4 shrink-0 rounded border-border accent-primary"
                    />
                    <label
                      htmlFor={gmailCheckboxId}
                      className="cursor-pointer text-xs leading-relaxed text-foreground"
                    >
                      <span className="font-bold">
                        Sekaligus siapkan Authenticator App (2FA QR Code)
                      </span>
                      <span className="block text-[11px] text-muted-foreground">
                        Tampilkan QR Code &amp; kunci rahasia agar Anda dapat menautkan Google Authenticator / Authy setelah akun terbuat.
                      </span>
                    </label>
                  </div>

                  <Button
                    type="submit"
                    disabled={isBusy}
                    className="min-h-12 w-full rounded-xl text-sm font-bold shadow-sm"
                  >
                    {isSubmitting ? (
                      <>
                        <Spinner />
                        <span>Mendaftarkan Akun Gmail...</span>
                      </>
                    ) : (
                      <>
                        <MailPlus data-icon="inline-start" />
                        <span>
                          {setupTotpAfterGenerate
                            ? "Buat Gmail & Siapkan Authenticator"
                            : "Buat Gmail & Masuk Portal"}
                        </span>
                      </>
                    )}
                  </Button>
                </form>
              ) : (
                <form
                  noValidate
                  method="POST"
                  aria-labelledby={headingId}
                  onSubmit={handleFormSubmit}
                  className="space-y-4"
                >
                {mode === "register" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="register-fullname" className="text-sm font-semibold">
                      Nama Lengkap <span aria-hidden="true" className="text-destructive">*</span>
                    </Label>
                    <Input
                      ref={fullNameRef}
                      id="register-fullname"
                      name="fullName"
                      type="text"
                      autoComplete="name"
                      enterKeyHint="next"
                      placeholder="Contoh: Siti Rahmawati"
                      required
                      disabled={isBusy}
                      value={fullName}
                      onChange={(e) =>
                        handleFieldChange("fullName", e.target.value, setFullName)
                      }
                      onBlur={(e) =>
                        handleFieldBlur("fullName", e.target.value)
                      }
                      aria-invalid={fieldErrors.fullName ? "true" : "false"}
                      aria-describedby={
                        fieldErrors.fullName ? "register-fullname-error" : undefined
                      }
                      className="auth-input min-h-12 rounded-xl px-3.5"
                    />
                    {fieldErrors.fullName && (
                      <p
                        id="register-fullname-error"
                        className="flex items-center gap-1.5 text-xs font-medium text-destructive"
                      >
                        <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>{fieldErrors.fullName}</span>
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label
                    htmlFor={mode === "register" ? "register-email" : "login-email"}
                    className="text-sm font-semibold"
                  >
                    Alamat Email <span aria-hidden="true" className="text-destructive">*</span>
                  </Label>
                  <Input
                    ref={emailRef}
                    id={mode === "register" ? "register-email" : "login-email"}
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete="username"
                    spellCheck={false}
                    autoCapitalize="none"
                    autoCorrect="off"
                    enterKeyHint={mode === "forgot" ? "done" : "next"}
                    placeholder="nama@domain.id"
                    required
                    disabled={isBusy}
                    value={email}
                    onChange={(e) =>
                      handleFieldChange("email", e.target.value, setEmail)
                    }
                    onBlur={(e) => handleFieldBlur("email", e.target.value)}
                    aria-invalid={fieldErrors.email ? "true" : "false"}
                    aria-describedby={
                      fieldErrors.email ? "auth-email-error" : undefined
                    }
                    className="auth-input min-h-12 rounded-xl px-3.5"
                  />
                  {fieldErrors.email && (
                    <p
                      id="auth-email-error"
                      className="flex items-center gap-1.5 text-xs font-medium text-destructive"
                    >
                      <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                      <span>{fieldErrors.email}</span>
                    </p>
                  )}
                </div>

                {mode !== "forgot" && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label
                        htmlFor={
                          mode === "register"
                            ? "register-password"
                            : "login-password"
                        }
                        className="text-sm font-semibold"
                      >
                        Kata Sandi <span aria-hidden="true" className="text-destructive">*</span>
                      </Label>
                      {mode === "login" && (
                        <button
                          type="button"
                          onClick={() => switchMode("forgot")}
                          className="text-xs font-semibold text-primary hover:underline"
                        >
                          Lupa kata sandi?
                        </button>
                      )}
                    </div>

                    {mode === "register" && (
                      <p
                        id="register-password-hint"
                        className="text-xs text-muted-foreground"
                      >
                        Minimal 8 karakter. Anda bebas menempel (paste) kata sandi dari pengelola sandi.
                      </p>
                    )}

                    <div className="relative flex items-center">
                      <Input
                        ref={passwordRef}
                        id={
                          mode === "register"
                            ? "register-password"
                            : "login-password"
                        }
                        name="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete={
                          mode === "register"
                            ? "new-password"
                            : "current-password"
                        }
                        minLength={mode === "register" ? 8 : undefined}
                        enterKeyHint="done"
                        placeholder={
                          mode === "register"
                            ? "Minimal 8 karakter"
                            : "Masukkan kata sandi"
                        }
                        required
                        disabled={isBusy}
                        value={password}
                        onChange={(e) =>
                          handleFieldChange("password", e.target.value, setPassword)
                        }
                        onBlur={(e) =>
                          handleFieldBlur("password", e.target.value)
                        }
                        aria-invalid={fieldErrors.password ? "true" : "false"}
                        aria-describedby={
                          [
                            mode === "register" ? "register-password-hint" : "",
                            fieldErrors.password ? "auth-password-error" : "",
                          ]
                            .filter(Boolean)
                            .join(" ") || undefined
                        }
                        className="auth-input min-h-12 rounded-xl pr-12 pl-3.5"
                      />
                      <button
                        type="button"
                        aria-pressed={showPassword}
                        aria-label={
                          showPassword
                            ? "Sembunyikan kata sandi"
                            : "Tampilkan kata sandi"
                        }
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-1.5 inline-flex size-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        {showPassword ? (
                          <EyeOff className="size-4" aria-hidden="true" />
                        ) : (
                          <Eye className="size-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    {fieldErrors.password && (
                      <p
                        id="auth-password-error"
                        className="flex items-center gap-1.5 text-xs font-medium text-destructive"
                      >
                        <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>{fieldErrors.password}</span>
                      </p>
                    )}
                  </div>
                )}

                <Button
                  type="submit"
                  disabled={isBusy}
                  className="min-h-12 w-full rounded-xl text-sm font-bold shadow-sm"
                >
                  {isSubmitting ? (
                    <>
                      <Spinner />
                      <span>Memproses...</span>
                    </>
                  ) : mode === "login" ? (
                    <>
                      <Lock data-icon="inline-start" />
                      <span>Masuk ke Portal</span>
                    </>
                  ) : mode === "register" ? (
                    <>
                      <Sparkles data-icon="inline-start" />
                      <span>Buat Akun &amp; Masuk Portal</span>
                    </>
                  ) : (
                    <>
                      <KeyRound data-icon="inline-start" />
                      <span>Kirim Tautan Pemulihan</span>
                    </>
                  )}
                </Button>

                {mode === "forgot" && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => switchMode("login")}
                    className="min-h-11 w-full rounded-xl font-semibold"
                  >
                    <ArrowLeft data-icon="inline-start" />
                    <span>Kembali ke Halaman Masuk</span>
                  </Button>
                )}
              </form>
              )}

              {!mfaChallenge && !generatedMfaSetup && mode !== "forgot" && (
                <>
                  <div className="relative py-1">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t border-border" />
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                      <span className="bg-card px-2.5 font-semibold tracking-wider text-muted-foreground">
                        atau masuk cepat
                      </span>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    disabled={isBusy}
                    onClick={handleGoogleOAuth}
                    className="min-h-11 w-full rounded-xl border-border bg-card font-bold hover:bg-muted/60"
                  >
                    {isGoogleLoading ? (
                      <>
                        <Spinner />
                        <span>Menghubungkan ke Google...</span>
                      </>
                    ) : (
                      <>
                        <GoogleLogoMark />
                        <span>Lanjutkan dengan Google (Gmail OAuth)</span>
                      </>
                    )}
                  </Button>

                  <div className="rounded-xl border border-border/80 bg-muted/40 p-3.5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold text-foreground">
                          Akun Demo Siap Pakai (Raka Pratama)
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Akses 1 klik untuk mencoba Tryout CAT, Drilling 3.052 soal, dan Analisa 3x SKB.
                        </p>
                      </div>
                      <Badge variant="outline" className="shrink-0 text-[10px]">
                        1-Klik
                      </Badge>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={isBusy}
                      onClick={handleDemoLogin}
                      className="min-h-11 w-full rounded-xl border border-border bg-card font-bold hover:bg-accent"
                    >
                      {isDemoLoading ? (
                        <>
                          <Spinner />
                          <span>Menyiapkan Akun Demo...</span>
                        </>
                      ) : (
                        <>
                          <span>Masuk Cepat dengan Akun Demo</span>
                          <ArrowRight data-icon="inline-end" />
                        </>
                      )}
                    </Button>
                  </div>
                </>
              )}

              <p className="text-center text-xs leading-relaxed text-muted-foreground">
                Dengan masuk ke portal, Anda menyetujui{" "}
                <a
                  href={resolvePublicUrl("terms.html")}
                  className="font-semibold text-primary hover:underline"
                >
                  Ketentuan Layanan
                </a>{" "}
                dan{" "}
                <a
                  href={resolvePublicUrl("privacy.html")}
                  className="font-semibold text-primary hover:underline"
                >
                  Kebijakan Privasi
                </a>{" "}
                Sahabat CPNS.
              </p>
            </CardContent>
          </Card>
        </section>

        {/* Left Feature Highlights */}
        <aside className="order-2 space-y-6 lg:order-1 lg:col-span-6">
          <div className="space-y-3">
            <Badge variant="outline" className="rounded-full px-3 py-1 text-xs font-semibold">
              Terintegrasi Cloud Supabase · CAT BKN 2026
            </Badge>
            <h1 className="text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">
              Persiapan Terstruktur Menuju <span className="text-primary">NIP 2026</span>
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
              Setiap sesi Tryout CAT 110 soal, progres Drilling per submateri, dan kalibrasi jalur Anda tersimpan otomatis di akun Anda secara aman.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
              <div className="mb-2 inline-flex size-9 items-center justify-center rounded-xl bg-accent text-primary">
                <Layers className="size-4" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-bold">22 Paket Tryout CAT SKD</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Seri Bundling 3, 6, 12 hingga Tryout Akbar dengan evaluasi Passing Grade otomatis.
              </p>
            </div>

            <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
              <div className="mb-2 inline-flex size-9 items-center justify-center rounded-xl bg-accent text-primary">
                <Target className="size-4" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-bold">3.052 Soal Drilling HOTS</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Latihan fokus 760 TWK, 1.852 TIU, dan 440 TKP dengan pilihan waktu 10–40 menit.
              </p>
            </div>

            <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
              <div className="mb-2 inline-flex size-9 items-center justify-center rounded-xl bg-accent text-primary">
                <BookOpen className="size-4" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-bold">26 Modul Materi &amp; Rumus</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Rangkuman materi TWK, TIU, TKP sesuai kisi-kisi KepmenPAN-RB terbaru.
              </p>
            </div>

            <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
              <div className="mb-2 inline-flex size-9 items-center justify-center rounded-xl bg-accent text-primary">
                <ShieldCheck className="size-4" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-bold">Keamanan Kunci Anti-Cheat</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Kunci jawaban dan bobot TKP dinilai di server, lalu terbuka lengkap pada halaman Pembahasan.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <Link to="/login" onClick={() => switchMode("register")} className="hidden" />
            <span>Butuh bantuan? Akun Demo selalu siap dicoba tanpa registrasi.</span>
          </div>
        </aside>
      </main>
    </div>
  );
}
