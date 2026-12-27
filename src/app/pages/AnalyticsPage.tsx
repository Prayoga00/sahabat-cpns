import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileCheck2,
  Flame,
  History,
  Layers,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import {
  fetchLearningAnalytics,
  listAttempts,
  type LearningAnalyticsFilter,
} from "@/app/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

const distributionChartConfig = {
  correct: {
    label: "Benar / Skor 5",
    color: "var(--chart-4)",
  },
  wrong: {
    label: "Salah / Kurang",
    color: "var(--destructive)",
  },
  unanswered: {
    label: "Tidak Dijawab",
    color: "var(--muted-foreground)",
  },
} satisfies ChartConfig;

const trendChartConfig = {
  totalScore: {
    label: "Skor SKD",
    color: "var(--chart-1)",
  },
} satisfies ChartConfig;

function formatStudyDuration(totalSec: number): string {
  const totalMin = Math.max(0, Math.round(totalSec / 60));
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours > 0) return `${hours}j ${mins}m`;
  return `${mins} menit`;
}

function CircularGauge({
  percent,
  colorClass,
  centerTop,
  centerBottom,
}: {
  percent: number;
  colorClass: string;
  centerTop: string;
  centerBottom: string;
}) {
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative flex size-22 shrink-0 items-center justify-center">
      <svg className="-rotate-90 size-22" viewBox="0 0 84 84" aria-hidden="true">
        <circle
          cx="42"
          cy="42"
          r={radius}
          fill="none"
          strokeWidth="8"
          className="stroke-muted"
        />
        <circle
          cx="42"
          cy="42"
          r={radius}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className={cn("transition-[stroke-dashoffset,stroke,opacity] duration-500", colorClass)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-tight">
        <span className="font-mono text-xs font-extrabold text-foreground tabular-nums">
          {centerTop}
        </span>
        <span className="text-[10px] font-medium text-muted-foreground">
          {centerBottom}
        </span>
      </div>
    </div>
  );
}

function SemiCircularGauge({
  percent,
  colorClass,
  valueText,
  subText,
}: {
  percent: number;
  colorClass: string;
  valueText: string;
  subText: string;
}) {
  const radius = 44;
  const arcLen = Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const dashOffset = arcLen - (clamped / 100) * arcLen;

  return (
    <div className="flex flex-col items-center justify-center pt-1">
      <div className="relative flex h-16 w-28 items-end justify-center overflow-hidden">
        <svg className="h-16 w-28" viewBox="0 0 112 64" aria-hidden="true">
          <path
            d="M 12 56 A 44 44 0 0 1 100 56"
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            className="stroke-muted"
          />
          <path
            d="M 12 56 A 44 44 0 0 1 100 56"
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={arcLen}
            strokeDashoffset={dashOffset}
            className={cn("transition-[stroke-dashoffset,stroke,opacity] duration-500", colorClass)}
          />
        </svg>
        <span className="absolute bottom-0.5 font-mono text-2xl font-extrabold tracking-tight text-foreground tabular-nums">
          {valueText}
        </span>
      </div>
      <span className="mt-1 text-xs font-medium text-muted-foreground">
        {subText}
      </span>
    </div>
  );
}

/**
 * Halaman Analisis Hasil Belajar (terinspirasi `#!/analisis-hasil-belajar`
 * dengan Theme EduCAT Sahabat CPNS: berfokus penuh pada progres belajar,
 * akurasi subtes TWK/TIU/TKP, tren skor, dan distribusi jawaban — bukan formasi).
 */
export function AnalyticsPage() {
  const { attemptId } = useParams<{ attemptId?: string }>();
  const [bundleFilter, setBundleFilter] =
    useState<LearningAnalyticsFilter>("ALL");

  const { data: attempts = [] } = useQuery({
    queryKey: ["attempt-history"],
    queryFn: listAttempts,
  });

  // Jika dibuka langsung dari tombol "Detail Perolehan" milik attempt tertentu,
  // sorot baris pengerjaan tersebut pada tabel terbaru.
  const focusedAttempt = useMemo(
    () =>
      attemptId
        ? attempts.find((a) => a.id === attemptId && a.status !== "IN_PROGRESS")
        : undefined,
    [attempts, attemptId]
  );

  useEffect(() => {
    if (focusedAttempt?.bundleId && bundleFilter !== "ALL") {
      // Tetap biarkan filter sesuai pilihan pengguna kecuali jika filter kosong
      setBundleFilter(focusedAttempt.bundleId);
    }
  }, [focusedAttempt?.id]);

  const { data: overview, isLoading } = useQuery({
    queryKey: ["learning-analytics", bundleFilter],
    queryFn: () => fetchLearningAnalytics(bundleFilter),
  });

  const distributionData = useMemo(() => {
    if (!overview) return [];
    return [
      {
        key: "correct",
        name: "Benar / Skor 5 TKP",
        value: overview.correctQuestionsCount,
        fill: "var(--color-correct)",
      },
      {
        key: "wrong",
        name: "Salah / Kurang Optimal",
        value: overview.wrongQuestionsCount,
        fill: "var(--color-wrong)",
      },
      {
        key: "unanswered",
        name: "Tidak Dijawab",
        value: overview.unansweredQuestionsCount,
        fill: "var(--color-unanswered)",
      },
    ];
  }, [overview]);

  if (isLoading || !overview) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-40 w-full rounded-2xl" />
        <Skeleton className="h-20 w-full rounded-2xl" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Skeleton className="h-36 rounded-2xl" />
          <Skeleton className="h-36 rounded-2xl" />
          <Skeleton className="h-36 rounded-2xl" />
          <Skeleton className="h-36 rounded-2xl" />
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-80 rounded-2xl" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      </div>
    );
  }

  const pctDoneTryout =
    overview.totalPackagesInScope > 0
      ? Math.round(
          (overview.completedPackagesCount / overview.totalPackagesInScope) * 100
        )
      : 0;

  const pctAnsweredQuestions =
    overview.totalQuestionsInSessions > 0
      ? Math.round(
          (overview.answeredQuestionsCount / overview.totalQuestionsInSessions) *
            100
        )
      : 0;

  const handleDownloadReport = () => {
    window.print();
  };

  const emptyActionTarget =
    bundleFilter === "BUNDLING_3"
      ? "/tryout/bundling/bundling-3-to-skd"
      : bundleFilter === "BUNDLING_6"
        ? "/tryout/bundling/bundling-6-to-skd"
        : bundleFilter === "BUNDLING_12"
          ? "/tryout/bundling/bundling-12-to-skd"
          : "/tryout";

  return (
    <div className="flex flex-col gap-6">
      {/* A. Hero Banner Card */}
      <Card className="gap-0 overflow-hidden rounded-2xl border-primary/25 p-0 shadow-sm">
        <div className="hero-brand-surface flex flex-col justify-between gap-5 p-5 sm:p-7 lg:flex-row lg:items-center">
          <div className="flex max-w-2xl flex-col gap-3">
            <h2 className="font-heading text-2xl font-extrabold tracking-tight text-inherit sm:text-3xl">
              Analisis Hasil Belajar
            </h2>
            <p className="text-sm leading-relaxed opacity-90">
              Pantau perkembangan hasil tryout, kenali kemampuanmu di setiap
              subtes TWK, TIU, dan TKP, serta temukan bagian yang perlu kamu
              tingkatkan.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Badge className="bg-background/95 font-semibold text-foreground hover:bg-background">
                <ClipboardCheck data-icon="inline-start" />
                {overview.completedSessionsCount} tryout selesai
              </Badge>

              <Badge className="bg-warning font-bold text-warning-foreground hover:bg-warning/90 tabular-nums">
                <Trophy data-icon="inline-start" />
                Skor tertinggi {overview.highestScore}
              </Badge>

              {overview.trendDeltaPercent !== null ? (
                <Badge
                  className={cn(
                    "font-bold tabular-nums",
                    overview.trendDeltaPercent >= 0
                      ? "bg-success text-success-foreground"
                      : "bg-destructive text-destructive-foreground"
                  )}
                >
                  {overview.trendDeltaPercent >= 0 ? (
                    <TrendingUp data-icon="inline-start" />
                  ) : (
                    <TrendingDown data-icon="inline-start" />
                  )}
                  {overview.trendDeltaPercent >= 0 ? "+" : ""}
                  {overview.trendDeltaPercent}% skor
                </Badge>
              ) : (
                <Badge className="bg-success font-bold text-success-foreground tabular-nums">
                  <Target data-icon="inline-start" />
                  Akurasi {overview.overallAccuracyPercent}%
                </Badge>
              )}
            </div>
          </div>

          <div className="hidden shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/10 p-5 lg:flex">
            <BarChart3 className="size-16 text-white/95" />
          </div>
        </div>
      </Card>

      {/* Focused Attempt Banner when navigated from ResultPage "Detail Perolehan" */}
      {focusedAttempt && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/25 bg-accent/35 px-4 py-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Badge>Sesi Ditinjau</Badge>
            <span className="font-semibold text-foreground">
              {focusedAttempt.packageTitle}
            </span>
            <span className="font-mono font-bold text-primary tabular-nums">
              (Skor {focusedAttempt.totalScore} / 550)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm" className="bg-card">
              <Link
                to={`/tryout/hasil/${focusedAttempt.packageId}/${focusedAttempt.id}`}
              >
                <FileCheck2 data-icon="inline-start" />
                Ringkasan Nilai
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link to={`/tryout/pembahasan/${focusedAttempt.id}`}>
                <BookOpen data-icon="inline-start" />
                Pembahasan Soal
              </Link>
            </Button>
          </div>
        </div>
      )}

      {/* B. Banner Rekomendasi / Catatan Untukmu */}
      <Card className="rounded-2xl shadow-sm">
        <CardContent className="flex flex-col justify-between gap-4 py-4 md:flex-row md:items-center">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary">
              <Sparkles className="size-5" />
            </span>
            <div className="flex flex-col gap-0.5">
              <h3 className="font-heading text-sm font-bold text-foreground sm:text-base">
                Catatan Untukmu
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                {overview.completedSessionsCount === 0
                  ? "Mulai kerjakan paket Tryout CAT pada seri ini untuk memetakan kekuatan dan fokus belajar per subtes TWK, TIU, dan TKP."
                  : "Terus berlatih dan evaluasi hasilmu. Fokuskan latihan drilling pada subtes dengan akurasi terendah agar skor menembus target optimal."}
              </p>
            </div>
          </div>

          {overview.weakestSubtest && (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="shrink-0 border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/15 hover:text-destructive"
            >
              <Link to="/drilling">
                <Zap data-icon="inline-start" />
                Fokus: {overview.weakestSubtest.name}
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
          )}
        </CardContent>
      </Card>

      {/* C. Filter Bar Seri Bundling & Unduh Analisa Belajar */}
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <Tabs
          value={bundleFilter}
          onValueChange={(v) => setBundleFilter(v as LearningAnalyticsFilter)}
          className="w-full md:w-auto"
        >
          <TabsList className="grid h-auto w-full grid-cols-2 gap-1 sm:inline-flex sm:w-auto sm:flex-wrap">
            <TabsTrigger value="ALL">Semua Paket</TabsTrigger>
            <TabsTrigger value="BUNDLING_3">Bundling 3 TO (1–3)</TabsTrigger>
            <TabsTrigger value="BUNDLING_6">Bundling 6 TO (4–9)</TabsTrigger>
            <TabsTrigger value="BUNDLING_12">
              Bundling 12 TO (10–21)
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <Button
          type="button"
          variant="outline"
          className="w-full shrink-0 bg-card md:w-auto"
          onClick={handleDownloadReport}
        >
          <Download data-icon="inline-start" />
          Unduh Analisa Belajar
        </Button>
      </div>

      {overview.completedSessionsCount === 0 ? (
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="py-8">
            <Empty className="min-h-64 border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Layers />
                </EmptyMedia>
                <EmptyTitle>Belum ada data tryout di seri ini</EmptyTitle>
                <EmptyDescription>
                  Selesaikan minimal satu paket Tryout CAT pada seri bundling ini
                  untuk menampilkan ringkasan skor, grafik tren, dan performa
                  subtes TWK, TIU, serta TKP.
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button asChild>
                  <Link to={emptyActionTarget}>
                    Buka Paket Tryout Seri Ini
                    <ArrowRight data-icon="inline-end" />
                  </Link>
                </Button>
              </EmptyContent>
            </Empty>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* D. Seksi 1 — Ringkasan Hasil Belajar (4 KPI Cards with Gauges) */}
          <div className="flex flex-col gap-3.5">
            <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-center">
              <h3 className="font-heading text-lg font-extrabold text-foreground">
                Ringkasan Hasil Belajar
              </h3>
              {overview.lastWorkedAt && (
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                  <Clock className="size-3.5" />
                  Terakhir mengerjakan:{" "}
                  {new Date(overview.lastWorkedAt).toLocaleString("id-ID", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {/* Card 1: Try Out Dikerjakan */}
              <Card className="rounded-2xl shadow-sm">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-bold">
                    Try Out Dikerjakan
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex items-center gap-4 pt-0">
                  <CircularGauge
                    percent={pctDoneTryout}
                    colorClass="stroke-primary"
                    centerTop={`${overview.completedPackagesCount}/${overview.totalPackagesInScope}`}
                    centerBottom="Tryout"
                  />
                  <div className="flex flex-col gap-1.5 text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="size-2.5 shrink-0 rounded-full bg-chart-2" />
                      <span className="font-mono font-bold text-foreground tabular-nums">
                        {overview.completedPackagesCount} ({pctDoneTryout}%)
                      </span>
                    </div>
                    <span className="text-muted-foreground">
                      Selesai dikerjakan
                    </span>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <span className="size-2.5 shrink-0 rounded-full border border-border bg-muted" />
                      <span className="font-mono font-medium text-muted-foreground tabular-nums">
                        {Math.max(
                          0,
                          overview.totalPackagesInScope -
                            overview.completedPackagesCount
                        )}{" "}
                        Belum
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Card 2: Soal Dikerjakan */}
              <Card className="rounded-2xl shadow-sm">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-bold">
                    Soal Dikerjakan
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex items-center gap-4 pt-0">
                  <CircularGauge
                    percent={pctAnsweredQuestions}
                    colorClass="stroke-chart-2"
                    centerTop={`${overview.answeredQuestionsCount}`}
                    centerBottom={`dari ${overview.totalQuestionsInSessions}`}
                  />
                  <div className="flex flex-col gap-1.5 text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="size-2.5 shrink-0 rounded-full bg-chart-2" />
                      <span className="font-mono font-bold text-foreground tabular-nums">
                        {overview.answeredQuestionsCount} soal
                      </span>
                    </div>
                    <span className="text-muted-foreground">
                      Selesai dikerjakan
                    </span>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <span className="size-2.5 shrink-0 rounded-full border border-border bg-muted" />
                      <span className="font-mono font-medium text-muted-foreground tabular-nums">
                        {overview.unansweredQuestionsCount} Kosong
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Card 3: Skor Tertinggi */}
              <Card className="rounded-2xl shadow-sm">
                <CardHeader className="flex flex-row items-center justify-between pb-1">
                  <CardTitle className="text-sm font-bold">
                    Skor Tertinggi
                  </CardTitle>
                  <Trophy className="size-4 text-warning-ink" />
                </CardHeader>
                <CardContent className="pt-0">
                  <SemiCircularGauge
                    percent={Math.round((overview.highestScore / 550) * 100)}
                    colorClass="stroke-warning"
                    valueText={`${overview.highestScore}`}
                    subText={`Rata-rata ${overview.averageScore}`}
                  />
                </CardContent>
              </Card>

              {/* Card 4: Akurasi Jawaban */}
              <Card className="rounded-2xl shadow-sm">
                <CardHeader className="flex flex-row items-center justify-between pb-1">
                  <CardTitle className="text-sm font-bold">
                    Akurasi Jawaban
                  </CardTitle>
                  <CheckCircle2 className="size-4 text-success" />
                </CardHeader>
                <CardContent className="pt-0">
                  <SemiCircularGauge
                    percent={overview.overallAccuracyPercent}
                    colorClass="stroke-success"
                    valueText={`${overview.overallAccuracyPercent.toFixed(1)}%`}
                    subText="Benar / Skor 5 TKP"
                  />
                </CardContent>
              </Card>
            </div>
          </div>

          {/* E. Seksi 2 — Pencapaian Belajar (4 Highlight Cards) */}
          <div className="flex flex-col gap-3.5">
            <h3 className="font-heading text-lg font-extrabold text-foreground">
              Pencapaian Belajar
            </h3>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {/* Highlight 1: Total Waktu Belajar */}
              <Card className="rounded-2xl shadow-sm">
                <CardContent className="flex items-start gap-3.5 py-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
                    <Clock className="size-5" />
                  </span>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-xs font-medium text-muted-foreground">
                      Total Waktu Belajar
                    </span>
                    <span className="font-mono text-xl font-extrabold text-foreground tabular-nums">
                      {formatStudyDuration(overview.totalStudyTimeSec)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      dari {overview.completedSessionsCount} sesi Try Out
                    </span>
                  </div>
                </CardContent>
              </Card>

              {/* Highlight 2: Peningkatan Skor (atau Rata-Rata jika baru 1 sesi) */}
              <Card className="rounded-2xl shadow-sm">
                <CardContent className="flex items-start gap-3.5 py-4">
                  <span
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-xl",
                      overview.trendDeltaPercent !== null &&
                        overview.trendDeltaPercent < 0
                        ? "bg-destructive/12 text-destructive"
                        : "bg-warning/15 text-warning-ink"
                    )}
                  >
                    {overview.trendDeltaPercent !== null &&
                    overview.trendDeltaPercent < 0 ? (
                      <TrendingDown className="size-5" />
                    ) : (
                      <TrendingUp className="size-5" />
                    )}
                  </span>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-xs font-medium text-muted-foreground">
                      {overview.trendDeltaPercent !== null
                        ? "Peningkatan Skor"
                        : "Skor Rata-Rata SKD"}
                    </span>
                    <span className="font-mono text-xl font-extrabold text-foreground tabular-nums">
                      {overview.trendDeltaPercent !== null
                        ? `${overview.trendDeltaPercent >= 0 ? "+" : ""}${overview.trendDeltaPercent}%`
                        : `${overview.averageScore} / 550`}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {overview.trendDeltaPercent !== null
                        ? "dibanding sesi sebelumnya"
                        : "dari 1 sesi selesai"}
                    </span>
                  </div>
                </CardContent>
              </Card>

              {/* Highlight 3: Subtes Terkuat */}
              {overview.strongestSubtest && (
                <Card className="rounded-2xl shadow-sm">
                  <CardContent className="flex items-start gap-3.5 py-4">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-success/15 text-success">
                      <Award className="size-5" />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <span className="text-xs font-medium text-muted-foreground">
                        Subtes Terkuat
                      </span>
                      <span className="truncate text-sm font-bold text-foreground">
                        {overview.strongestSubtest.name}
                      </span>
                      <Progress
                        value={overview.strongestSubtest.accuracyPercent}
                        className="h-1.5"
                      />
                      <span className="font-mono text-xs text-success tabular-nums">
                        Akurasi {overview.strongestSubtest.accuracyPercent}%
                      </span>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Highlight 4: Subtes Terlemah */}
              {overview.weakestSubtest && (
                <Card className="rounded-2xl shadow-sm">
                  <CardContent className="flex items-start gap-3.5 py-4">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-destructive/12 text-destructive">
                      <Flame className="size-5" />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <span className="text-xs font-medium text-muted-foreground">
                        Subtes Terlemah
                      </span>
                      <span className="truncate text-sm font-bold text-foreground">
                        {overview.weakestSubtest.name}
                      </span>
                      <Progress
                        value={overview.weakestSubtest.inaccuracyPercent}
                        className="h-1.5 [&>div]:bg-destructive"
                      />
                      <span className="font-mono text-xs text-destructive tabular-nums">
                        Ketidakakuratan{" "}
                        {overview.weakestSubtest.inaccuracyPercent}%
                      </span>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>

          {/* F. Seksi 3 — Grafik Analitik (Distribusi Jawaban & Tren Skor) */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Left: Distribusi Jawaban */}
            <Card className="min-w-0 rounded-2xl shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-bold">
                  Distribusi Jawaban
                </CardTitle>
                <CardDescription className="text-xs">
                  Proporsi ketepatan seluruh soal dari{" "}
                  {overview.completedSessionsCount} sesi Try Out selesai.
                </CardDescription>
              </CardHeader>

              <CardContent className="grid items-center gap-4 sm:grid-cols-[200px_1fr]">
                <div className="relative mx-auto flex size-48 items-center justify-center">
                  <ChartContainer
                    config={distributionChartConfig}
                    className="size-48"
                  >
                    <PieChart>
                      <ChartTooltip content={<ChartTooltipContent hideLabel />} />
                      <Pie
                        data={distributionData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={56}
                        outerRadius={80}
                        paddingAngle={4}
                        strokeWidth={0}
                        isAnimationActive={false}
                      >
                        {distributionData.map((entry) => (
                          <Cell key={entry.key} fill={entry.fill} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ChartContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="font-mono text-lg font-extrabold text-foreground tabular-nums">
                      {overview.totalQuestionsInSessions} Soal
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      Total Dikerjakan
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-success/30 bg-success/10 px-3.5 py-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="size-2.5 shrink-0 rounded-full bg-success" />
                      <span className="font-medium text-foreground">
                        Benar / Skor 5 TKP
                      </span>
                    </div>
                    <span className="font-mono font-bold text-foreground tabular-nums">
                      {overview.correctQuestionsCount} (
                      {overview.totalQuestionsInSessions > 0
                        ? (
                            (overview.correctQuestionsCount /
                              overview.totalQuestionsInSessions) *
                            100
                          ).toFixed(1)
                        : "0.0"}
                      %)
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/8 px-3.5 py-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="size-2.5 shrink-0 rounded-full bg-destructive" />
                      <span className="font-medium text-foreground">
                        Salah / Kurang Optimal
                      </span>
                    </div>
                    <span className="font-mono font-bold text-foreground tabular-nums">
                      {overview.wrongQuestionsCount} (
                      {overview.totalQuestionsInSessions > 0
                        ? (
                            (overview.wrongQuestionsCount /
                              overview.totalQuestionsInSessions) *
                            100
                          ).toFixed(1)
                        : "0.0"}
                      %)
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-xl border bg-muted/40 px-3.5 py-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="size-2.5 shrink-0 rounded-full bg-muted-foreground" />
                      <span className="font-medium text-foreground">
                        Tidak Dijawab
                      </span>
                    </div>
                    <span className="font-mono font-bold text-foreground tabular-nums">
                      {overview.unansweredQuestionsCount} (
                      {overview.totalQuestionsInSessions > 0
                        ? (
                            (overview.unansweredQuestionsCount /
                              overview.totalQuestionsInSessions) *
                            100
                          ).toFixed(1)
                        : "0.0"}
                      %)
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Right: Tren Skor */}
            <Card className="min-w-0 rounded-2xl shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
                <div>
                  <CardTitle className="text-base font-bold">
                    Tren Skor Tryout
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Pergerakan skor kumulatif SKD tiap sesi terhadap target PG
                    311+.
                  </CardDescription>
                </div>

                {overview.trendDeltaPercent !== null && (
                  <Badge
                    className={cn(
                      "shrink-0 font-mono font-bold tabular-nums",
                      overview.trendDeltaPercent >= 0
                        ? "bg-success text-success-foreground"
                        : "bg-destructive text-destructive-foreground"
                    )}
                  >
                    {overview.trendDeltaPercent >= 0 ? "↑ +" : "↓ "}
                    {overview.trendDeltaPercent}%
                  </Badge>
                )}
              </CardHeader>

              <CardContent className="pt-2">
                <ChartContainer
                  config={trendChartConfig}
                  className="h-[230px] w-full"
                >
                  <AreaChart
                    data={overview.trendPoints}
                    margin={{ top: 24, right: 18, left: 4, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient id="scoreTrendFill" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="5%"
                          stopColor="var(--color-totalScore)"
                          stopOpacity={0.32}
                        />
                        <stop
                          offset="95%"
                          stopColor="var(--color-totalScore)"
                          stopOpacity={0.03}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} strokeDasharray="4 4" />
                    <XAxis
                      dataKey="dateLabel"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 11 }}
                    />
                    <YAxis
                      domain={[0, 550]}
                      width={40}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 11 }}
                    />
                    <ReferenceLine
                      y={311}
                      stroke="var(--chart-4)"
                      strokeDasharray="4 4"
                    />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Area
                      type="monotone"
                      dataKey="totalScore"
                      stroke="var(--color-totalScore)"
                      strokeWidth={2.5}
                      fill="url(#scoreTrendFill)"
                      dot={{ r: 5, fill: "var(--color-totalScore)" }}
                      activeDot={{ r: 7 }}
                      isAnimationActive={false}
                    >
                      <LabelList
                        dataKey="totalScore"
                        position="top"
                        offset={10}
                        className="fill-foreground font-mono text-xs font-bold"
                      />
                    </Area>
                  </AreaChart>
                </ChartContainer>
              </CardContent>
            </Card>
          </div>

          {/* G. Seksi 4 — Performa per Subtes */}
          <Card className="min-w-0 rounded-2xl shadow-sm">
            <CardHeader className="flex flex-wrap items-center justify-between gap-2 border-b pb-4">
              <div>
                <CardTitle className="text-lg font-bold">
                  Performa per Subtes (TWK · TIU · TKP)
                </CardTitle>
                <CardDescription>
                  Diurutkan dari subtes dengan tingkat akurasi tertinggi hingga
                  yang perlu prioritas latihan.
                </CardDescription>
              </div>
              <Button asChild variant="outline" size="sm" className="bg-card">
                <Link to="/drilling">
                  Latihan Drilling
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
            </CardHeader>

            <CardContent className="pt-4">
              {/* Desktop Table */}
              <div
                tabIndex={0}
                role="region"
                aria-label="Tabel performa per subtes TWK TIU TKP"
                className="hidden overflow-x-auto rounded-xl border md:block"
              >
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40">
                      <TableHead scope="col">Subtes</TableHead>
                      <TableHead scope="col" className="min-w-[180px]">
                        Grafik Akurasi
                      </TableHead>
                      <TableHead scope="col" className="text-center">
                        Akurasi
                      </TableHead>
                      <TableHead scope="col" className="text-center">
                        Benar / Optimal
                      </TableHead>
                      <TableHead scope="col" className="text-center">
                        Rata-Rata Skor
                      </TableHead>
                      <TableHead scope="col" className="text-right">
                        Jumlah Pengerjaan
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {overview.subtests.map((sub) => (
                      <TableRow key={sub.category}>
                        <TableCell>
                          <div className="flex items-center gap-2.5">
                            <Badge variant="outline" className="font-mono font-bold">
                              {sub.category}
                            </Badge>
                            <span className="font-semibold text-foreground">
                              {sub.name}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Progress
                            value={sub.accuracyPercent}
                            className="h-2.5"
                          />
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            className={cn(
                              "font-mono tabular-nums",
                              sub.accuracyPercent >= 75
                                ? "bg-success text-success-foreground"
                                : sub.accuracyPercent >= 55
                                  ? "bg-warning text-warning-foreground"
                                  : "bg-destructive text-destructive-foreground"
                            )}
                          >
                            {sub.accuracyPercent}%
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center font-mono text-sm tabular-nums">
                          {sub.correctCount} / {sub.totalQuestions}
                        </TableCell>
                        <TableCell className="text-center font-mono text-sm font-bold tabular-nums">
                          {sub.averageScore}{" "}
                          <span className="font-normal text-muted-foreground">
                            / {sub.maxSubtestScore}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge variant="outline" className="tabular-nums">
                            {sub.sessionCount} Sesi
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile Subtest Cards */}
              <div className="grid gap-3 md:hidden">
                {overview.subtests.map((sub) => (
                  <div
                    key={sub.category}
                    className="flex flex-col gap-3 rounded-xl border bg-card p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="font-mono font-bold">
                          {sub.category}
                        </Badge>
                        <span className="text-sm font-bold text-foreground">
                          {sub.name}
                        </span>
                      </div>
                      <Badge
                        className={cn(
                          "font-mono tabular-nums",
                          sub.accuracyPercent >= 75
                            ? "bg-success text-success-foreground"
                            : sub.accuracyPercent >= 55
                              ? "bg-warning text-warning-foreground"
                              : "bg-destructive text-destructive-foreground"
                        )}
                      >
                        {sub.accuracyPercent}%
                      </Badge>
                    </div>

                    <Progress value={sub.accuracyPercent} className="h-2" />

                    <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-2.5 text-center text-xs tabular-nums">
                      <div>
                        <div className="text-muted-foreground">Benar</div>
                        <div className="font-mono font-bold text-foreground">
                          {sub.correctCount}/{sub.totalQuestions}
                        </div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Rata-Rata</div>
                        <div className="font-mono font-bold text-foreground">
                          {sub.averageScore}
                        </div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Pengerjaan</div>
                        <div className="font-mono font-bold text-foreground">
                          {sub.sessionCount} Sesi
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* H. Seksi 5 — Pengerjaan Try Out Terbaru */}
          <Card className="min-w-0 rounded-2xl shadow-sm">
            <CardHeader className="flex flex-wrap items-center justify-between gap-2 border-b pb-4">
              <div>
                <CardTitle className="text-lg font-bold">
                  Pengerjaan Try Out Terbaru
                </CardTitle>
                <CardDescription>
                  Riwayat pengerjaan selesai beserta akses cepat ke Hasil Nilai
                  dan Pembahasan per nomor.
                </CardDescription>
              </div>
              <Button asChild variant="outline" size="sm" className="bg-card">
                <Link to="/tryout/riwayat">
                  <History data-icon="inline-start" />
                  Lihat Semua
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
            </CardHeader>

            <CardContent className="pt-4">
              {/* Desktop Table */}
              <div
                tabIndex={0}
                role="region"
                aria-label="Tabel pengerjaan try out terbaru"
                className="hidden overflow-x-auto rounded-xl border md:block"
              >
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40">
                      <TableHead scope="col">Tanggal</TableHead>
                      <TableHead scope="col">Nama Paket</TableHead>
                      <TableHead scope="col" className="text-center">
                        Jumlah Soal
                      </TableHead>
                      <TableHead scope="col" className="text-center">
                        Skor
                      </TableHead>
                      <TableHead scope="col" className="text-center">
                        Akurasi
                      </TableHead>
                      <TableHead scope="col" className="text-center">
                        Durasi
                      </TableHead>
                      <TableHead scope="col" className="text-right">
                        Aksi
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {overview.recentSessions.map((ses) => {
                      const isFocused = ses.attemptId === attemptId;
                      return (
                        <TableRow
                          key={ses.attemptId}
                          className={cn(isFocused && "bg-accent/35")}
                        >
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                            <span className="inline-flex items-center gap-1.5">
                              <Calendar className="size-3.5" />
                              {new Date(ses.submittedAt).toLocaleDateString(
                                "id-ID",
                                {
                                  day: "2-digit",
                                  month: "short",
                                  year: "numeric",
                                }
                              )}
                            </span>
                          </TableCell>
                          <TableCell className="font-semibold text-foreground">
                            {ses.packageTitle}
                          </TableCell>
                          <TableCell className="text-center font-mono tabular-nums">
                            {ses.totalQuestions}
                          </TableCell>
                          <TableCell className="text-center font-mono font-extrabold text-foreground tabular-nums">
                            {ses.totalScore}
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge
                              className={cn(
                                "font-mono tabular-nums",
                                ses.accuracyPercent >= 75
                                  ? "bg-success text-success-foreground"
                                  : ses.accuracyPercent >= 55
                                    ? "bg-warning text-warning-foreground"
                                    : "bg-destructive text-destructive-foreground"
                              )}
                            >
                              {ses.accuracyPercent}%
                            </Badge>
                          </TableCell>
                          <TableCell className="text-center font-mono text-xs text-muted-foreground tabular-nums">
                            {ses.timeSpentMinutes} menit
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button asChild variant="outline" size="sm">
                                <Link
                                  to={`/tryout/hasil/${ses.packageId}/${ses.attemptId}`}
                                >
                                  Hasil
                                </Link>
                              </Button>
                              <Button asChild size="sm">
                                <Link to={`/tryout/pembahasan/${ses.attemptId}`}>
                                  Lihat Pembahasan
                                </Link>
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile Session Cards */}
              <div className="grid gap-3 md:hidden">
                {overview.recentSessions.map((ses) => (
                  <div
                    key={ses.attemptId}
                    className={cn(
                      "flex flex-col gap-3 rounded-xl border bg-card p-3.5",
                      ses.attemptId === attemptId && "border-primary bg-accent/20"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-bold leading-snug text-foreground">
                        {ses.packageTitle}
                      </span>
                      <Badge
                        className={cn(
                          "shrink-0 font-mono tabular-nums",
                          ses.accuracyPercent >= 75
                            ? "bg-success text-success-foreground"
                            : ses.accuracyPercent >= 55
                              ? "bg-warning text-warning-foreground"
                              : "bg-destructive text-destructive-foreground"
                        )}
                      >
                        {ses.accuracyPercent}%
                      </Badge>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                      <Calendar className="size-3.5" />
                      {new Date(ses.submittedAt).toLocaleDateString("id-ID", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-2.5 text-center text-xs tabular-nums">
                      <div>
                        <div className="text-muted-foreground">Jumlah Soal</div>
                        <div className="font-mono font-bold text-foreground">
                          {ses.totalQuestions}
                        </div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Skor</div>
                        <div className="font-mono font-bold text-foreground">
                          {ses.totalScore}
                        </div>
                      </div>
                      <div>
                        <div className="text-muted-foreground">Durasi</div>
                        <div className="font-mono font-bold text-foreground">
                          {ses.timeSpentMinutes} mnt
                        </div>
                      </div>
                    </div>

                    <Button asChild className="w-full" size="sm">
                      <Link to={`/tryout/pembahasan/${ses.attemptId}`}>
                        Lihat Pembahasan
                        <ArrowRight data-icon="inline-end" />
                      </Link>
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
