import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  FLEXIBLE_TRYOUT_TIERS,
  PricingSection,
  type FlexibleTierId,
  type PricingSelectionPayload,
} from "@/app/components/PricingSection";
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
    setSelectedPlan(selection);
  };

  const targetDestination =
    selectedPlan?.planId === "tryout-flexible"
      ? (selectedPlan.tier?.targetPath ?? "/tryout")
      : "/tryout";

  const content = (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PricingSection
        key={initialTierId}
        initialTierId={initialTierId}
        headingLevel={isAuthenticated ? "h2" : "h1"}
        onSelectPlan={handleSelectPlan}
        className="border border-slate-200/80 shadow-xs dark:border-slate-800"
      />

      <Dialog
        open={Boolean(selectedPlan)}
        onOpenChange={(open) => {
          if (!open) setSelectedPlan(null);
        }}
      >
        <DialogContent className="sm:max-w-lg rounded-2xl">
          {selectedPlan && (
            <>
              <DialogHeader className="gap-2">
                <div className="flex items-center gap-2">
                  <Badge className="rounded-full bg-blue-600 text-white hover:bg-blue-600">
                    {selectedPlan.planId === "all-access" ? (
                      <>
                        <Sparkles className="size-3" aria-hidden="true" />
                        Rekomendasi Utama
                      </>
                    ) : (
                      "Konfirmasi Paket Pilihan"
                    )}
                  </Badge>
                </div>
                <DialogTitle className="font-heading text-xl font-extrabold text-[#0B1E40] dark:text-white">
                  {selectedPlan.planName}
                </DialogTitle>
                <DialogDescription className="text-sm text-slate-600 dark:text-slate-300">
                  {selectedPlan.priceLabel} · Nominal pembayaran{" "}
                  <strong className="font-bold text-[#0B1E40] tabular-nums dark:text-white">
                    {selectedPlan.priceDisplay}
                  </strong>
                </DialogDescription>
              </DialogHeader>

              <div className="flex flex-col gap-3 rounded-xl border border-blue-100 bg-blue-50/70 p-4 text-sm dark:border-blue-900/50 dark:bg-blue-950/40">
                <div className="flex items-start gap-2.5 text-slate-700 dark:text-slate-200">
                  <CheckCircle2
                    className="mt-0.5 size-4 shrink-0 text-blue-600 dark:text-blue-400"
                    aria-hidden="true"
                  />
                  <span>
                    {selectedPlan.planId === "all-access"
                      ? "Mendapatkan akses seluruh paket Try Out, pembahasan lengkap, materi pembelajaran TIU terstruktur, dan drilling semua jenis soal TIU."
                      : `Mendapatkan akses ${selectedPlan.tier?.packageCountLabel ?? "Paket Try Out CAT SKD"} dan ${selectedPlan.tier?.drillingBenefit ?? "drilling soal"} lengkap dengan pembahasan per nomor serta analisis skor TWK, TIU, dan TKP.`}
                  </span>
                </div>
                <div className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                  <ShieldCheck
                    className="mt-0.5 size-4 shrink-0 text-blue-600 dark:text-blue-400"
                    aria-hidden="true"
                  />
                  <span>
                    Akses paket aktif secara otomatis setelah pembayaran
                    terkonfirmasi.
                  </span>
                </div>
              </div>

              <DialogFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSelectedPlan(null)}
                >
                  Tutup
                </Button>
                {selectedPlan.planId === "all-access" && (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setSelectedPlan(null);
                      navigateOrPromptLogin("/drilling");
                    }}
                  >
                    <Target data-icon="inline-start" aria-hidden="true" />
                    Buka Drilling TIU
                  </Button>
                )}
                <Button
                  type="button"
                  className="bg-blue-600 font-bold text-white hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600"
                  onClick={() => {
                    const msg = isAuthenticated
                      ? `Paket ${selectedPlan.planName} (${selectedPlan.priceDisplay}) dipilih. Silakan mulai simulasi.`
                      : `Masuk ke portal untuk melanjutkan aktivasi ${selectedPlan.planName}.`;
                    toast.success(msg);
                    setSelectedPlan(null);
                    navigateOrPromptLogin(targetDestination);
                  }}
                >
                  {isAuthenticated
                    ? "Lanjutkan ke Paket Try Out"
                    : "Masuk & Lanjutkan Aktivasi"}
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
