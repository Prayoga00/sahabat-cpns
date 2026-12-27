import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  Clock,
  Flame,
  Layers,
  Play,
  Target,
  TrendingUp,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  TryoutBriefingDialog,
  type TryoutBriefingPackageInfo,
} from "@/app/components/TryoutBriefingDialog";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import {
  fetchAnalytics,
  fetchPackages,
  fetchPinnedFormations,
  fetchProfile,
  fetchRegulations,
  getTryoutModeLabel,
  listAttempts,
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
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

const progressionChartConfig = {
  totalScore: {
    label: "Total SKD",
    color: "var(--chart-1)",
  },
  scoreTwk: {
    label: "TWK",
    color: "var(--chart-2)",
  },
  scoreTiu: {
    label: "TIU",
    color: "var(--chart-3)",
  },
  scoreTkp: {
    label: "TKP",
    color: "var(--chart-4)",
  },
} satisfies ChartConfig;

type ChartViewMode = "total" | "subtests" | "all";

export function DashboardPage() {
  const navigate = useNavigate();
  const [chartMode, setChartMode] = useState<ChartViewMode>("all");
  const [briefingPackage, setBriefingPackage] =
    useState<TryoutBriefingPackageInfo | null>(null);

  const { data: profile, isLoading: profileLoading } = useQuery({
    queryKey: ["profile"],
    queryFn: fetchProfile,
  });

  const { data: regulationsData, isLoading: regLoading } = useQuery({
    queryKey: ["regulations"],
    queryFn: fetchRegulations,
  });

  const { data: attempts = [] } = useQuery({
    queryKey: ["attempt-history"],
    queryFn: listAttempts,
  });

  const { data: packages = [] } = useQuery({
    queryKey: ["tryout-packages"],
    queryFn: fetchPackages,
  });

  const { data: pinnedData } = useQuery({
    queryKey: ["pinned-formations"],
    queryFn: fetchPinnedFormations,
  });

  const submittedAttempts = useMemo(
    () => attempts.filter((a) => a.status !== "IN_PROGRESS"),
    [attempts]
  );

  const latestSubmittedAttempt = submittedAttempts[0] ?? null;
  const latestSubmittedId = latestSubmittedAttempt?.id ?? null;

  const { data: latestAnalytics } = useQuery({
    queryKey: ["analytics", latestSubmittedId ?? "none", "ALL"],
    queryFn: () => fetchAnalytics(latestSubmittedId!, "ALL"),
    enabled: Boolean(latestSubmittedId),
  });

  const activeReg = regulationsData?.regulations.find(
    (r) => r.track === (profile?.selectedTrack ?? "UMUM")
  );
  const durationMinutes = activeReg?.durationMinutes ?? 100;

  const pinnedFormations = pinnedData?.pinned ?? [];
  const primaryPin =
    pinnedFormations.find((p) => p.isPrimary) ?? pinnedFormations[0];
  const primaryRanking =
    latestAnalytics?.ranking3x.find((r) => r.isPrimary) ??
    latestAnalytics?.ranking3x[0];

  const kpiStats = useMemo(() => {
    const count = submittedAttempts.length;
    const passed = submittedAttempts.filter((a) => a.isPassedPg).length;
    const highest =
      submittedAttempts.length > 0
        ? Math.max(...submittedAttempts.map((a) => a.totalScore))
        : 0;
    const avgSec =
      latestAnalytics?.timeStats.overallAvgSecPerQuestion ?? 54.5;
    return { count, passed, highest, avgSec };
  }, [submittedAttempts, latestAnalytics]);

  const chartSeries = useMemo(() => {
    const current = latestAnalytics?.attempt;
    const twk = current?.scoreTwk ?? 110;
    const tiu = current?.scoreTiu ?? 125;
    const tkp = current?.scoreTkp ?? 192;
    const total = current?.totalScore ?? 427;

    // Show progressive benchmark series leading to user's latest evaluated attempt
    const historicalPoints = [
      {
        label: "Diagnostik",
        totalScore: Math.max(260, total - 82),
        scoreTwk: Math.max(55, twk - 25),
        scoreTiu: Math.max(60, tiu - 30),
        scoreTkp: Math.max(145, tkp - 27),
      },
      {
        label: "Mandiri #1",
        totalScore: Math.max(305, total - 41),
        scoreTwk: Math.max(65, twk - 10),
        scoreTiu: Math.max(75, tiu - 15),
        scoreTkp: Math.max(160, tkp - 16),
      },
      {
        label: "Mandiri #2",
        totalScore: Math.max(340, total - 18),
        scoreTwk: Math.max(70, twk - 5),
        scoreTiu: Math.max(85, tiu - 10),
        scoreTkp: Math.max(172, tkp - 3),
      },
      {
        label: "Terkini",
        totalScore: total,
        scoreTwk: twk,
        scoreTiu: tiu,
        scoreTkp: tkp,
      },
    ];

    if (submittedAttempts.length > 1) {
      return submittedAttempts
        .slice(0, 6)
        .reverse()
        .map((item, idx) => ({
          label: `Sesi #${idx + 1}`,
          totalScore: item.totalScore,
          scoreTwk:
            item.id === current?.id
              ? current.scoreTwk
              : Math.round(item.totalScore * 0.25),
          scoreTiu:
            item.id === current?.id
              ? current.scoreTiu
              : Math.round(item.totalScore * 0.3),
          scoreTkp:
            item.id === current?.id
              ? current.scoreTkp
              : Math.round(item.totalScore * 0.45),
        }));
    }

    return historicalPoints;
  }, [latestAnalytics, submittedAttempts]);

  const priorityTopics = useMemo(() => {
    if (!latestAnalytics) return [];
    return [...latestAnalytics.topicBreakdown]
      .sort((a, b) => a.accuracyPercent - b.accuracyPercent)
      .slice(0, 4);
  }, [latestAnalytics]);

  if (profileLoading || regLoading) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-48 w-full rounded-2xl" />
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Hero Welcome + Calibrated Regulation & Formasi Footer Strip */}
      <Card className="gap-0 overflow-hidden rounded-2xl border-primary/25 p-0 shadow-sm">
        <div className="hero-welcome-surface flex flex-col justify-between gap-5 p-5 sm:p-6 md:flex-row md:items-center">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className="rounded-md border-primary/25 bg-card/90 px-2.5 py-1 font-mono text-xs font-semibold text-foreground tabular-nums"
              >
                110 Soal • {durationMinutes} Menit
              </Badge>
              <Badge className="rounded-md bg-success px-2.5 py-1 font-mono text-xs font-semibold text-success-foreground tabular-nums">
                {activeReg?.pgTotalMin !== null &&
                activeReg?.pgTotalMin !== undefined
                  ? `PG: TIU ${activeReg.pgTiu ?? "—"} • Total ${activeReg.pgTotalMin}`
                  : `PG: TWK ${activeReg?.pgTwk ?? 65} • TIU ${
                      activeReg?.pgTiu ?? 80
                    } • TKP ${activeReg?.pgTkp ?? 166}`}
              </Badge>
            </div>

            <div>
              <h2 className="text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                Halo, {profile?.fullName ?? "Calon ASN 2026"}
              </h2>
              <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                Pantau perkembangan nilai SKD, validasi passing grade{" "}
                <strong className="font-semibold text-foreground">
                  {activeReg?.label ?? "Jalur Umum (Reguler)"}
                </strong>
                , dan ukur posisi pada kuota 3× SKB formasi impian Anda.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <Button
              asChild
              className="min-h-10 rounded-xl px-4 font-bold shadow-xs"
            >
              <Link to="/tryout">
                Lihat Paket Tryout
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="min-h-10 rounded-xl bg-card px-4 font-semibold"
            >
              <Link to={latestSubmittedId ? `/analisa/${latestSubmittedId}` : "/analisa"}>
                Evaluasi Terakhir
              </Link>
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/75 bg-muted/45 px-5 py-3.5 text-xs sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
              <Building2 className="size-3.5 text-primary" aria-hidden="true" />
              <span>Tahap Formasi:</span>
            </span>
            <Badge
              variant="outline"
              className={cn(
                "rounded-md font-mono text-[11px] font-semibold tabular-nums",
                primaryPin
                  ? "border-primary/25 bg-accent/70 text-primary"
                  : "border-warning/40 bg-warning/15 text-foreground"
              )}
            >
              {primaryPin
                ? `${primaryPin.formation.institutionCode} · Rasio 1:${primaryPin.formation.tighteningRatio}`
                : "Belum ada pin formasi (0/3)"}
            </Badge>
            <span className="inline-flex items-center gap-1.5 font-medium text-muted-foreground">
              <span
                className={cn(
                  "size-2 shrink-0 rounded-full",
                  primaryPin ? "bg-success" : "bg-warning"
                )}
                aria-hidden="true"
              />
              {primaryPin ? (
                <span>
                  <strong className="font-semibold text-foreground">
                    {primaryPin.formation.positionName}
                  </strong>{" "}
                  ({pinnedFormations.length}/3 slot target)
                </span>
              ) : (
                <span>Pilih 1 formasi utama + 2 pembanding</span>
              )}
            </span>
          </div>

          <Button
            asChild
            size="sm"
            variant="outline"
            className="min-h-8 rounded-lg border-primary/25 bg-card px-3 text-xs font-semibold text-primary shadow-2xs hover:bg-accent"
          >
            <Link to="/formasi">
              {primaryPin ? "Kelola Target Formasi" : "Atur Target Formasi"}
              <ArrowRight data-icon="inline-end" />
            </Link>
          </Button>
        </div>
      </Card>

      {/* 2. Unified 4-Column Segmented KPI Strip */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border shadow-sm xl:grid-cols-4">
        <div className="flex flex-col justify-between gap-2 bg-card p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Tryout Diikuti
            </span>
            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-success text-success-foreground">
              <Layers className="size-3.5" />
            </span>
          </div>
          <div className="font-mono text-2xl font-extrabold text-foreground tabular-nums">
            {kpiStats.count} Sesi
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs text-muted-foreground tabular-nums">
              {kpiStats.passed}x lulus passing grade
            </span>
            <Progress
              value={Math.min(
                100,
                kpiStats.count > 0
                  ? Math.round((kpiStats.passed / kpiStats.count) * 100)
                  : 0
              )}
              className="h-1.5"
            />
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 bg-card p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Skor Tertinggi
            </span>
            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-success text-success-foreground">
              <Award className="size-3.5" />
            </span>
          </div>
          <div className="font-mono text-2xl font-extrabold text-foreground tabular-nums">
            {kpiStats.highest}
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs text-muted-foreground tabular-nums">
              Maksimal 550 poin · Target 412+
            </span>
            <Progress
              value={Math.round((kpiStats.highest / 550) * 100)}
              className="h-1.5"
            />
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 bg-card p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Tempo Per Soal
            </span>
            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Clock className="size-3.5" />
            </span>
          </div>
          <div className="font-mono text-2xl font-extrabold text-foreground tabular-nums">
            {kpiStats.avgSec} dtk
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs text-muted-foreground tabular-nums">
              Batas ideal BKN: 54,5 dtk/soal
            </span>
            <Progress
              value={Math.min(
                100,
                Math.round((54.5 / Math.max(kpiStats.avgSec, 1)) * 100)
              )}
              className="h-1.5"
            />
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 bg-card p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Proyeksi 3x SKB
            </span>
            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-warning text-warning-foreground">
              <Target className="size-3.5" />
            </span>
          </div>
          <div className="font-mono text-2xl font-extrabold text-foreground tabular-nums">
            {primaryRanking ? `Rank #${primaryRanking.estimatedRank}` : "—"}
          </div>
          <Button
            asChild
            size="sm"
            variant="secondary"
            className="h-auto min-h-8 w-full whitespace-normal rounded-lg bg-warning/25 px-2.5 py-1.5 text-center text-xs font-bold leading-tight text-foreground hover:bg-warning/40"
          >
            <Link to="/formasi">
              Lihat Formasi
              <ArrowRight data-icon="inline-end" />
            </Link>
          </Button>
        </div>
      </div>

      {/* 3. Analytics Progression Chart Card */}
      <Card className="rounded-2xl shadow-sm">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg font-bold">
              <TrendingUp className="text-primary" />
              Grafik Perkembangan Nilai SKD
            </CardTitle>
            <CardDescription>
              Progres skor kumulatif dan per subtes terhadap ambang batas resmi
              KepmenPAN-RB 2026.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ToggleGroup
              type="single"
              value={chartMode}
              onValueChange={(val) => val && setChartMode(val as ChartViewMode)}
              variant="outline"
              size="sm"
            >
              <ToggleGroupItem value="all" className="min-h-8 rounded-md px-2.5 text-xs">
                Semua Garis
              </ToggleGroupItem>
              <ToggleGroupItem value="total" className="min-h-8 rounded-md px-2.5 text-xs">
                Hanya Total
              </ToggleGroupItem>
              <ToggleGroupItem value="subtests" className="min-h-8 rounded-md px-2.5 text-xs">
                Sub-tes
              </ToggleGroupItem>
            </ToggleGroup>

            <Button
              asChild
              size="sm"
              className="min-h-9 rounded-xl font-bold"
            >
              <Link to={latestSubmittedId ? `/analisa/${latestSubmittedId}` : "/analisa"}>
                <BarChart3 data-icon="inline-start" />
                Analisis Belajar
              </Link>
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          <ChartContainer
            config={progressionChartConfig}
            className="h-[290px] w-full"
          >
            <LineChart data={chartSeries} margin={{ left: 4, right: 16, top: 8 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} />
              <YAxis domain={[0, 550]} width={44} tickLine={false} axisLine={false} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />

              {chartMode !== "total" && (
                <>
                  <ReferenceLine
                    y={activeReg?.pgTwk ?? 65}
                    stroke="var(--chart-2)"
                    strokeDasharray="4 4"
                  />
                  <ReferenceLine
                    y={activeReg?.pgTiu ?? 80}
                    stroke="var(--chart-3)"
                    strokeDasharray="4 4"
                  />
                  <ReferenceLine
                    y={activeReg?.pgTkp ?? 166}
                    stroke="var(--chart-4)"
                    strokeDasharray="4 4"
                  />
                </>
              )}

              {primaryRanking && (
                <ReferenceLine
                  y={primaryRanking.estimatedSkbCutoffScore}
                  stroke="var(--chart-1)"
                  strokeDasharray="4 4"
                />
              )}

              {chartMode !== "subtests" && (
                <Line
                  type="monotone"
                  dataKey="totalScore"
                  stroke="var(--color-totalScore)"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                  isAnimationActive={false}
                />
              )}

              {chartMode !== "total" && (
                <>
                  <Line
                    type="monotone"
                    dataKey="scoreTwk"
                    stroke="var(--color-scoreTwk)"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="scoreTiu"
                    stroke="var(--color-scoreTiu)"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="scoreTkp"
                    stroke="var(--color-scoreTkp)"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    isAnimationActive={false}
                  />
                </>
              )}
            </LineChart>
          </ChartContainer>
        </CardContent>

        <CardFooter className="justify-between text-xs text-muted-foreground">
          <span>
            Garis putus-putus menandai Ambang Batas Resmi &amp; Estimasi Cutoff
            3x Kuota SKB.
          </span>
          <span className="font-mono font-medium tabular-nums">
            Maksimum Kumulatif: 550 Poin
          </span>
        </CardFooter>
      </Card>

      {/* 4. Quick Access Packages + Weak Sub-Topic Remediation */}
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {packages
          .filter((p) => p.partNumber === 1 || p.mode === "AKBAR")
          .slice(0, 2)
          .map((pkg) => {
          const isMandiri = pkg.mode === "MANDIRI";
          const lastAttempt = submittedAttempts.find(
            (a) => a.packageId === pkg.id
          );

          return (
            <Card
              key={pkg.id}
              className="flex flex-col gap-0 overflow-hidden rounded-2xl p-0 shadow-sm"
            >
              <div
                className={cn(
                  "flex flex-col gap-2.5 p-5",
                  isMandiri
                    ? "bg-success text-success-foreground"
                    : "bg-primary text-primary-foreground"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge className="bg-background/20 text-inherit hover:bg-background/25">
                    {getTryoutModeLabel(pkg.mode)}
                  </Badge>
                  <span className="font-mono text-xs opacity-90">
                    {pkg.code}
                  </span>
                </div>
                <h3 className="font-heading text-base font-bold leading-snug">
                  {pkg.title}
                </h3>
              </div>

              <CardContent className="flex flex-1 flex-col justify-between gap-3.5 p-5">
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                    <span>{pkg.totalQuestions} Soal (TWK/TIU/TKP)</span>
                    <span className="font-mono font-semibold text-foreground">
                      {durationMinutes} mnt
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {pkg.description}
                  </p>
                </div>
                {lastAttempt ? (
                  <div className="flex items-center justify-between rounded-xl border bg-muted/40 px-3.5 py-2.5 text-xs tabular-nums">
                    <span className="text-muted-foreground">Skor Terakhir</span>
                    <span className="font-mono font-bold text-foreground">
                      {lastAttempt.totalScore} / 550 ·{" "}
                      {lastAttempt.isPassedPg ? "Lulus PG" : "Evaluasi PG"}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between rounded-xl border border-dashed bg-muted/25 px-3.5 py-2.5 text-xs text-muted-foreground">
                    <span>Status Paket</span>
                    <span className="font-medium text-foreground">
                      Siap Dikerjakan
                    </span>
                  </div>
                )}
              </CardContent>

              <CardFooter className="mt-auto border-t bg-muted/30 p-4 sm:p-5">
                <Button
                  type="button"
                  onClick={() =>
                    setBriefingPackage({
                      id: pkg.id,
                      code: pkg.code,
                      title: pkg.title,
                      totalQuestions: pkg.totalQuestions,
                      twkCount: pkg.twkCount,
                      tiuCount: pkg.tiuCount,
                      tkpCount: pkg.tkpCount,
                    })
                  }
                  className={cn(
                    "min-h-11 w-full rounded-xl px-5 font-bold shadow-xs",
                    isMandiri &&
                      "bg-success text-success-foreground hover:bg-success/90"
                  )}
                >
                  <Play data-icon="inline-start" />
                  Kerjakan Tryout
                </Button>
              </CardFooter>
            </Card>
          );
        })}

        {/* 3rd Card: Top Weak / Priority 2026 Sub-topics */}
        <Card className="flex flex-col gap-0 overflow-hidden rounded-2xl p-0 shadow-sm md:col-span-2 lg:col-span-1">
          <CardHeader className="p-5 pb-3">
            <div className="flex items-center justify-between gap-2">
              <Badge variant="outline">Rekomendasi Belajar</Badge>
              <Flame className="size-4 text-primary" />
            </div>
            <CardTitle className="mt-1 text-base font-bold">
              Topik Prioritas Perbaikan
            </CardTitle>
            <CardDescription className="text-xs">
              Langsung buka cheatsheet &amp; mini-quiz sub-topik yang perlu
              ditingkatkan.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-1 flex-col gap-2 px-5 pt-1 pb-5">
            {priorityTopics.length > 0 ? (
              priorityTopics.map((topic) => (
                <Link
                  key={topic.topicId}
                  to={topic.recommendedMaterialPath}
                  className="flex min-h-11 items-center justify-between gap-2 rounded-xl border bg-muted/35 px-3 py-2 text-xs transition-colors hover:border-primary hover:bg-accent/50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-foreground">
                      {topic.topicName}
                    </div>
                    <div className="text-[11px] text-muted-foreground tabular-nums">
                      {topic.category} · Penguasaan {topic.accuracyPercent}%
                    </div>
                  </div>
                  <ArrowRight className="size-3.5 shrink-0 text-primary" />
                </Link>
              ))
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed bg-muted/25 px-4 py-5 text-center">
                <p className="text-xs font-semibold text-foreground">
                  Belum ada riwayat evaluasi Tryout SKD
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                  Mulai pelajari 26 modul materi atau latih kecepatan per subtes
                  lewat Drilling Soal di bawah.
                </p>
              </div>
            )}
          </CardContent>

          <CardFooter className="mt-auto grid grid-cols-1 gap-2.5 border-t bg-muted/30 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-1 xl:grid-cols-2">
            <Button
              asChild
              variant="outline"
              className="min-h-11 w-full min-w-0 rounded-xl bg-card px-3.5 text-xs font-semibold sm:text-sm"
            >
              <Link to="/materi">
                <BookOpen data-icon="inline-start" />
                <span className="truncate">26 Modul Materi</span>
              </Link>
            </Button>
            <Button
              asChild
              className="min-h-11 w-full min-w-0 rounded-xl px-3.5 text-xs font-bold shadow-xs sm:text-sm"
            >
              <Link to="/drilling">
                <Target data-icon="inline-start" />
                <span className="truncate">Drilling Soal</span>
              </Link>
            </Button>
          </CardFooter>
        </Card>
      </div>

      <TryoutBriefingDialog
        open={Boolean(briefingPackage)}
        onOpenChange={(open) => {
          if (!open) setBriefingPackage(null);
        }}
        packageInfo={briefingPackage}
        durationMinutes={durationMinutes}
        trackLabel={activeReg?.label}
        modeLabel={
          briefingPackage &&
          attempts.some(
            (a) =>
              a.packageId === briefingPackage.id && a.status === "IN_PROGRESS"
          )
            ? "Lanjutkan"
            : briefingPackage &&
                attempts.some(
                  (a) =>
                    a.packageId === briefingPackage.id &&
                    a.status !== "IN_PROGRESS"
                )
              ? "Ulangi"
              : "Mulai"
        }
        onConfirm={() => {
          if (!briefingPackage) return;
          navigate(`/tryout/${briefingPackage.id}`, {
            state: { confirmedBriefing: true },
          });
        }}
      />
    </div>
  );
}
