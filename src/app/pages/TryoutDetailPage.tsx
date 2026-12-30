import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  FileCheck2,
  Layers,
  Lock,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Unlock,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { CheckoutDialog } from "@/app/components/CheckoutDialog";
import { EntitlementBar } from "@/app/components/EntitlementBar";
import { TryoutBriefingDialog } from "@/app/components/TryoutBriefingDialog";
import {
  BILLING_CATALOG,
  fetchEntitlements,
  fetchPackages,
  fetchProfile,
  fetchRegulations,
  getBundleSeriesLabel,
  getTryoutModeLabel,
  isPackageUnlockedForUser,
  listAttempts,
  unlockTryoutPackage,
} from "@/app/lib/api-client";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { Skeleton } from "@/components/ui/skeleton";
import type { PackageBillingCode } from "@/types/domain";

export function TryoutDetailPage() {
  const { packageId } = useParams<{ packageId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [briefingOpen, setBriefingOpen] = useState(false);
  const [checkoutCode, setCheckoutCode] =
    useState<PackageBillingCode | null>(null);

  const { data: packages = [], isLoading: pkgLoading } = useQuery({
    queryKey: ["tryout-packages"],
    queryFn: fetchPackages,
  });

  const { data: entitlementsData } = useQuery({
    queryKey: ["entitlements"],
    queryFn: fetchEntitlements,
  });

  const { data: attempts = [] } = useQuery({
    queryKey: ["attempt-history"],
    queryFn: listAttempts,
  });

  const { data: profile } = useQuery({
    queryKey: ["profile"],
    queryFn: fetchProfile,
  });

  const { data: regulationsData } = useQuery({
    queryKey: ["regulations"],
    queryFn: fetchRegulations,
  });

  const pkg = useMemo(
    () =>
      packages.find((p) => p.id === packageId || p.code === packageId) ??
      packages[0],
    [packages, packageId]
  );

  const entitlement = entitlementsData?.entitlement;
  const isUnlocked = pkg ? isPackageUnlockedForUser(pkg, entitlement) : false;

  const activeReg = regulationsData?.regulations.find(
    (r) => r.track === (profile?.selectedTrack ?? "UMUM")
  );
  const durationMinutes = activeReg?.durationMinutes ?? 100;

  const pkgAttempts = useMemo(
    () => (pkg ? attempts.filter((a) => a.packageId === pkg.id) : []),
    [attempts, pkg]
  );
  const inProgress = pkgAttempts.find((a) => a.status === "IN_PROGRESS");
  const lastDone = pkgAttempts.find((a) => a.status !== "IN_PROGRESS");

  const unlockMutation = useMutation({
    mutationFn: async () => {
      if (!pkg) throw new Error("Paket tidak ditemukan");
      return unlockTryoutPackage({ packageId: pkg.id });
    },
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ["entitlements"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
      toast.success("Paket Try Out berhasil dibuka!", {
        description: res.consumedQuota
          ? `1 kuota TO digunakan. Sisa kuota TO: ${res.entitlement.tryoutQuota}.`
          : "Akses paket telah terbuka.",
      });
      setBriefingOpen(true);
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Gagal menukar kuota paket Try Out"
      );
    },
  });

  if (pkgLoading || !pkg) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-10 w-48 rounded-xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  const seriesLabel = pkg.bundleId
    ? getBundleSeriesLabel(pkg.bundleId)
    : getTryoutModeLabel(pkg.mode);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <Button asChild variant="outline" size="sm" className="bg-card">
          <Link to="/tryout">
            <ArrowLeft data-icon="inline-start" />
            Kembali ke Daftar Try Out
          </Link>
        </Button>

        <Button asChild variant="outline" size="sm" className="bg-card">
          <Link to="/paket">
            <Sparkles data-icon="inline-start" />
            Bandingkan Semua Paket Harga
          </Link>
        </Button>
      </div>

      <EntitlementBar onQuickUpgrade={() => setCheckoutCode("ALL_ACCESS")} />

      <Card className="overflow-hidden rounded-2xl border-primary/25 p-0 shadow-sm">
        <div className="hero-welcome-surface flex flex-col gap-5 border-b p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{seriesLabel}</Badge>
              <Badge variant="outline" className="bg-card font-mono">
                {pkg.code}
              </Badge>
              {pkg.isFree || pkg.code === "SKD-2026-PART-01" ? (
                <Badge className="bg-success text-success-foreground">
                  Gratis untuk Peserta Login
                </Badge>
              ) : isUnlocked ? (
                <Badge className="bg-success text-success-foreground">
                  <Unlock data-icon="inline-start" />
                  Paket Terbuka Permanen
                </Badge>
              ) : (
                <Badge variant="secondary">
                  <Lock data-icon="inline-start" />
                  Terkunci · Perlu 1 Kuota TO / All-Access
                </Badge>
              )}
            </div>

            <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground tabular-nums">
              <Clock className="size-3.5 text-primary" aria-hidden="true" />
              {durationMinutes} Menit · {pkg.totalQuestions} Soal CAT
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <h1 className="font-heading text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
              {pkg.title}
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
              {pkg.description}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border bg-card/90 p-3.5">
              <div className="text-xs text-muted-foreground">
                Tes Wawasan Kebangsaan
              </div>
              <div className="mt-0.5 font-heading text-lg font-bold tabular-nums">
                {pkg.twkCount} Soal · PG {activeReg?.pgTwk ?? 65}
              </div>
            </div>
            <div className="rounded-xl border bg-card/90 p-3.5">
              <div className="text-xs text-muted-foreground">
                Tes Intelegensi Umum
              </div>
              <div className="mt-0.5 font-heading text-lg font-bold tabular-nums">
                {pkg.tiuCount} Soal · PG {activeReg?.pgTiu ?? 80}
              </div>
            </div>
            <div className="rounded-xl border bg-card/90 p-3.5">
              <div className="text-xs text-muted-foreground">
                Tes Karakteristik Pribadi
              </div>
              <div className="mt-0.5 font-heading text-lg font-bold tabular-nums">
                {pkg.tkpCount} Soal · PG {activeReg?.pgTkp ?? 166}
              </div>
            </div>
          </div>
        </div>

        <CardContent className="flex flex-col gap-5 p-5 sm:p-6">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-2.5 rounded-xl border bg-muted/25 p-4">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Fasilitas Paket Try Out Ini
              </span>
              <ul className="flex flex-col gap-2 text-sm text-foreground">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                  <span>
                    Simulasi CAT BKN penuh {pkg.totalQuestions} soal dengan timer
                    real-time &amp; simpan jawaban otomatis.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                  <span>
                    Pembahasan lengkap per nomor soal &amp; kunci jawaban TWK, TIU,
                    dan bobot TKP 1–5.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                  <span>
                    Analisis hasil belajar mendalam serta evaluasi passing grade{" "}
                    {activeReg?.label ?? "KepmenPAN-RB 2026"}.
                  </span>
                </li>
              </ul>
            </div>

            <div className="flex flex-col justify-between gap-3 rounded-xl border bg-card p-4">
              {isUnlocked ? (
                <>
                  <div className="flex flex-col gap-1">
                    <span className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                      <ShieldCheck className="size-4 text-success" />
                      Akses Paket Siap Dikerjakan
                    </span>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Anda dapat langsung mengerjakan simulasi, melihat nilai
                      akhir, serta membuka pembahasan tiap nomor sepuasnya.
                    </p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <Button
                      type="button"
                      size="lg"
                      className="w-full font-bold"
                      onClick={() => setBriefingOpen(true)}
                    >
                      {inProgress ? (
                        <>
                          <Play data-icon="inline-start" />
                          Lanjutkan Sesi Berjalan
                        </>
                      ) : lastDone ? (
                        <>
                          <RotateCcw data-icon="inline-start" />
                          Ulangi Simulasi CAT
                        </>
                      ) : (
                        <>
                          <Play data-icon="inline-start" />
                          Mulai Simulasi CAT
                        </>
                      )}
                      <ArrowRight data-icon="inline-end" />
                    </Button>

                    {lastDone && (
                      <div className="grid grid-cols-2 gap-2">
                        <Button asChild variant="outline" size="sm">
                          <Link to={`/tryout/hasil/${pkg.id}/${lastDone.id}`}>
                            <FileCheck2 data-icon="inline-start" />
                            Lihat Nilai
                          </Link>
                        </Button>
                        <Button asChild variant="outline" size="sm">
                          <Link to={`/tryout/pembahasan/${lastDone.id}`}>
                            <BookOpen data-icon="inline-start" />
                            Pembahasan
                          </Link>
                        </Button>
                      </div>
                    )}
                  </div>
                </>
              ) : (entitlement?.tryoutQuota ?? 0) > 0 ? (
                <>
                  <div className="flex flex-col gap-1">
                    <span className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                      <Layers className="size-4 text-primary" />
                      Anda Memiliki {entitlement?.tryoutQuota} Kuota Paket TO
                    </span>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Gunakan 1 kuota untuk membuka paket{" "}
                      <strong>{pkg.title}</strong> secara permanen beserta seluruh
                      pembahasannya.
                    </p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <Button
                      type="button"
                      size="lg"
                      disabled={unlockMutation.isPending}
                      className="w-full font-bold"
                      onClick={() => unlockMutation.mutate()}
                    >
                      <Unlock data-icon="inline-start" />
                      {unlockMutation.isPending
                        ? "Membuka Akses Paket..."
                        : "Pakai 1 Kuota TO & Mulai"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setCheckoutCode("ALL_ACCESS")}
                    >
                      <Sparkles data-icon="inline-start" />
                      Atau Upgrade All-Access (Rp 99.000)
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex flex-col gap-1">
                    <span className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                      <Lock className="size-4 text-warning-ink" />
                      Paket Memerlukan Aktivasi Kuota
                    </span>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Kuota TO Anda sedang 0. Pilih beli satuan, bundling hemat,
                      atau langsung Paket Lengkap All-Access untuk membuka seluruh
                      paket + drilling + materi TIU.
                    </p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <Button
                      type="button"
                      size="lg"
                      className="w-full font-bold"
                      onClick={() => setCheckoutCode("ALL_ACCESS")}
                    >
                      <Sparkles data-icon="inline-start" />
                      Ambil All-Access · Rp 99.000
                    </Button>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setCheckoutCode("SATUAN_1")}
                      >
                        Satuan 1 TO · Rp 15rb
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setCheckoutCode("BUNDLING_3")}
                      >
                        Bundling 3 TO · Rp 15rb
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {!isUnlocked && (
            <Alert>
              <BarChart3 />
              <AlertTitle>Pilihan Paket Aktivasi Tersedia</AlertTitle>
              <AlertDescription className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {BILLING_CATALOG.filter((b) => b.code !== "ALL_ACCESS").map(
                  (item) => (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => setCheckoutCode(item.code)}
                      className="flex flex-col gap-1 rounded-xl border bg-card p-3 text-left transition-colors hover:border-primary"
                    >
                      <span className="text-xs font-bold text-foreground">
                        {item.shortLabel}
                      </span>
                      <span className="font-mono text-sm font-extrabold text-primary tabular-nums">
                        {item.priceDisplay}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        +{item.quotaGranted} Kuota TO · {item.drillingLabel}
                      </span>
                    </button>
                  )
                )}
              </AlertDescription>
            </Alert>
          )}
        </CardContent>

        {lastDone && (
          <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/25 px-5 py-3.5 text-xs text-muted-foreground">
            <span>
              Terakhir dikerjakan dengan skor{" "}
              <strong className="font-mono text-foreground tabular-nums">
                {lastDone.totalScore} / 550
              </strong>
            </span>
            <Link
              to={`/analisa/${lastDone.id}`}
              className="font-semibold text-primary hover:underline"
            >
              Lihat Analisis Hasil Belajar →
            </Link>
          </CardFooter>
        )}
      </Card>

      <TryoutBriefingDialog
        open={briefingOpen}
        onOpenChange={setBriefingOpen}
        packageInfo={{
          id: pkg.id,
          code: pkg.code,
          title: pkg.title,
          totalQuestions: pkg.totalQuestions,
          twkCount: pkg.twkCount,
          tiuCount: pkg.tiuCount,
          tkpCount: pkg.tkpCount,
        }}
        durationMinutes={durationMinutes}
        trackLabel={activeReg?.label}
        modeLabel={inProgress ? "Lanjutkan" : lastDone ? "Ulangi" : "Mulai"}
        onConfirm={() =>
          navigate(`/tryout/${pkg.id}`, {
            state: { confirmedBriefing: true },
          })
        }
      />

      {checkoutCode && (
        <CheckoutDialog
          open={Boolean(checkoutCode)}
          onOpenChange={(open) => {
            if (!open) setCheckoutCode(null);
          }}
          packageCode={checkoutCode}
          targetPackageId={pkg.id}
        />
      )}
    </div>
  );
}
