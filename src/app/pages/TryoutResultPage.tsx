import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  FileCheck2,
  History,
  Play,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { TryoutBriefingDialog } from "@/app/components/TryoutBriefingDialog";
import {
  fetchPackages,
  fetchProfile,
  fetchRegulations,
  getTryoutModeLabel,
  listAttempts,
  type LocalAttemptSummary,
} from "@/app/lib/api-client";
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
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { ExamRegulationRecord } from "@/types/domain";

function ScoreSummaryCard({
  title,
  subtitle,
  attempt,
  deltaFromFirst,
}: {
  title: string;
  subtitle: string;
  attempt: LocalAttemptSummary;
  deltaFromFirst?: number;
}) {
  return (
    <Card
      className={cn(
        "overflow-hidden rounded-2xl p-0 shadow-sm",
        attempt.isPassedPg
          ? "border-success/35"
          : "border-destructive/35"
      )}
    >
      <div
        className={cn(
          "flex flex-col gap-3 p-5",
          attempt.isPassedPg
            ? "bg-success/10"
            : "bg-destructive/8"
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge
            variant="outline"
            className="bg-card font-semibold text-foreground"
          >
            {title}
          </Badge>
          <Badge
            className={cn(
              "font-bold",
              attempt.isPassedPg
                ? "bg-success text-success-foreground"
                : "bg-destructive text-destructive-foreground"
            )}
          >
            {attempt.isPassedPg ? "LULUS PG" : "BELUM PG"}
          </Badge>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono text-4xl font-extrabold tracking-tight text-foreground tabular-nums">
              {attempt.totalScore}
            </span>
            <span className="font-mono text-sm font-medium text-muted-foreground tabular-nums">
              / 550
            </span>
          </div>

          {typeof deltaFromFirst === "number" && deltaFromFirst !== 0 && (
            <Badge
              variant="secondary"
              className="font-mono text-xs tabular-nums"
            >
              <TrendingUp data-icon="inline-start" />
              {deltaFromFirst > 0 ? `+${deltaFromFirst}` : deltaFromFirst} poin
            </Badge>
          )}
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground">
          {subtitle}
        </p>
      </div>

      <CardFooter className="grid grid-cols-2 gap-2 border-t bg-card p-3.5 sm:gap-2.5 sm:p-4">
        <Button
          asChild
          variant="outline"
          className="w-full min-w-0 px-2.5 text-xs sm:px-4 sm:text-sm"
        >
          <Link to={`/analisa/${attempt.id}`}>
            <BarChart3 data-icon="inline-start" />
            Detail Perolehan
          </Link>
        </Button>
        <Button
          asChild
          className="w-full min-w-0 px-2.5 text-xs sm:px-4 sm:text-sm"
        >
          <Link to={`/tryout/pembahasan/${attempt.id}`}>
            <BookOpen data-icon="inline-start" />
            Pembahasan
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}

function SubtestComparisonTable({
  label,
  attempt,
  regulation,
}: {
  label: string;
  attempt: LocalAttemptSummary;
  regulation?: ExamRegulationRecord;
}) {
  const rows = [
    {
      code: "TWK",
      name: "Tes Wawasan Kebangsaan",
      pg: regulation?.pgTwk ?? 65,
      score: attempt.scoreTwk,
      passed: attempt.isPassedTwk,
    },
    {
      code: "TIU",
      name: "Tes Intelegensi Umum",
      pg: regulation?.pgTiu ?? 80,
      score: attempt.scoreTiu,
      passed: attempt.isPassedTiu,
    },
    {
      code: "TKP",
      name: "Tes Karakteristik Pribadi",
      pg: regulation?.pgTkp ?? 166,
      score: attempt.scoreTkp,
      passed: attempt.isPassedTkp,
    },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge
          className={cn(
            "rounded-md px-2.5 py-1 font-semibold",
            attempt.isPassedPg
              ? "bg-success/15 text-foreground border border-success/30"
              : "bg-destructive/12 text-foreground border border-destructive/30"
          )}
        >
          {label}
        </Badge>
        <span className="text-xs text-muted-foreground tabular-nums">
          {attempt.submittedAt
            ? `Selesai ${new Date(attempt.submittedAt).toLocaleString("id-ID")}`
            : `Dimulai ${new Date(attempt.startedAt).toLocaleString("id-ID")}`}
        </span>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-label={`Tabel rincian nilai ${label}`}
        className="overflow-x-auto rounded-xl border"
      >
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead scope="col">Subtes SKD</TableHead>
              <TableHead scope="col" className="text-center">
                Passing Grade
              </TableHead>
              <TableHead scope="col" className="text-center">
                Nilai Akhir
              </TableHead>
              <TableHead scope="col" className="text-right">
                Status
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.code}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="font-mono text-xs">
                      {r.code}
                    </Badge>
                    <span className="text-sm font-medium text-foreground">
                      {r.name}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="text-center font-mono text-sm text-muted-foreground tabular-nums">
                  {r.pg ?? "—"}
                </TableCell>
                <TableCell className="text-center font-mono text-base font-extrabold text-foreground tabular-nums">
                  {r.score}
                </TableCell>
                <TableCell className="text-right">
                  <Badge variant={r.passed ? "default" : "destructive"}>
                    {r.passed ? "Lulus" : "Di Bawah PG"}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

/**
 * Halaman Ringkasan Nilai setelah menyelesaikan Tryout CAT
 * (terinspirasi dari `#!/tryout-ku/paket/ujian/...` dengan Theme EduCAT Sahabat CPNS).
 */
export function TryoutResultPage() {
  const { packageId, attemptId } = useParams<{
    packageId: string;
    attemptId?: string;
  }>();
  const navigate = useNavigate();
  const [prepExpanded, setPrepExpanded] = useState(false);

  const { data: packages = [], isLoading: pkgLoading } = useQuery({
    queryKey: ["tryout-packages"],
    queryFn: fetchPackages,
  });

  const { data: attempts = [], isLoading: attLoading } = useQuery({
    queryKey: ["attempt-history"],
    queryFn: listAttempts,
  });

  const { data: regulationsData } = useQuery({
    queryKey: ["regulations"],
    queryFn: fetchRegulations,
  });

  const { data: profile } = useQuery({
    queryKey: ["profile"],
    queryFn: fetchProfile,
  });

  const [briefingOpen, setBriefingOpen] = useState(false);

  const pkg = useMemo(
    () => packages.find((p) => p.id === packageId) ?? packages[0],
    [packages, packageId]
  );

  const packageAttempts = useMemo(() => {
    if (!pkg) return [];
    return attempts.filter(
      (a) => a.packageId === pkg.id && a.status !== "IN_PROGRESS"
    );
  }, [attempts, pkg]);

  const inProgressAttempt = useMemo(() => {
    if (!pkg) return undefined;
    return attempts.find(
      (a) => a.packageId === pkg.id && a.status === "IN_PROGRESS"
    );
  }, [attempts, pkg]);

  const firstAttempt = useMemo(() => {
    if (packageAttempts.length === 0) return undefined;
    return [...packageAttempts].sort(
      (a, b) =>
        new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime()
    )[0];
  }, [packageAttempts]);

  const latestAttempt = useMemo(() => {
    if (packageAttempts.length === 0) return undefined;
    if (attemptId) {
      const exact = packageAttempts.find((a) => a.id === attemptId);
      if (exact) return exact;
    }
    return [...packageAttempts].sort(
      (a, b) =>
        new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    )[0];
  }, [packageAttempts, attemptId]);

  const activeReg = regulationsData?.regulations.find(
    (r) =>
      r.track ===
      (latestAttempt?.appliedTrack ?? profile?.selectedTrack ?? "UMUM")
  );

  if (pkgLoading || attLoading) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-40 w-full rounded-2xl" />
        <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
          <Skeleton className="h-96 rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!pkg) {
    return (
      <Card className="rounded-2xl shadow-sm">
        <CardHeader>
          <CardTitle>Paket Tryout Tidak Ditemukan</CardTitle>
          <CardDescription>
            Kembali ke daftar paket soal untuk memilih simulasi CAT 2026.
          </CardDescription>
        </CardHeader>
        <CardFooter>
          <Button asChild>
            <Link to="/tryout">Kembali ke Paket Soal</Link>
          </Button>
        </CardFooter>
      </Card>
    );
  }

  const showTwoCards =
    firstAttempt && latestAttempt && firstAttempt.id !== latestAttempt.id;

  return (
    <div className="flex flex-col gap-6">
      {/* Top Back Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button asChild variant="outline" size="sm" className="bg-card">
          <Link to="/tryout">
            <ArrowLeft data-icon="inline-start" />
            Kembali ke Paket Soal
          </Link>
        </Button>

        <Button asChild variant="ghost" size="sm">
          <Link to="/tryout/riwayat">
            <History data-icon="inline-start" />
            Semua Histori Tryout
          </Link>
        </Button>
      </div>

      {/* Header Banner Paket Tryout */}
      <Card className="gap-0 overflow-hidden rounded-2xl border-primary/25 p-0 shadow-sm">
        <div className="hero-welcome-surface flex flex-col justify-between gap-5 p-5 sm:p-6 lg:flex-row lg:items-center">
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                className={cn(
                  pkg.mode === "MANDIRI"
                    ? "bg-success text-success-foreground"
                    : "bg-primary text-primary-foreground"
                )}
              >
                {getTryoutModeLabel(pkg.mode)}
              </Badge>
              <Badge variant="outline" className="bg-card font-mono">
                {pkg.code}
              </Badge>
            </div>

            <h2 className="font-heading text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
              {pkg.title}
            </h2>

            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
              <Badge variant="secondary" className="tabular-nums">
                <Clock data-icon="inline-start" />
                {activeReg?.durationMinutes ?? 100} Menit Waktu Pengerjaan
              </Badge>
              <Badge variant="secondary" className="tabular-nums">
                <FileCheck2 data-icon="inline-start" />
                {pkg.totalQuestions} Soal (TWK {pkg.twkCount} · TIU {pkg.tiuCount} · TKP{" "}
                {pkg.tkpCount})
              </Badge>
              <Badge variant="outline" className="bg-card">
                <Calendar data-icon="inline-start" />
                {activeReg?.label ?? "Jalur Umum (Reguler)"}
              </Badge>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <Button
              type="button"
              size="lg"
              onClick={() => setBriefingOpen(true)}
            >
              {inProgressAttempt ? (
                <>
                  <Play data-icon="inline-start" />
                  Lanjutkan Sesi Aktif
                </>
              ) : (
                <>
                  <RotateCcw data-icon="inline-start" />
                  {packageAttempts.length > 0
                    ? "Ulangi Ujian"
                    : "Mulai Ujian CAT"}
                </>
              )}
            </Button>
          </div>
        </div>
      </Card>

      {/* Main 2 Columns: Mobile places Score Cards ABOVE Tables (like Al Faiz 390px) */}
      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[1.45fr_1fr]">
        {/* Left Column (desktop) / Bottom (mobile): Persiapan + Subtest Comparison Tables */}
        <div className="order-2 flex min-w-0 flex-col gap-5 lg:order-1">
          <Card className="min-w-0 rounded-2xl shadow-sm">
            <CardHeader className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base font-bold">
                  <ShieldCheck className="size-4 text-primary" />
                  Persiapan &amp; Ketentuan Tryout
                </CardTitle>
                <CardDescription className="text-xs">
                  Panduan resmi sistem CAT BKN 110 soal &amp; bobot penilaian.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPrepExpanded((prev) => !prev)}
              >
                {prepExpanded ? "Sembunyikan" : "Tampilkan"}
                {prepExpanded ? (
                  <ChevronUp data-icon="inline-end" />
                ) : (
                  <ChevronDown data-icon="inline-end" />
                )}
              </Button>
            </CardHeader>

            {prepExpanded && (
              <CardContent className="border-t pt-4">
                <ul className="flex flex-col gap-2 text-xs leading-relaxed text-muted-foreground">
                  <li>
                    1. Terdiri atas 30 TWK (+5/0), 35 TIU (+5/0), dan 45 TKP
                    (bobot 1–5/0) dengan nilai maksimal kumulatif 550 poin.
                  </li>
                  <li>
                    2. Kalibrasi jalur aktif ({activeReg?.label ?? "Umum"})
                    mengatur durasi {activeReg?.durationMinutes ?? 100} menit
                    dan ambang batas PG per subtes secara otomatis.
                  </li>
                  <li>
                    3. Jawaban otomatis tersimpan per nomor; kunci jawaban dan
                    pembahasan hanya terbuka setelah sesi dikumpulkan.
                  </li>
                  <li>
                    4. Klik <strong>Pembahasan</strong> untuk memeriksa jawaban
                    soal per nomor atau <strong>Detail Perolehan</strong> untuk
                    membuka Analisis Hasil Belajar Anda.
                  </li>
                </ul>
              </CardContent>
            )}
          </Card>

          <Card className="min-w-0 rounded-2xl shadow-sm">
            <CardHeader className="border-b pb-4">
              <CardTitle className="flex items-center gap-2 text-lg font-bold">
                <Award className="text-primary" />
                Rincian Perolehan Nilai Subtes
              </CardTitle>
              <CardDescription>
                Komparasi Nilai Akhir TWK, TIU, dan TKP terhadap Passing Grade{" "}
                {activeReg?.label ?? "KepmenPAN-RB 2026"}.
              </CardDescription>
            </CardHeader>

            <CardContent className="flex flex-col gap-6 pt-5">
              {!firstAttempt ? (
                <div className="flex flex-col items-center gap-3 py-6 text-center">
                  <p className="text-sm text-muted-foreground">
                    Anda belum pernah menyelesaikan paket Tryout ini.
                  </p>
                  <Button
                    type="button"
                    onClick={() => setBriefingOpen(true)}
                  >
                    <Play data-icon="inline-start" />
                    Mulai Simulasi CAT Sekarang
                  </Button>
                </div>
              ) : (
                <>
                  <SubtestComparisonTable
                    label={
                      showTwoCards
                        ? "Perolehan Nilai Pertama"
                        : "Perolehan Nilai Ujian"
                    }
                    attempt={firstAttempt}
                    regulation={activeReg}
                  />

                  {showTwoCards && latestAttempt && (
                    <>
                      <Separator />
                      <SubtestComparisonTable
                        label={`Perolehan Nilai Terbaru (Pengerjaan ke-${packageAttempts.length})`}
                        attempt={latestAttempt}
                        regulation={activeReg}
                      />
                    </>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column (desktop) / Top (mobile): Nilai Pertama & Terbaru Score Cards */}
        <div className="order-1 flex min-w-0 flex-col gap-4 lg:order-2">
          {firstAttempt && (
            <ScoreSummaryCard
              title="Perolehan Nilai Pertama"
              subtitle="Nilai pengerjaan awal yang digunakan sebagai tolok ukur perkembangan belajar."
              attempt={firstAttempt}
            />
          )}

          {showTwoCards && latestAttempt && firstAttempt && (
            <ScoreSummaryCard
              title={`Perolehan Nilai Terbaru · Ke-${packageAttempts.length}`}
              subtitle="Hasil simulasi terakhir pada paket ini beserta selisih skor terhadap percobaan pertama."
              attempt={latestAttempt}
              deltaFromFirst={
                latestAttempt.totalScore - firstAttempt.totalScore
              }
            />
          )}

          {firstAttempt && !showTwoCards && (
            <Card className="flex flex-col gap-0 overflow-hidden rounded-2xl border-dashed bg-muted/25 p-0 shadow-none">
              <CardHeader className="p-5 pb-3">
                <CardTitle className="text-sm font-bold">
                  Ingin Mengukur Progres Nilai?
                </CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  Pelajari pembahasan tiap nomor terlebih dahulu, lalu tekan{" "}
                  <strong>Ulangi Ujian</strong> untuk membandingkan Nilai
                  Pertama dan Nilai Terbaru pada halaman ini.
                </CardDescription>
              </CardHeader>
              <CardFooter className="mt-auto border-t bg-muted/30 p-4 sm:p-5">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-10 w-full rounded-xl bg-card px-4 font-semibold"
                  onClick={() => setBriefingOpen(true)}
                >
                  <RotateCcw data-icon="inline-start" />
                  Coba Ulangi Tryout
                  <ArrowRight data-icon="inline-end" />
                </Button>
              </CardFooter>
            </Card>
          )}
        </div>
      </div>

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
        durationMinutes={activeReg?.durationMinutes ?? 100}
        trackLabel={activeReg?.label}
        modeLabel={
          inProgressAttempt
            ? "Lanjutkan"
            : packageAttempts.length > 0
              ? "Ulangi"
              : "Mulai"
        }
        onConfirm={() =>
          navigate(`/tryout/${pkg.id}`, {
            state: { confirmedBriefing: true },
          })
        }
      />
    </div>
  );
}
