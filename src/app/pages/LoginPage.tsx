import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Lock,
  Moon,
  ShieldCheck,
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
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  AuthenticatorQrSetupCard,
  TotpVerifyForm,
} from "@/app/components/AuthenticatorDialog";
import {
  AuthClientError,
  consumeGoogleOAuthCallbackIfPresent,
  enrollAuthenticatorTotp,
  fetchCurrentSession,
  loginWithEmail,
  logoutPortal,
  registerAccount,
  requestPasswordResetEmail,
  startGoogleOAuthSignIn,
} from "@/app/lib/auth-client";
import {
  describeRedirectDestination,
  getSafeRedirectTarget,
} from "@/app/lib/auth-redirect";
import { resolvePublicUrl } from "@/app/lib/exam-helpers";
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
import type { AuthMfaEnrollResponse, AuthSuccessResponse } from "@/types/api";

type AuthMode = "login" | "register" | "forgot";

interface MfaChallengeState {
  factorId: string;
  email: string;
}

interface PostRegisterMfaState {
  email: string;
  authRes: AuthSuccessResponse;
  enrollment: AuthMfaEnrollResponse;
}

interface FieldErrors {
  phoneNumber?: string;
  fullName?: string;
  username?: string;
  email?: string;
  password?: string;
}

function GoogleLogoMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden="true">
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

function isValidEmailFormat(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

function isValidUsernameFormat(value: string): boolean {
  return /^[a-zA-Z0-9._]{3,40}$/.test(value.trim());
}

function getPasswordChecks(pw: string) {
  return {
    length: pw.length >= 8 && pw.length <= 64,
    upper: /[A-Z]/.test(pw),
    lower: /[a-z]/.test(pw),
    number: /\d/.test(pw),
    symbol: /[\W_]/.test(pw),
  };
}

export function LoginPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { resolvedTheme, setTheme } = useTheme();

  const searchParamsForMode = new URLSearchParams(location.search);
  const initialMode: AuthMode =
    location.pathname.startsWith("/register") ||
    searchParamsForMode.get("mode") === "register"
      ? "register"
      : "login";

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [setupTotpAfterRegister, setSetupTotpAfterRegister] = useState(false);

  const [touched, setTouched] = useState<Partial<Record<keyof FieldErrors, boolean>>>({});
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [oauthSetupNotice, setOauthSetupNotice] = useState<string | null>(null);
  const [forgotNotice, setForgotNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isConsumingOAuth, setIsConsumingOAuth] = useState(false);

  const [mfaChallenge, setMfaChallenge] = useState<MfaChallengeState | null>(null);
  const [postRegisterMfa, setPostRegisterMfa] =
    useState<PostRegisterMfaState | null>(null);
  const [oauthRedirectTarget, setOauthRedirectTarget] = useState<string | null>(
    null
  );

  const phoneRef = useRef<HTMLInputElement>(null);
  const fullNameRef = useRef<HTMLInputElement>(null);
  const usernameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const liveAnnouncerRef = useRef<HTMLDivElement>(null);

  const headingId = useId();
  const totpOptInId = useId();
  const redirectTarget = oauthRedirectTarget ?? getSafeRedirectTarget(location.search);
  const redirectGuidance = describeRedirectDestination(location.search);
  const isSessionExpired =
    new URLSearchParams(location.search).get("expired") === "1";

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
    if (
      location.pathname.startsWith("/register") ||
      params.get("mode") === "register"
    ) {
      setMode("register");
    } else if (location.pathname.startsWith("/login") && params.get("mode") === "login") {
      setMode("login");
    }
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
  }, [location.pathname, location.search]);

  useEffect(() => {
    let active = true;
    const rawSearch = window.location.search;
    const rawHash = window.location.hash;
    if (!rawSearch.includes("code=") && !rawHash.includes("access_token=")) {
      return;
    }

    setIsConsumingOAuth(true);
    consumeGoogleOAuthCallbackIfPresent()
      .then(async (outcome) => {
        if (!active || !outcome) return;
        if (outcome.redirectTo) {
          setOauthRedirectTarget(outcome.redirectTo);
        }
        if (outcome.authenticated) {
          await completeAuthAndNavigate(outcome, outcome.redirectTo);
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
            : "Gagal menyelesaikan autentikasi Google OAuth.";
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
    if (
      sessionData &&
      !sessionData.authenticated &&
      sessionData.mfaRequired &&
      sessionData.mfaFactorId
    ) {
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

  if (!sessionLoading && sessionData?.authenticated && !postRegisterMfa) {
    return <Navigate to={redirectTarget} replace />;
  }

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setFieldErrors({});
    setTouched({});
    setServerError(null);
    setOauthSetupNotice(null);
    setForgotNotice(null);
    setShowPassword(false);
  };

  const validateSingleField = (
    field: keyof FieldErrors,
    value: string,
    targetMode: AuthMode
  ): string | undefined => {
    if (field === "phoneNumber" && targetMode === "register") {
      const cleaned = value.replace(/[\s-]/g, "").trim();
      if (cleaned && !/^\d{8,14}$/.test(cleaned)) {
        return "Masukkan 8–14 digit nomor HP aktif tanpa +62 (misal: 81234567890).";
      }
    }
    if (field === "fullName" && targetMode === "register") {
      const trimmed = value.trim();
      if (!trimmed) return "Nama lengkap wajib diisi.";
      if (trimmed.length < 2) return "Masukkan minimal 2 karakter nama lengkap.";
    }
    if (field === "username" && targetMode === "register") {
      const trimmed = value.trim();
      if (trimmed && !isValidUsernameFormat(trimmed)) {
        return "Username minimal 3 karakter (hanya huruf, angka, titik, atau underscore).";
      }
    }
    if (field === "email") {
      const trimmed = value.trim();
      if (!trimmed) return "Alamat email Gmail wajib diisi.";
      if (!isValidEmailFormat(trimmed)) {
        return "Masukkan email dengan format yang benar (mis. nama@gmail.com).";
      }
    }
    if (field === "password" && targetMode !== "forgot") {
      if (!value) return "Kata sandi wajib diisi.";
      if (targetMode === "register") {
        const checks = getPasswordChecks(value);
        if (!checks.length) {
          return "Kata sandi harus 8–64 karakter.";
        }
        if (!checks.upper || !checks.lower || !checks.number || !checks.symbol) {
          return "Gunakan kombinasi huruf besar, huruf kecil, angka, dan simbol.";
        }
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

  const completeAuthAndNavigate = async (
    authRes: AuthSuccessResponse,
    explicitRedirect?: string
  ) => {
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
    navigate(explicitRedirect || redirectTarget, { replace: true });
  };

  const handleFormSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setServerError(null);
    setOauthSetupNotice(null);
    setForgotNotice(null);

    const nextErrors: FieldErrors = {
      phoneNumber: validateSingleField("phoneNumber", phoneNumber, mode),
      fullName: validateSingleField("fullName", fullName, mode),
      username: validateSingleField("username", username, mode),
      email: validateSingleField("email", email, mode),
      password: validateSingleField("password", password, mode),
    };

    setTouched({
      phoneNumber: true,
      fullName: true,
      username: true,
      email: true,
      password: true,
    });
    setFieldErrors(nextErrors);

    if (nextErrors.phoneNumber) {
      phoneRef.current?.focus();
      return;
    }
    if (nextErrors.fullName) {
      fullNameRef.current?.focus();
      return;
    }
    if (nextErrors.username) {
      usernameRef.current?.focus();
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
        const cleanedDigits = phoneNumber.replace(/[\s-]/g, "").trim();
        const normalizedPhone = cleanedDigits ? `+62${cleanedDigits}` : undefined;
        const authRes = await registerAccount({
          fullName,
          username: username.trim().toLowerCase() || undefined,
          phoneNumber: normalizedPhone,
          email,
          password,
        });

        if (setupTotpAfterRegister) {
          try {
            const enrollment = await enrollAuthenticatorTotp(
              "Google Authenticator / Authy"
            );
            setPostRegisterMfa({
              email: authRes.user.email,
              authRes,
              enrollment,
            });
            toast.success(
              "Akun berhasil dibuat! Pindai QR Code Authenticator untuk mengaktifkan 2FA."
            );
            return;
          } catch {
            toast.warning(
              "Akun berhasil dibuat. Authenticator 2FA dapat diaktifkan kapan saja dari menu profil."
            );
          }
        }

        await completeAuthAndNavigate(authRes);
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

  const handleGoogleOAuth = async () => {
    setServerError(null);
    setOauthSetupNotice(null);
    setIsGoogleLoading(true);
    try {
      await startGoogleOAuthSignIn(redirectTarget);
    } catch (err) {
      if (
        err instanceof AuthClientError &&
        err.errorCode === "PROVIDER_DISABLED"
      ) {
        setOauthSetupNotice(err.message);
      } else {
        const msg =
          err instanceof AuthClientError
            ? err.message
            : "Gagal memulai autentikasi dengan Google.";
        setServerError(msg);
      }
      setIsGoogleLoading(false);
    }
  };

  const handleCancelMfaChallenge = async () => {
    await logoutPortal();
    setMfaChallenge(null);
    setServerError(null);
    await refetchSession();
  };

  const isBusy = isSubmitting || isGoogleLoading || isConsumingOAuth;
  const pwChecks = getPasswordChecks(password);
  const usernameOk = isValidUsernameFormat(username);
  const emailOk = isValidEmailFormat(email);

  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col">
      <a href="#login-form-region" className="skip-link">
        Langsung ke formulir akun portal
      </a>

      <div ref={liveAnnouncerRef} aria-live="polite" className="sr-only" />

      {/* Top Navigation */}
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
      <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-center gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:py-12">
        {/* Auth Card appears first on mobile */}
        <section
          id="login-form-region"
          aria-labelledby={headingId}
          className="order-1 lg:order-2 lg:col-span-6"
        >
          <Card className="mx-auto w-full max-w-[460px] rounded-3xl border-border/80 bg-card shadow-lg">
            <CardHeader className="items-center text-center space-y-2 pb-4 pt-7 px-6 sm:px-8">
              <div className="flex items-center justify-center gap-2">
                <Badge
                  variant="secondary"
                  className="gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-accent-foreground"
                >
                  <ShieldCheck className="size-3.5 text-primary" aria-hidden="true" />
                  <span>
                    {mfaChallenge || postRegisterMfa
                      ? "Verifikasi 2FA Authenticator"
                      : "Akun Portal Sahabat CPNS"}
                  </span>
                </Badge>
              </div>

              <CardTitle
                id={headingId}
                className="pt-1 text-2xl font-extrabold tracking-tight sm:text-[28px]"
              >
                {mfaChallenge
                  ? "Masukkan Kode Authenticator"
                  : postRegisterMfa
                    ? "Aktifkan Authenticator 2FA"
                    : mode === "register"
                      ? "Gabung Sekarang"
                      : mode === "login"
                        ? "Masuk Portal"
                        : "Pemulihan Kata Sandi"}
              </CardTitle>

              <CardDescription className="max-w-sm text-sm leading-relaxed">
                {mfaChallenge
                  ? `Masukkan kode 6 digit dari aplikasi Google Authenticator untuk akun ${mfaChallenge.email || "Anda"}.`
                  : postRegisterMfa
                    ? "Pindai QR Code di bawah dengan aplikasi Authenticator Anda, atau lewati dulu dan masuk langsung."
                    : mode === "register"
                      ? "Daftar dengan akun Gmail atau Google Anda agar riwayat Tryout CAT tersimpan otomatis."
                      : mode === "login"
                        ? "Masuk menggunakan email Gmail terdaftar atau tombol Google di bawah."
                        : "Masukkan alamat Gmail terdaftar untuk menerima tautan pemulihan sandi."}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4 px-6 pb-7 sm:px-8">
              {redirectGuidance && !isSessionExpired && !serverError && !mfaChallenge && !postRegisterMfa && (
                <Alert
                  role="status"
                  className="border-primary/25 bg-primary/5 text-foreground"
                >
                  <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
                  <AlertTitle className="font-bold text-foreground">
                    {redirectGuidance.title}
                  </AlertTitle>
                  <AlertDescription className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                    <p>{redirectGuidance.description}</p>
                    {mode === "login" && (
                      <button
                        type="button"
                        onClick={() => switchMode("register")}
                        className="inline-flex cursor-pointer items-center text-left font-bold text-primary hover:underline"
                      >
                        Belum punya akun? Daftar gratis dengan Gmail sekarang →
                      </button>
                    )}
                  </AlertDescription>
                </Alert>
              )}

              {serverError && (
                <Alert variant="destructive" role="alert">
                  <AlertCircle className="size-4" aria-hidden="true" />
                  <AlertTitle>Tidak Dapat Memproses</AlertTitle>
                  <AlertDescription>{serverError}</AlertDescription>
                </Alert>
              )}

              {oauthSetupNotice && (
                <Alert className="border-primary/30 bg-primary/5">
                  <AlertCircle className="size-4 text-primary" aria-hidden="true" />
                  <AlertTitle className="text-foreground">
                    Google OAuth Memerlukan Aktivasi Supabase Provider
                  </AlertTitle>
                  <AlertDescription className="space-y-1.5 text-xs leading-relaxed text-muted-foreground">
                    <p>{oauthSetupNotice}</p>
                    <p className="font-medium text-foreground">
                      Anda tetap dapat langsung mendaftar atau masuk dengan alamat Gmail Anda pada formulir di atas.
                    </p>
                  </AlertDescription>
                </Alert>
              )}

              {forgotNotice && (
                <Alert role="status">
                  <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
                  <AlertTitle>Permintaan Diproses</AlertTitle>
                  <AlertDescription>{forgotNotice}</AlertDescription>
                </Alert>
              )}

              {mfaChallenge ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-3 rounded-xl border border-border/80 bg-muted/45 p-3.5">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                      <UserCheck className="size-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-foreground">
                        Kredensial Terverifikasi (Langkah 1 dari 2)
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {mfaChallenge.email || "Peserta Sahabat CPNS"}
                      </p>
                    </div>
                  </div>

                  <TotpVerifyForm
                    factorId={mfaChallenge.factorId}
                    submitLabel="Verifikasi & Masuk"
                    secondaryLabel="Ganti Akun Lain"
                    onSecondaryAction={handleCancelMfaChallenge}
                    onVerified={completeAuthAndNavigate}
                    autoFocus
                  />
                </div>
              ) : postRegisterMfa ? (
                <AuthenticatorQrSetupCard
                  enrollment={postRegisterMfa.enrollment}
                  userEmail={postRegisterMfa.email}
                  submitLabel="Aktifkan 2FA & Masuk Portal"
                  secondaryLabel="Lewati & Masuk Portal"
                  onVerified={completeAuthAndNavigate}
                  onCancel={() => completeAuthAndNavigate(postRegisterMfa.authRes)}
                />
              ) : (
                <form
                  noValidate
                  method="POST"
                  aria-labelledby={headingId}
                  onSubmit={handleFormSubmit}
                  className="space-y-4"
                >
                  {mode === "register" && (
                    <>
                      {/* Phone number pill matching reference */}
                      <div className="space-y-1.5">
                        <Label htmlFor="register-phone" className="text-sm font-semibold">
                          Nomor HP / WhatsApp
                        </Label>
                        <div className="relative flex items-center">
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute left-3 inline-flex items-center gap-1.5 text-sm font-semibold text-foreground select-none"
                          >
                            <span className="inline-flex h-4 w-5 flex-col overflow-hidden rounded-[2px] border border-border/60">
                              <span className="h-1/2 w-full bg-red-600" />
                              <span className="h-1/2 w-full bg-white" />
                            </span>
                            <span>+62</span>
                          </span>
                          <Input
                            ref={phoneRef}
                            id="register-phone"
                            name="phoneNumber"
                            type="tel"
                            inputMode="tel"
                            autoComplete="tel-national"
                            enterKeyHint="next"
                            placeholder="812 3456 7890"
                            disabled={isBusy}
                            value={phoneNumber}
                            onChange={(e) =>
                              handleFieldChange(
                                "phoneNumber",
                                e.target.value,
                                setPhoneNumber
                              )
                            }
                            onBlur={(e) =>
                              handleFieldBlur("phoneNumber", e.target.value)
                            }
                            aria-invalid={
                              fieldErrors.phoneNumber ? "true" : "false"
                            }
                            aria-describedby={
                              fieldErrors.phoneNumber
                                ? "register-phone-error"
                                : undefined
                            }
                            className="auth-input min-h-12 rounded-xl border-transparent bg-muted/65 pl-[4.75rem] pr-3.5 focus-visible:border-primary focus-visible:bg-card"
                          />
                        </div>
                        {fieldErrors.phoneNumber && (
                          <p
                            id="register-phone-error"
                            className="flex items-center gap-1.5 text-xs font-medium text-destructive"
                          >
                            <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                            <span>{fieldErrors.phoneNumber}</span>
                          </p>
                        )}
                      </div>

                      {/* 2-column Full Name & Username matching reference */}
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="register-fullname" className="text-sm font-semibold">
                            Nama Lengkap{" "}
                            <span aria-hidden="true" className="text-destructive">
                              *
                            </span>
                          </Label>
                          <Input
                            ref={fullNameRef}
                            id="register-fullname"
                            name="fullName"
                            type="text"
                            autoComplete="name"
                            enterKeyHint="next"
                            placeholder="Nadia Putri"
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
                            className="auth-input min-h-12 rounded-xl border-transparent bg-muted/65 px-3.5 focus-visible:border-primary focus-visible:bg-card"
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

                        <div className="space-y-1.5">
                          <Label htmlFor="register-username" className="text-sm font-semibold">
                            Username
                          </Label>
                          <div className="relative flex items-center">
                            <Input
                              ref={usernameRef}
                              id="register-username"
                              name="username"
                              type="text"
                              autoComplete="username"
                              spellCheck={false}
                              autoCapitalize="none"
                              autoCorrect="off"
                              enterKeyHint="next"
                              placeholder="nadiaputri"
                              disabled={isBusy}
                              value={username}
                              onChange={(e) =>
                                handleFieldChange(
                                  "username",
                                  e.target.value,
                                  setUsername
                                )
                              }
                              onBlur={(e) =>
                                handleFieldBlur("username", e.target.value)
                              }
                              aria-invalid={
                                fieldErrors.username ? "true" : "false"
                              }
                              aria-describedby={
                                fieldErrors.username
                                  ? "register-username-error"
                                  : undefined
                              }
                              className="auth-input min-h-12 rounded-xl border-transparent bg-muted/65 pl-3.5 pr-9 focus-visible:border-primary focus-visible:bg-card"
                            />
                            {usernameOk && !fieldErrors.username && (
                              <Check
                                className="pointer-events-none absolute right-3 size-4 text-success"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                          {fieldErrors.username && (
                            <p
                              id="register-username-error"
                              className="flex items-center gap-1.5 text-xs font-medium text-destructive"
                            >
                              <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                              <span>{fieldErrors.username}</span>
                            </p>
                          )}
                        </div>
                      </div>
                    </>
                  )}

                  {/* Email (Gmail) */}
                  <div className="space-y-1.5">
                    <Label
                      htmlFor={mode === "register" ? "register-email" : "login-email"}
                      className="text-sm font-semibold"
                    >
                      Alamat Email (Gmail){" "}
                      <span aria-hidden="true" className="text-destructive">
                        *
                      </span>
                    </Label>
                    <div className="relative flex items-center">
                      <Input
                        ref={emailRef}
                        id={mode === "register" ? "register-email" : "login-email"}
                        name="email"
                        type="email"
                        inputMode="email"
                        autoComplete={mode === "register" ? "email" : "username"}
                        spellCheck={false}
                        autoCapitalize="none"
                        autoCorrect="off"
                        enterKeyHint={mode === "forgot" ? "done" : "next"}
                        placeholder="nama@gmail.com"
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
                        className="auth-input min-h-12 rounded-xl border-transparent bg-muted/65 pl-3.5 pr-10 focus-visible:border-primary focus-visible:bg-card"
                      />
                      {mode === "register" && emailOk && !fieldErrors.email && (
                        <Check
                          className="pointer-events-none absolute right-3 size-4 text-success"
                          aria-hidden="true"
                        />
                      )}
                    </div>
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

                  {/* Password */}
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
                          Kata Sandi{" "}
                          <span aria-hidden="true" className="text-destructive">
                            *
                          </span>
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
                          id="register-password-rules"
                          className="text-xs leading-relaxed text-muted-foreground"
                        >
                          <span className={pwChecks.length ? "font-semibold text-foreground" : ""}>
                            Minimal 8 karakter, maks. 64 karakter.
                          </span>{" "}
                          <span className={pwChecks.upper ? "font-semibold text-foreground" : ""}>
                            Huruf besar,
                          </span>{" "}
                          <span className={pwChecks.lower ? "font-semibold text-foreground" : ""}>
                            huruf kecil,
                          </span>{" "}
                          <span className={pwChecks.number ? "font-semibold text-foreground" : ""}>
                            angka,
                          </span>{" "}
                          dan{" "}
                          <span className={pwChecks.symbol ? "font-semibold text-foreground" : ""}>
                            simbol.
                          </span>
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
                          maxLength={mode === "register" ? 64 : undefined}
                          pattern={
                            mode === "register"
                              ? "(?=.*\\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[\\W_]).{8,64}"
                              : undefined
                          }
                          enterKeyHint="done"
                          placeholder={
                            mode === "register"
                              ? "Buat kata sandi kuat"
                              : "Masukkan kata sandi"
                          }
                          required
                          disabled={isBusy}
                          value={password}
                          onChange={(e) =>
                            handleFieldChange(
                              "password",
                              e.target.value,
                              setPassword
                            )
                          }
                          onBlur={(e) =>
                            handleFieldBlur("password", e.target.value)
                          }
                          aria-invalid={fieldErrors.password ? "true" : "false"}
                          aria-describedby={
                            [
                              mode === "register" ? "register-password-rules" : "",
                              fieldErrors.password ? "auth-password-error" : "",
                            ]
                              .filter(Boolean)
                              .join(" ") || undefined
                          }
                          className="auth-input min-h-12 rounded-xl border-transparent bg-muted/65 pl-3.5 pr-12 focus-visible:border-primary focus-visible:bg-card"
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
                          className="absolute right-1.5 inline-flex size-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-background/60 hover:text-foreground"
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

                  {mode === "register" && (
                    <div className="flex items-start gap-2.5 pt-0.5">
                      <input
                        id={totpOptInId}
                        type="checkbox"
                        checked={setupTotpAfterRegister}
                        onChange={(e) =>
                          setSetupTotpAfterRegister(e.target.checked)
                        }
                        className="mt-0.5 size-4 shrink-0 rounded border-border accent-primary"
                      />
                      <label
                        htmlFor={totpOptInId}
                        className="cursor-pointer text-xs leading-relaxed text-muted-foreground"
                      >
                        Aktifkan{" "}
                        <span className="font-semibold text-foreground">
                          Authenticator App (2FA QR Code)
                        </span>{" "}
                        langsung setelah mendaftar
                      </label>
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
                    ) : mode === "register" ? (
                      <span>Lanjutkan</span>
                    ) : mode === "login" ? (
                      <>
                        <Lock data-icon="inline-start" />
                        <span>Masuk</span>
                      </>
                    ) : (
                      <>
                        <KeyRound data-icon="inline-start" />
                        <span>Kirim Tautan Pemulihan</span>
                      </>
                    )}
                  </Button>

                  {mode === "forgot" ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => switchMode("login")}
                      className="min-h-11 w-full rounded-xl font-semibold"
                    >
                      <ArrowLeft data-icon="inline-start" />
                      <span>Kembali ke Halaman Masuk</span>
                    </Button>
                  ) : (
                    <p className="text-center text-sm text-muted-foreground">
                      {mode === "register"
                        ? "Sudah punya akun? "
                        : "Belum punya akun? "}
                      <button
                        type="button"
                        onClick={() =>
                          switchMode(mode === "register" ? "login" : "register")
                        }
                        className="font-bold text-primary hover:underline"
                      >
                        {mode === "register" ? "Masuk" : "Daftar dengan Gmail"}
                      </button>
                    </p>
                  )}
                </form>
              )}

              {!mfaChallenge && !postRegisterMfa && mode !== "forgot" && (
                <>
                  <div className="relative py-1">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t border-border" />
                    </div>
                    <div className="relative flex justify-center text-xs">
                      <span className="bg-card px-3 font-medium text-muted-foreground">
                        Atau
                      </span>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    disabled={isBusy}
                    onClick={handleGoogleOAuth}
                    className="min-h-12 w-full rounded-xl border-border bg-card text-sm font-bold text-foreground shadow-2xs hover:bg-muted/50"
                  >
                    {isGoogleLoading ? (
                      <>
                        <Spinner />
                        <span>Menghubungkan ke Google...</span>
                      </>
                    ) : (
                      <>
                        <GoogleLogoMark />
                        <span>
                          {mode === "register"
                            ? "Daftar dengan Google"
                            : "Masuk dengan Google"}
                        </span>
                      </>
                    )}
                  </Button>
                </>
              )}

              <p className="pt-1 text-center text-xs leading-relaxed text-muted-foreground">
                Dengan mendaftar atau masuk, Anda menyetujui{" "}
                <a
                  href={resolvePublicUrl("privacy")}
                  className="font-semibold text-primary hover:underline"
                >
                  Kebijakan Privasi
                </a>{" "}
                dan{" "}
                <a
                  href={resolvePublicUrl("terms")}
                  className="font-semibold text-primary hover:underline"
                >
                  Ketentuan Layanan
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
              Persiapan Terstruktur Menuju{" "}
              <span className="text-primary">NIP 2026</span>
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
              Setiap sesi Tryout CAT 110 soal, progres Drilling per submateri, dan kalibrasi jalur Anda tersimpan otomatis di akun Anda dengan perlindungan Authenticator 2FA.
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
              <h2 className="text-sm font-bold">Keamanan 2FA Authenticator</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Lindungi akun dengan kode OTP 6 digit dari Google Authenticator atau Authy.
              </p>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
