import { ArrowRight, Check, Layers, ShieldCheck, Sparkles } from "lucide-react";
import { useId, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

export type FlexibleTierId =
  | "satuan-1"
  | "bundling-3"
  | "bundling-6"
  | "bundling-12";

export interface FlexibleTryoutTier {
  id: FlexibleTierId;
  label: string;
  packageCountLabel: string;
  drillingBenefit: string;
  priceDisplay: string;
  priceNumeric: number;
  helperNote: string;
  targetPath: string;
}

export const FLEXIBLE_TRYOUT_TIERS: readonly FlexibleTryoutTier[] = [
  {
    id: "satuan-1",
    label: "Satuan 1 Paket",
    packageCountLabel: "1 Paket Try Out pilihan",
    drillingBenefit: "1x drilling soal",
    priceDisplay: "Rp 15.000",
    priceNumeric: 15000,
    helperNote: "Pembelian satuan fleksibel + 1x drilling soal",
    targetPath: "/tryout",
  },
  {
    id: "bundling-3",
    label: "Bundling 3 Paket",
    packageCountLabel: "3 Paket Try Out pilihan (Part 1–3)",
    drillingBenefit: "12x drilling soal",
    priceDisplay: "Rp 15.000",
    priceNumeric: 15000,
    helperNote: "Seri Bundling 3 TO SKD + bonus 12x drilling soal",
    targetPath: "/tryout/bundling/bundling-3-to-skd",
  },
  {
    id: "bundling-6",
    label: "Bundling 6 Paket",
    packageCountLabel: "6 Paket Try Out pilihan (Part 4–9)",
    drillingBenefit: "30x drilling soal",
    priceDisplay: "Rp 30.000",
    priceNumeric: 30000,
    helperNote: "Seri Bundling 6 TO SKD + bonus 30x drilling soal",
    targetPath: "/tryout/bundling/bundling-6-to-skd",
  },
  {
    id: "bundling-12",
    label: "Bundling 12 Paket",
    packageCountLabel: "12 Paket Try Out pilihan (Part 10–21)",
    drillingBenefit: "Drilling soal sepuasnya",
    priceDisplay: "Rp 55.000",
    priceNumeric: 55000,
    helperNote: "Seri Bundling 12 TO SKD + drilling soal sepuasnya",
    targetPath: "/tryout/bundling/bundling-12-to-skd",
  },
] as const;

export interface PricingSelectionPayload {
  planId: "free-trial" | "tryout-flexible" | "all-access";
  planName: string;
  priceDisplay: string;
  priceLabel: string;
  tier?: FlexibleTryoutTier;
}

export interface PricingSectionProps {
  className?: string;
  initialTierId?: FlexibleTierId;
  headingLevel?: "h1" | "h2";
  onSelectPlan?: (selection: PricingSelectionPayload) => void;
}

interface FeatureLineProps {
  children: React.ReactNode;
  emphasized?: boolean;
}

function FeatureLine({ children, emphasized = false }: FeatureLineProps) {
  return (
    <li className="flex items-start gap-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full border",
          emphasized
            ? "border-blue-200 bg-blue-600 text-white dark:border-blue-500/40 dark:bg-blue-500"
            : "border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-400"
        )}
      >
        <Check className="size-3.5 stroke-[2.5]" />
      </span>
      <span>{children}</span>
    </li>
  );
}

/**
 * Komponen Pricing Section utama Sahabat CPNS:
 * 3 kolom paket (Coba Gratis, Paket Try Out interaktif, Paket Lengkap All-Access)
 * dengan dominasi latar putih bersih serta aksen biru cerah & biru navy.
 */
export function PricingSection({
  className,
  initialTierId = "satuan-1",
  headingLevel = "h2",
  onSelectPlan,
}: PricingSectionProps) {
  const headingId = useId();
  const tierPriceStatusId = useId();
  const [selectedTierId, setSelectedTierId] =
    useState<FlexibleTierId>(initialTierId);

  const activeTier =
    FLEXIBLE_TRYOUT_TIERS.find((tier) => tier.id === selectedTierId) ??
    FLEXIBLE_TRYOUT_TIERS[0]!;

  const HeadingTag = headingLevel;
  const CardHeadingTag = headingLevel === "h1" ? "h2" : "h3";

  const handleSelectFree = () => {
    onSelectPlan?.({
      planId: "free-trial",
      planName: "Coba Gratis",
      priceDisplay: "Rp 0",
      priceLabel: "Gratis selamanya",
    });
  };

  const handleSelectFlexible = () => {
    onSelectPlan?.({
      planId: "tryout-flexible",
      planName: `Paket Try Out (${activeTier.label})`,
      priceDisplay: activeTier.priceDisplay,
      priceLabel: activeTier.packageCountLabel,
      tier: activeTier,
    });
  };

  const handleSelectAllAccess = () => {
    onSelectPlan?.({
      planId: "all-access",
      planName: "Paket Lengkap All-Access",
      priceDisplay: "Rp 99.000",
      priceLabel: "Sekali bayar, akses penuh",
    });
  };

  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        "w-full rounded-3xl bg-white px-4 py-12 text-slate-900 sm:px-6 lg:px-10 lg:py-16 dark:bg-slate-950 dark:text-slate-50",
        className
      )}
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-10 lg:gap-12">
        {/* Header Section */}
        <header className="mx-auto flex max-w-3xl flex-col items-center gap-3 text-center">
          <HeadingTag
            id={headingId}
            className="font-heading text-2xl font-extrabold tracking-tight text-[#0B1E40] sm:text-3xl lg:text-4xl dark:text-white"
          >
            Pilih Paket Belajar Sesuai Target Lolos CPNS
          </HeadingTag>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
            Mulai dari simulasi gratis hingga akses penuh seluruh paket Try Out,
            pembahasan lengkap, dan drilling soal TIU.
          </p>
        </header>

        {/* Grid 3 Kolom Pricing Cards */}
        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-3 lg:gap-8">
          {/* 1. Kartu Pertama — Paket Gratis */}
          <Card className="flex h-full flex-col justify-between gap-0 rounded-2xl border border-slate-200/90 bg-white p-0 shadow-xs ring-0 transition-shadow duration-200 hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-1 flex-col">
              <CardHeader className="flex flex-col gap-2 px-6 pt-6 pb-4">
                <CardTitle className="font-heading text-xl font-bold text-[#0B1E40] dark:text-white">
                  <CardHeadingTag>Coba Gratis</CardHeadingTag>
                </CardTitle>
                <CardDescription className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Kenali alur simulasi CAT SKD sebelum mulai berlatih intensif.
                </CardDescription>
              </CardHeader>

              <CardContent className="flex flex-1 flex-col gap-6 px-6 pb-6">
                {/* Blok Harga */}
                <div className="flex flex-col gap-1 border-b border-slate-100 pb-5 dark:border-slate-800">
                  <div className="flex items-baseline gap-2">
                    <span className="font-heading text-4xl font-extrabold tracking-tight text-[#0B1E40] tabular-nums dark:text-white">
                      Rp 0
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                    Gratis selamanya
                  </span>
                </div>

                {/* Daftar Fitur */}
                <ul className="flex flex-col gap-3.5" aria-label="Fitur paket Coba Gratis">
                  <FeatureLine>
                    Gratis akses{" "}
                    <strong className="font-semibold text-[#0B1E40] dark:text-white">
                      1 Paket Try Out khusus Paket Nomor 1
                    </strong>
                  </FeatureLine>
                  <FeatureLine>
                    Simulasi sistem CAT dengan penghitung waktu asli
                  </FeatureLine>
                  <FeatureLine>
                    Skor hasil ujian dan evaluasi ambang batas kelulusan
                  </FeatureLine>
                </ul>
              </CardContent>
            </div>

            <CardFooter className="mt-auto border-0 bg-transparent px-6 pt-2 pb-6">
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={handleSelectFree}
                className="min-h-11 w-full rounded-xl border-2 border-blue-600 bg-white font-bold text-blue-600 hover:bg-blue-50 hover:text-blue-700 dark:border-blue-500 dark:bg-transparent dark:text-blue-400 dark:hover:bg-blue-950/60"
              >
                Mulai TO Gratis
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Button>
            </CardFooter>
          </Card>

          {/* 2. Kartu Kedua — Paket Try Out Fleksibel dengan Selector Interaktif */}
          <Card className="flex h-full flex-col justify-between gap-0 rounded-2xl border border-slate-200/90 bg-white p-0 shadow-xs ring-0 transition-shadow duration-200 hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-1 flex-col">
              <CardHeader className="flex flex-col gap-2 px-6 pt-6 pb-4">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="font-heading text-xl font-bold text-[#0B1E40] dark:text-white">
                    <CardHeadingTag>Paket Try Out</CardHeadingTag>
                  </CardTitle>
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    <Layers className="size-3 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                    Fleksibel
                  </span>
                </div>
                <CardDescription className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Pilih pembelian satuan atau bundling paket sesuai kebutuhan latihan.
                </CardDescription>
              </CardHeader>

              <CardContent className="flex flex-1 flex-col gap-5 px-6 pb-6">
                {/* Selector Pill Interaktif */}
                <div className="flex flex-col gap-2">
                  <span
                    id={`${tierPriceStatusId}-label`}
                    className="text-xs font-semibold text-slate-600 dark:text-slate-400"
                  >
                    Pilih opsi paket Try Out:
                  </span>
                  <ToggleGroup
                    type="single"
                    value={selectedTierId}
                    onValueChange={(val) => {
                      if (val) setSelectedTierId(val as FlexibleTierId);
                    }}
                    aria-labelledby={`${tierPriceStatusId}-label`}
                    className="grid w-full grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-100/90 p-1.5 dark:border-slate-800 dark:bg-slate-800/70"
                  >
                    {FLEXIBLE_TRYOUT_TIERS.map((tier) => {
                      const isActive = tier.id === selectedTierId;
                      return (
                        <ToggleGroupItem
                          key={tier.id}
                          value={tier.id}
                          aria-label={`${tier.label} (${tier.priceDisplay})`}
                          className={cn(
                            "h-auto min-h-10 w-full justify-center gap-1 rounded-lg border px-2 py-2 text-xs font-semibold whitespace-nowrap transition-all",
                            isActive
                              ? "border-blue-600 bg-white text-blue-700 shadow-xs hover:bg-white hover:text-blue-700 data-[state=on]:bg-white data-[state=on]:text-blue-700 dark:border-blue-400 dark:bg-slate-900 dark:text-blue-300 dark:data-[state=on]:bg-slate-900"
                              : "border-transparent bg-transparent text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-900/50 dark:hover:text-white"
                          )}
                        >
                          {isActive && (
                            <Check
                              aria-hidden="true"
                              className="size-3 shrink-0 stroke-[2.75]"
                            />
                          )}
                          <span>{tier.label}</span>
                        </ToggleGroupItem>
                      );
                    })}
                  </ToggleGroup>
                </div>

                {/* Harga & Keterangan Dinamis */}
                <div
                  id={tierPriceStatusId}
                  aria-live="polite"
                  className="flex flex-col gap-1.5 border-b border-slate-100 pb-5 dark:border-slate-800"
                >
                  <div className="flex items-baseline gap-2">
                    <span className="font-heading text-4xl font-extrabold tracking-tight text-[#0B1E40] tabular-nums dark:text-white">
                      {activeTier.priceDisplay}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant="secondary"
                      className="rounded-full border border-blue-200/80 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300"
                    >
                      {activeTier.packageCountLabel}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="rounded-full border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-[#0B1E40] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      {activeTier.drillingBenefit}
                    </Badge>
                  </div>
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {activeTier.helperNote}
                  </p>
                </div>

                {/* Daftar Fitur */}
                <ul className="flex flex-col gap-3.5" aria-label="Fitur Paket Try Out">
                  <FeatureLine>
                    Akses paket Try Out CAT SKD sesuai jumlah pilihan (
                    <strong className="font-semibold text-[#0B1E40] dark:text-white">
                      {activeTier.label}
                    </strong>
                    )
                  </FeatureLine>
                  <FeatureLine>
                    Tambahan fitur{" "}
                    <strong className="font-semibold text-[#0B1E40] dark:text-white">
                      {activeTier.drillingBenefit}
                    </strong>{" "}
                    sesuai paket pilihan
                  </FeatureLine>
                  <FeatureLine>
                    <strong className="font-semibold text-[#0B1E40] dark:text-white">
                      Pembahasan lengkap
                    </strong>{" "}
                    setiap nomor soal Try Out
                  </FeatureLine>
                  <FeatureLine>
                    Analisis skor terperinci untuk subtes TWK, TIU, dan TKP
                  </FeatureLine>
                  <FeatureLine>
                    Paket lainnya tetap dapat dibeli terpisah seharga{" "}
                    <strong className="font-semibold text-[#0B1E40] dark:text-white">
                      Rp 15.000 per paket
                    </strong>
                  </FeatureLine>
                </ul>
              </CardContent>
            </div>

            <CardFooter className="mt-auto border-0 bg-transparent px-6 pt-2 pb-6">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={handleSelectFlexible}
                className="min-h-11 w-full rounded-xl border border-blue-200 bg-blue-50 font-bold text-blue-700 hover:bg-blue-100 hover:text-blue-800 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/70"
              >
                Pilih Paket TO
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Button>
            </CardFooter>
          </Card>

          {/* 3. Kartu Ketiga — Kartu Utama / Unggulan */}
          <Card className="relative flex h-full flex-col justify-between gap-0 rounded-2xl border-2 border-blue-600 bg-white p-0 shadow-xl shadow-blue-900/10 ring-0 dark:border-blue-500 dark:bg-slate-900 dark:shadow-blue-950/40">
            <div className="flex flex-1 flex-col">
              <CardHeader className="flex flex-col gap-2.5 border-b border-blue-100 bg-gradient-to-b from-blue-50 via-blue-50/80 to-blue-50/35 px-6 pt-6 pb-5 dark:border-blue-900/60 dark:from-blue-950/75 dark:via-blue-950/45 dark:to-slate-900">
                <div className="flex items-center justify-between gap-2">
                  <Badge className="rounded-full bg-blue-600 px-3 py-1 text-xs font-bold text-white shadow-xs hover:bg-blue-600 dark:bg-blue-500 dark:text-white">
                    <Sparkles className="size-3.5" aria-hidden="true" />
                    Rekomendasi Utama
                  </Badge>
                  <span className="text-xs font-bold text-blue-700 dark:text-blue-300">
                    All-Access
                  </span>
                </div>
                <CardTitle className="font-heading text-xl font-extrabold text-[#0B1E40] dark:text-white">
                  <CardHeadingTag>Paket Lengkap All-Access</CardHeadingTag>
                </CardTitle>
                <CardDescription className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  Akses menyeluruh untuk persiapan maksimal menghadapi seleksi CPNS.
                </CardDescription>
              </CardHeader>

              <CardContent className="flex flex-1 flex-col gap-6 px-6 pt-5 pb-6">
                {/* Blok Harga */}
                <div className="flex flex-col gap-1 border-b border-slate-100 pb-5 dark:border-slate-800">
                  <div className="flex items-baseline gap-2">
                    <span className="font-heading text-4xl font-extrabold tracking-tight text-[#0B1E40] tabular-nums dark:text-white">
                      Rp 99.000
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                    Sekali bayar, akses penuh
                  </span>
                </div>

                {/* Daftar Fitur */}
                <ul
                  className="flex flex-col gap-3.5"
                  aria-label="Fitur Paket Lengkap All-Access"
                >
                  <FeatureLine emphasized>
                    <strong className="font-semibold text-[#0B1E40] dark:text-white">
                      Akses semua Paket Try Out
                    </strong>{" "}
                    tanpa batas pilihan paket
                  </FeatureLine>
                  <FeatureLine emphasized>
                    <strong className="font-semibold text-[#0B1E40] dark:text-white">
                      Pembahasan lengkap
                    </strong>{" "}
                    untuk seluruh paket Try Out
                  </FeatureLine>
                  <FeatureLine emphasized>
                    <strong className="font-semibold text-[#0B1E40] dark:text-white">
                      Drilling semua jenis soal TIU
                    </strong>{" "}
                    meliputi Verbal, Numerik, dan Figural
                  </FeatureLine>
                  <FeatureLine emphasized>
                    <strong className="font-semibold text-[#0B1E40] dark:text-white">
                      Materi pembelajaran TIU
                    </strong>{" "}
                    terstruktur per sub-topik
                  </FeatureLine>
                  <FeatureLine emphasized>
                    Bebas mengulang latihan soal dan pembahasan kapan saja
                  </FeatureLine>
                </ul>
              </CardContent>
            </div>

            <CardFooter className="mt-auto border-0 bg-transparent px-6 pt-2 pb-6">
              <Button
                type="button"
                size="lg"
                onClick={handleSelectAllAccess}
                className="min-h-11 w-full rounded-xl bg-blue-600 font-bold text-white shadow-sm shadow-blue-600/25 hover:bg-blue-700 dark:bg-blue-500 dark:text-white dark:hover:bg-blue-600"
              >
                Ambil Paket Lengkap
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Button>
            </CardFooter>
          </Card>
        </div>

        {/* Catatan Bawah Section */}
        <footer className="flex items-center justify-center gap-2 text-center text-xs font-medium text-slate-600 sm:text-sm dark:text-slate-400">
          <ShieldCheck
            className="size-4 shrink-0 text-blue-600 dark:text-blue-400"
            aria-hidden="true"
          />
          <p>
            Akses paket aktif secara otomatis setelah pembayaran terkonfirmasi.
          </p>
        </footer>
      </div>
    </section>
  );
}
