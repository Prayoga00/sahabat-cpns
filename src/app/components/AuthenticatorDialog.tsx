import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
} from "lucide-react";
import {
  type FormEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import {
  AuthClientError,
  enrollAuthenticatorTotp,
  fetchCurrentSession,
  unenrollAuthenticatorTotp,
  verifyAuthenticatorOtp,
} from "@/app/lib/auth-client";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import type { AuthMfaEnrollResponse, AuthSuccessResponse } from "@/types/api";

/**
 * Shared single-input 6-digit TOTP form aligned with `sms-otp-form` & `forms`:
 * uses `type="text"`, `inputMode="numeric"`, `autoComplete="one-time-code"`,
 * hint positioned above the input, and >=1rem font size to prevent iOS zoom.
 */
export function TotpVerifyForm({
  factorId,
  submitLabel = "Verifikasi Kode OTP",
  hintText = "Buka aplikasi Google Authenticator atau Authy, lalu masukkan 6 digit kode yang sedang aktif (berubah setiap 30 detik).",
  secondaryLabel,
  onSecondaryAction,
  onVerified,
  autoFocus = false,
}: {
  factorId: string;
  submitLabel?: string;
  hintText?: string;
  secondaryLabel?: string;
  onSecondaryAction?: () => void;
  onVerified: (res: AuthSuccessResponse) => void | Promise<void>;
  autoFocus?: boolean;
}) {
  const [code, setCode] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();

  useEffect(() => {
    if (!autoFocus) return undefined;
    const id = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(id);
  }, [autoFocus]);

  const handleCodeChange = (raw: string) => {
    const digitsOnly = raw.replace(/\D+/g, "").slice(0, 6);
    setCode(digitsOnly);
    if (errorMsg) setErrorMsg(null);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    const normalized = code.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(normalized)) {
      setErrorMsg("Masukkan tepat 6 digit angka dari aplikasi Authenticator.");
      inputRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await verifyAuthenticatorOtp({
        factorId,
        code: normalized,
      });
      setCode("");
      await onVerified(res);
    } catch (err) {
      const msg =
        err instanceof AuthClientError
          ? err.message
          : "Kode OTP tidak cocok atau sudah kedaluwarsa. Coba kode terbaru.";
      setErrorMsg(msg);
      inputRef.current?.focus();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form noValidate method="POST" onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor={inputId} className="text-sm font-semibold">
          Kode Verifikasi 6 Digit{" "}
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        </Label>
        {/* Place hint above the input so virtual keyboards & autofill bars never obscure it */}
        <p id={hintId} className="text-xs leading-relaxed text-muted-foreground">
          {hintText}
        </p>
        <Input
          ref={inputRef}
          id={inputId}
          name="otp"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="none"
          enterKeyHint="done"
          placeholder="000000"
          required
          disabled={isSubmitting}
          value={code}
          onChange={(e) => handleCodeChange(e.target.value)}
          aria-invalid={errorMsg ? "true" : "false"}
          aria-describedby={[hintId, errorMsg ? errorId : ""].filter(Boolean).join(" ")}
          className="auth-input min-h-12 rounded-xl px-4 text-center font-mono text-xl font-bold tracking-[0.4em]"
        />
        {errorMsg && (
          <p
            id={errorId}
            role="alert"
            className="flex items-center gap-1.5 text-xs font-medium text-destructive"
          >
            <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </p>
        )}
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {secondaryLabel && onSecondaryAction && (
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={onSecondaryAction}
            className="min-h-11 rounded-xl font-semibold"
          >
            {secondaryLabel}
          </Button>
        )}
        <Button
          type="submit"
          disabled={isSubmitting}
          className="min-h-11 flex-1 rounded-xl font-bold sm:flex-initial"
        >
          {isSubmitting ? (
            <>
              <Spinner />
              <span>Memverifikasi...</span>
            </>
          ) : (
            <>
              <ShieldCheck data-icon="inline-start" />
              <span>{submitLabel}</span>
            </>
          )}
        </Button>
      </div>
    </form>
  );
}

/**
 * Reusable copyable secret/credential field with accessible status announcement outside button.
 */
export function CopyableValueRow({
  label,
  value,
  copyAriaLabel,
  mono = true,
}: {
  label: string;
  value: string;
  copyAriaLabel: string;
  mono?: boolean;
}) {
  const [copyStatus, setCopyStatus] = useState<"" | "copied" | "failed">("");
  const timerRef = useRef<number | null>(null);
  const valueId = useId();

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    try {
      await navigator.clipboard.writeText(value);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
    timerRef.current = window.setTimeout(() => {
      setCopyStatus("");
    }, 2200);
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
        <span role="status" className="text-[11px] font-semibold text-primary">
          {copyStatus === "copied"
            ? "Tersalin"
            : copyStatus === "failed"
              ? "Gagal menyalin"
              : ""}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2">
        <code
          id={valueId}
          className={
            mono
              ? "min-w-0 flex-1 break-all font-mono text-xs font-semibold text-foreground select-all"
              : "min-w-0 flex-1 break-all text-xs font-semibold text-foreground select-all"
          }
        >
          {value}
        </code>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleCopy}
          aria-label={copyAriaLabel}
          className="min-h-8 shrink-0 rounded-lg px-2.5 text-xs font-semibold"
        >
          {copyStatus === "copied" ? (
            <Check className="size-3.5 text-success" aria-hidden="true" />
          ) : (
            <Copy className="size-3.5" aria-hidden="true" />
          )}
          <span aria-hidden="true">
            {copyStatus === "copied" ? "Tersalin" : "Salin"}
          </span>
        </Button>
      </div>
    </div>
  );
}

/**
 * Shared QR Code + Base32 secret enrollment block used both inside LoginPage (after Gmail generation)
 * and inside Portal Security Dialog.
 */
export function AuthenticatorQrSetupCard({
  enrollment,
  userEmail,
  onVerified,
  onCancel,
  submitLabel = "Verifikasi & Aktifkan 2FA",
  secondaryLabel = "Lewati Dulu",
}: {
  enrollment: AuthMfaEnrollResponse;
  userEmail?: string;
  onVerified: (res: AuthSuccessResponse) => void | Promise<void>;
  onCancel?: () => void;
  submitLabel?: string;
  secondaryLabel?: string;
}) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border/80 bg-muted/35 p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-foreground">
          <QrCode className="size-4 text-primary" aria-hidden="true" />
          <span>1. Pindai QR Code dengan Aplikasi Authenticator</span>
        </div>

        <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
          <div className="inline-flex shrink-0 items-center justify-center rounded-2xl border border-border bg-white p-3 shadow-xs">
            <img
              src={enrollment.qrCode}
              alt={`QR Code Authenticator untuk ${userEmail || "akun Sahabat CPNS"}`}
              width={160}
              height={160}
              className="size-40 object-contain"
            />
          </div>

          <div className="w-full min-w-0 flex-1 space-y-3">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Gunakan{" "}
              <span className="font-semibold text-foreground">
                Google Authenticator
              </span>
              ,{" "}
              <span className="font-semibold text-foreground">Authy</span>, atau{" "}
              <span className="font-semibold text-foreground">1Password</span>,
              lalu pindai QR di samping atau masukkan kunci manual ini:
            </p>
            <CopyableValueRow
              label="Kunci Rahasia Manual (Base32)"
              value={enrollment.secret}
              copyAriaLabel="Salin kunci rahasia Authenticator Base32"
            />
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-border/80 bg-card p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-foreground">
          <KeyRound className="size-4 text-primary" aria-hidden="true" />
          <span>2. Masukkan Kode OTP Pertama untuk Aktivasi</span>
        </div>
        <TotpVerifyForm
          factorId={enrollment.factorId}
          submitLabel={submitLabel}
          secondaryLabel={onCancel ? secondaryLabel : undefined}
          onSecondaryAction={onCancel}
          onVerified={onVerified}
        />
      </div>
    </div>
  );
}

export function AuthenticatorDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (nextOpen: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const { data: session, refetch } = useQuery({
    queryKey: ["auth-session"],
    queryFn: fetchCurrentSession,
    staleTime: 10_000,
    enabled: open,
  });

  const [enrollment, setEnrollment] = useState<AuthMfaEnrollResponse | null>(
    null
  );
  const [isEnrolling, setIsEnrolling] = useState(false);
  const [confirmDisableId, setConfirmDisableId] = useState<string | null>(null);
  const [isDisabling, setIsDisabling] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const verifiedFactors = (session?.mfaFactors ?? []).filter(
    (f) => f.status === "verified"
  );
  const isMfaEnabled = Boolean(session?.mfaEnabled && verifiedFactors.length > 0);
  const userEmail = session?.user?.email ?? "";

  useEffect(() => {
    if (!open) {
      setEnrollment(null);
      setConfirmDisableId(null);
      setActionError(null);
    }
  }, [open]);

  const handleStartEnroll = async () => {
    setActionError(null);
    setIsEnrolling(true);
    try {
      const enrolled = await enrollAuthenticatorTotp(
        "Google Authenticator / Authy"
      );
      setEnrollment(enrolled);
    } catch (err) {
      const msg =
        err instanceof AuthClientError
          ? err.message
          : "Gagal menyiapkan QR Code Authenticator.";
      setActionError(msg);
    } finally {
      setIsEnrolling(false);
    }
  };

  const handleVerifiedSuccess = async (res: AuthSuccessResponse) => {
    setEnrollment(null);
    setActionError(null);
    queryClient.setQueryData(["auth-session"], (prev: unknown) => {
      const prevObj =
        prev && typeof prev === "object"
          ? (prev as Record<string, unknown>)
          : {};
      return {
        ...prevObj,
        authenticated: true,
        mfaEnabled: true,
        aal: "aal2",
        user: res.user,
        appliedRegulation: res.appliedRegulation,
      };
    });
    await refetch();
    await queryClient.invalidateQueries({ queryKey: ["auth-session"] });
    toast.success("Authenticator 2FA aktif! Akun Anda kini dilindungi kode OTP.");
  };

  const handleUnenroll = async (factorId: string) => {
    setActionError(null);
    setIsDisabling(true);
    try {
      await unenrollAuthenticatorTotp(factorId);
      setConfirmDisableId(null);
      await refetch();
      await queryClient.invalidateQueries({ queryKey: ["auth-session"] });
      toast.success("Authenticator 2FA berhasil dinonaktifkan.");
    } catch (err) {
      const msg =
        err instanceof AuthClientError
          ? err.message
          : "Gagal menonaktifkan Authenticator 2FA.";
      setActionError(msg);
    } finally {
      setIsDisabling(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl p-5 sm:max-w-lg sm:p-6">
        <DialogHeader className="gap-2 pr-6 text-left">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="secondary"
              className="gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
            >
              <Smartphone className="size-3.5 text-primary" aria-hidden="true" />
              <span>Keamanan 2FA (TOTP)</span>
            </Badge>
            <Badge
              variant="outline"
              className={
                isMfaEnabled
                  ? "border-success/40 bg-success/10 text-success"
                  : "text-muted-foreground"
              }
            >
              {isMfaEnabled ? "Aktif (AAL2)" : "Belum Aktif"}
            </Badge>
          </div>
          <DialogTitle className="text-lg font-extrabold tracking-tight">
            Authenticator App untuk Akun Anda
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed sm:text-sm">
            Lindungi akun{" "}
            <span className="font-semibold text-foreground">
              {userEmail || "Sahabat CPNS"}
            </span>{" "}
            menggunakan kode OTP 6 digit dari Google Authenticator, Authy, atau
            pengelola sandi.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-1">
          {actionError && (
            <Alert variant="destructive" role="alert">
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertTitle>Gagal Memproses 2FA</AlertTitle>
              <AlertDescription>{actionError}</AlertDescription>
            </Alert>
          )}

          {isMfaEnabled && !enrollment && (
            <div className="space-y-4">
              <Alert className="border-success/40 bg-success/10">
                <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
                <AlertTitle className="text-foreground">
                  Verifikasi Dua Langkah Aktif
                </AlertTitle>
                <AlertDescription className="text-xs leading-relaxed text-muted-foreground">
                  Setiap kali masuk portal dengan email/kata sandi, sistem akan
                  meminta kode OTP 6 digit dari Authenticator Anda.
                </AlertDescription>
              </Alert>

              <div className="space-y-2.5">
                {verifiedFactors.map((factor) => (
                  <div
                    key={factor.id}
                    className="rounded-xl border border-border bg-card p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                          <ShieldCheck className="size-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-foreground">
                            {factor.friendlyName || "Authenticator App"}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            Status: Terverifikasi · TOTP 30 detik
                          </p>
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className="shrink-0 border-success/40 text-[11px] text-success"
                      >
                        Aktif
                      </Badge>
                    </div>

                    {confirmDisableId === factor.id ? (
                      <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 space-y-2.5">
                        <p className="flex items-start gap-2 text-xs text-foreground">
                          <ShieldAlert
                            className="mt-0.5 size-4 shrink-0 text-destructive"
                            aria-hidden="true"
                          />
                          <span>
                            Yakin ingin menonaktifkan Authenticator ini? Login
                            berikutnya tidak akan meminta kode OTP.
                          </span>
                        </p>
                        <div className="flex flex-wrap justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isDisabling}
                            onClick={() => setConfirmDisableId(null)}
                            className="min-h-9 rounded-lg font-semibold"
                          >
                            Batal
                          </Button>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            disabled={isDisabling}
                            onClick={() => handleUnenroll(factor.id)}
                            className="min-h-9 rounded-lg font-bold"
                          >
                            {isDisabling ? (
                              <>
                                <Spinner />
                                <span>Menonaktifkan...</span>
                              </>
                            ) : (
                              <>
                                <Trash2 data-icon="inline-start" />
                                <span>Ya, Nonaktifkan</span>
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setConfirmDisableId(factor.id)}
                        className="min-h-9 w-full rounded-xl border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive font-semibold"
                      >
                        <Trash2 data-icon="inline-start" />
                        <span>Nonaktifkan Authenticator 2FA</span>
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {!isMfaEnabled && !enrollment && (
            <div className="space-y-4">
              <div className="rounded-xl border border-border/80 bg-muted/35 p-4 space-y-2.5 text-xs leading-relaxed text-muted-foreground">
                <p className="font-bold text-foreground">
                  Cara kerja Authenticator App (TOTP):
                </p>
                <ul className="list-disc space-y-1 pl-4">
                  <li>
                    Klik tombol di bawah untuk membuat QR Code unik akun Anda.
                  </li>
                  <li>
                    Pindai menggunakan Google Authenticator / Authy / 1Password.
                  </li>
                  <li>
                    Masukkan kode 6 digit untuk memverifikasi dan mengaktifkan
                    proteksi AAL2.
                  </li>
                </ul>
              </div>

              <Button
                type="button"
                disabled={isEnrolling}
                onClick={handleStartEnroll}
                className="min-h-11 w-full rounded-xl font-bold"
              >
                {isEnrolling ? (
                  <>
                    <Spinner />
                    <span>Menyiapkan QR Code...</span>
                  </>
                ) : (
                  <>
                    <QrCode data-icon="inline-start" />
                    <span>Aktifkan Authenticator App (Buat QR Code)</span>
                  </>
                )}
              </Button>
            </div>
          )}

          {enrollment && (
            <AuthenticatorQrSetupCard
              enrollment={enrollment}
              userEmail={userEmail}
              onVerified={handleVerifiedSuccess}
              secondaryLabel="Batal"
              onCancel={() => {
                setEnrollment(null);
                setActionError(null);
              }}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
