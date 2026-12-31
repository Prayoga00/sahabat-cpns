import {
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { CheckoutDialog } from "@/app/components/CheckoutDialog";
import { EntitlementBar } from "@/app/components/EntitlementBar";
import {
  FLEXIBLE_TRYOUT_TIERS,
  PricingSection,
  type FlexibleTierId,
  type PricingSelectionPayload,
} from "@/app/components/PricingSection";
import { BILLING_BY_CODE, mapTierToBillingCode } from "@/app/lib/api-client";
import {
  buildLoginRedirectUrl,
  buildPostLoginPaketUrl,
} from "@/app/lib/auth-redirect";
import { resolvePublicUrl } from "@/app/lib/exam-helpers";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DEFAULT_MANDIRI_PACKAGE_ID } from "@/data/seed-data";
import type { PackageBillingCode } from "@/types/domain";

export interface PaketPageProps {
  isAuthenticated?: boolean;
}

export function PaketPage({ isAuthenticated = true }: PaketPageProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const tierParam = searchParams.get("tier");
  const initialTierId: FlexibleTierId = FLEXIBLE_TRYOUT_TIERS.some(
    (t) => t.id === tierParam
  )
    ? (tierParam as FlexibleTierId)
    : "satuan-1";
  const [selectedPlan, setSelectedPlan] =
    useState<PricingSelectionPayload | null>(null);
  const [checkoutCode, setCheckoutCode] =
    useState<PackageBillingCode | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    const rawCheckout = searchParams.get("checkout");
    if (!rawCheckout) return;
    const normalizedCode = rawCheckout.trim().toUpperCase() as PackageBillingCode;
    if (BILLING_BY_CODE.has(normalizedCode)) {
      setCheckoutCode(normalizedCode);
    }
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("checkout");
    setSearchParams(nextParams, { replace: true });
  }, [isAuthenticated, searchParams, setSearchParams]);

  const currentPaketPath = `${location.pathname}${location.search}`;

  const navigateOrPromptLogin = (
    targetPath: string,
    mode: "login" | "register" = "login"
  ) => {
    if (isAuthenticated) {
      navigate(targetPath);
      return;
    }
    navigate(buildLoginRedirectUrl(targetPath, { mode }));
  };

  const handleSelectPlan = (selection: PricingSelectionPayload) => {
    if (selection.planId === "free-trial") {
      if (!isAuthenticated) {
        toast.info("Masuk atau daftar gratis untuk memulai Try Out Paket #1.");
      } else {
        toast.success("Membuka Try Out Gratis — Paket Nomor 1");
      }
      navigateOrPromptLogin(`/tryout/${DEFAULT_MANDIRI_PACKAGE_ID}`);
      return;
    }
    if (isAuthenticated) {
      setCheckoutCode(
        mapTierToBillingCode(
          selection.tier?.id,
          selection.planId === "all-access"
        )
      );
      return;
    }
    setSelectedPlan(selection);
  };

  const selectedPlanBillingCode = selectedPlan
    ? mapTierToBillingCode(
        selectedPlan.tier?.id,
        selectedPlan.planId === "all-access"
      )
    : null;

  const postLoginCheckoutTarget = selectedPlan
    ? buildPostLoginPaketUrl({
        tierId: selectedPlan.tier?.id ?? (tierParam || undefined),
        checkoutCode: selectedPlanBillingCode,
      })
    : "/paket";

  const content = (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      {isAuthenticated ? (
        <EntitlementBar onQuickUpgrade={() => setCheckoutCode("ALL_ACCESS")} />
      ) : (
        <Alert className="rounded-2xl border-blue-200/90 bg-blue-50/80 text-slate-900 dark:border-blue-900/70 dark:bg-blue-950/35 dark:text-slate-100">
          <ShieldCheck
            className="size-4 text-blue-600 dark:text-blue-400"
            aria-hidden="true"
          />
          <AlertTitle className="font-heading font-bold text-[#0B1E40] dark:text-white">
            Mode Pratinjau Paket Belajar (Belum Masuk Akun)
          </AlertTitle>
          <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              Anda dapat membandingkan seluruh paket dan harga di sini. Masuk atau daftar gratis dengan Gmail terlebih dahulu agar transaksi QRIS dan kuota langsung aktif ke akun Anda.
            </span>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button
                asChild
                size="sm"
                className="min-h-9 rounded-lg bg-blue-600 font-bold text-white hover:bg-blue-700"
              >
                <Link to={buildLoginRedirectUrl(currentPaketPath)}>
                  Masuk Akun
                </Link>
              </Button>
              <Button
                asChild
                size="sm"
                variant="outline"
                className="min-h-9 rounded-lg border-blue-300 bg-white font-semibold text-blue-700 hover:bg-blue-50 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-300"
              >
                <Link
                  to={buildLoginRedirectUrl(currentPaketPath, {
                    mode: "register",
                  })}
                >
                  <UserPlus data-icon="inline-start" aria-hidden="true" />
                  Daftar Gratis
                </Link>
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      )}

      <PricingSection
        key={initialTierId}
        initialTierId={initialTierId}
        headingLevel={isAuthenticated ? "h2" : "h1"}
        onSelectPlan={handleSelectPlan}
        className="border border-slate-200/80 shadow-xs dark:border-slate-800"
      />

      {checkoutCode && (
        <CheckoutDialog
          open={Boolean(checkoutCode)}
          onOpenChange={(open) => {
            if (!open) setCheckoutCode(null);
          }}
          packageCode={checkoutCode}
        />
      )}

      <Dialog
        open={Boolean(selectedPlan)}
        onOpenChange={(open) => {
          if (!open) setSelectedPlan(null);
        }}
      >
        <DialogContent className="flex max-h-[92dvh] w-full flex-col gap-0 overflow-hidden rounded-2xl border-border/80 bg-card p-0 text-card-foreground shadow-xl sm:max-w-xl [&>[data-slot=dialog-close]]:top-3.5 [&>[data-slot=dialog-close]]:right-3.5">
          {selectedPlan && (
            <>
              <DialogHeader className="shrink-0 gap-2 border-b border-border/70 bg-primary/5 px-5 py-4 text-left dark:bg-primary/10 sm:px-6">
                <div className="flex items-center gap-2 pr-8">
                  <Badge>
                    {selectedPlan.planId === "all-access" ? (
                      <>
                        <Sparkles data-icon="inline-start" aria-hidden="true" />
                        Rekomendasi Utama
                      </>
                    ) : (
                      "Konfirmasi Paket Pilihan"
                    )}
                  </Badge>
                </div>
                <DialogTitle className="font-heading text-xl font-extrabold">
                  {selectedPlan.planName}
                </DialogTitle>
                <DialogDescription className="text-sm">
                  {selectedPlan.priceLabel} · Nominal pembayaran{" "}
                  <strong className="font-bold text-foreground tabular-nums">
                    {selectedPlan.priceDisplay}
                  </strong>
                </DialogDescription>
              </DialogHeader>

              <div className="px-5 py-4 sm:px-6 sm:py-5">
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Anda belum masuk ke akun portal. Silakan masuk atau daftar gratis dengan Gmail terlebih dahulu — setelah selesai, pembayaran QRIS{" "}
                  <strong className="font-semibold text-foreground">
                    {selectedPlan.planName}
                  </strong>{" "}
                  akan langsung terbuka untuk aktivasi otomatis.
                </p>
              </div>

              <DialogFooter className="mx-0 mb-0 shrink-0 flex-wrap gap-2.5 rounded-b-2xl border-t border-border/70 bg-muted/35 p-5 sm:px-6 sm:py-5">
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="rounded-xl bg-card px-4 font-semibold"
                  onClick={() => setSelectedPlan(null)}
                >
                  Tutup
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  className="rounded-xl px-4 font-semibold"
                  onClick={() => {
                    toast.info(
                      `Buat akun gratis untuk melanjutkan aktivasi ${selectedPlan.planName}.`
                    );
                    setSelectedPlan(null);
                    navigateOrPromptLogin(postLoginCheckoutTarget, "register");
                  }}
                >
                  <UserPlus data-icon="inline-start" aria-hidden="true" />
                  Daftar Gratis
                </Button>
                <Button
                  type="button"
                  size="lg"
                  className="rounded-xl px-5 font-bold"
                  onClick={() => {
                    toast.info(
                      `Masuk ke portal untuk melanjutkan QRIS ${selectedPlan.planName}.`
                    );
                    setSelectedPlan(null);
                    navigateOrPromptLogin(postLoginCheckoutTarget, "login");
                  }}
                >
                  Masuk &amp; Lanjutkan QRIS
                  <ArrowRight data-icon="inline-end" aria-hidden="true" />
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );

  if (isAuthenticated) {
    return content;
  }

  return (
    <div className="min-h-dvh bg-slate-50/70 text-slate-900 dark:bg-slate-950 dark:text-slate-50">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <a
            href={resolvePublicUrl("")}
            className="flex items-center gap-2.5 focus-visible:outline-2"
            aria-label="Sahabat CPNS — Beranda"
          >
            <img
              src={resolvePublicUrl("logos/logo-Sahabat-CPNS-logo-with-text-default.svg")}
              alt="Sahabat CPNS"
              className="h-8 w-auto dark:hidden"
            />
            <img
              src={resolvePublicUrl("logos/logo-Sahabat-CPNS-logo-with-text-black-white.svg")}
              alt="Sahabat CPNS"
              className="hidden h-8 w-auto dark:block"
            />
          </a>

          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <a href={resolvePublicUrl("")}>
                <ArrowLeft data-icon="inline-start" aria-hidden="true" />
                Beranda
              </a>
            </Button>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="hidden bg-white font-semibold sm:inline-flex dark:bg-slate-900"
            >
              <Link
                to={buildLoginRedirectUrl(currentPaketPath, { mode: "register" })}
              >
                Daftar Gratis
              </Link>
            </Button>
            <Button
              asChild
              size="sm"
              className="bg-blue-600 font-bold text-white hover:bg-blue-700"
            >
              <Link to={buildLoginRedirectUrl(currentPaketPath)}>
                Masuk Portal
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="px-4 py-8 sm:px-6 sm:py-12">{content}</main>
    </div>
  );
}
