import {
  ArrowLeft,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { CheckoutDialog } from "@/app/components/CheckoutDialog";
import { EntitlementBar } from "@/app/components/EntitlementBar";
import {
  FLEXIBLE_TRYOUT_TIERS,
  PricingSection,
  type FlexibleTierId,
  type PricingSelectionPayload,
} from "@/app/components/PricingSection";
import { mapTierToBillingCode } from "@/app/lib/api-client";
import { resolvePublicUrl } from "@/app/lib/exam-helpers";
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
  const [searchParams] = useSearchParams();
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

  const navigateOrPromptLogin = (targetPath: string) => {
    if (isAuthenticated) {
      navigate(targetPath);
      return;
    }
    const params = new URLSearchParams({ redirect: targetPath });
    navigate(`/login?${params.toString()}`);
  };

  const handleSelectPlan = (selection: PricingSelectionPayload) => {
    if (selection.planId === "free-trial") {
      toast.success("Membuka Try Out Gratis — Paket Nomor 1");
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

  const targetDestination =
    selectedPlan?.planId === "tryout-flexible"
      ? (selectedPlan.tier?.targetPath ?? "/tryout")
      : "/tryout";

  const content = (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      {isAuthenticated && (
        <EntitlementBar onQuickUpgrade={() => setCheckoutCode("ALL_ACCESS")} />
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
        <DialogContent className="flex max-h-[92dvh] w-full flex-col gap-0 overflow-hidden rounded-2xl border-border/80 bg-card p-0 text-card-foreground shadow-xl sm:max-w-lg [&>[data-slot=dialog-close]]:top-3.5 [&>[data-slot=dialog-close]]:right-3.5">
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
                  Silakan masuk ke portal akun Sahabat CPNS Anda untuk membuat
                  invoice QRIS dan mengaktifkan hak akses paket secara otomatis.
                </p>
              </div>

              <DialogFooter className="mx-0 mb-0 shrink-0 gap-3 rounded-b-2xl border-t border-border/70 bg-muted/35 p-5 sm:px-6 sm:py-5">
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="rounded-xl bg-card px-5 font-semibold"
                  onClick={() => setSelectedPlan(null)}
                >
                  Tutup
                </Button>
                <Button
                  type="button"
                  size="lg"
                  className="rounded-xl px-6 font-bold"
                  onClick={() => {
                    toast.success(
                      `Masuk ke portal untuk melanjutkan aktivasi ${selectedPlan.planName}.`
                    );
                    setSelectedPlan(null);
                    navigateOrPromptLogin("/paket");
                  }}
                >
                  Masuk &amp; Lanjutkan Aktivasi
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
              size="sm"
              className="bg-blue-600 font-bold text-white hover:bg-blue-700"
            >
              <Link to="/login?redirect=/paket">Masuk Portal</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="px-4 py-8 sm:px-6 sm:py-12">{content}</main>
    </div>
  );
}
