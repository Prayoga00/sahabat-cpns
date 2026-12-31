import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  FileCheck2,
  Flag,
  History,
  Keyboard,
  LayoutGrid,
  Lock,
  Send,
  ShieldCheck,
  Sparkles,
  Unlock,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { CheckoutDialog } from "@/app/components/CheckoutDialog";
import {
  CopyProtectedContent,
  useCopyProtectionGuard,
} from "@/app/components/CopyProtectedContent";
import { EntitlementBar } from "@/app/components/EntitlementBar";
import { formatClock, OPTION_KEYS } from "@/app/lib/exam-helpers";
import { MathText } from "@/app/components/MathText";
import { QuestionPaletteGrid } from "@/app/components/QuestionPaletteGrid";
import { QuestionStimulus } from "@/app/components/QuestionStimulus";
import {
  clearTryoutBriefed,
  hasTryoutBriefed,
  TryoutBriefingDialog,
  type TryoutBriefingPackageInfo,
} from "@/app/components/TryoutBriefingDialog";
import { TryoutPartCard } from "@/app/components/TryoutPartCard";
import {
  ApiClientError,
  fetchEntitlements,
  fetchPackages,
  fetchProfile,
  fetchRegulations,
  listAttempts,
  SEED_TRYOUT_BUNDLES,
  startExam,
  submitExam,
  syncExamAnswer,
} from "@/app/lib/api-client";
import { useWorkspaceStore } from "@/app/store/workspace-store";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Progress } from "@/components/ui/progress";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import type { StartExamResponse } from "@/types/api";
import type {
  BundleSeriesId,
  DraftAnswer,
  OptionKey,
  TestCategory,
} from "@/types/domain";

export function TryoutPage() {
  const { packageId } = useParams<{ packageId?: string }>();
  if (packageId) {
    return <ActiveExamRunner packageId={packageId} />;
  }
  return <TryoutLobby />;
}

function TryoutLobby() {
  const navigate = useNavigate();

  const { data: packages = [], isLoading: pkgLoading } = useQuery({
    queryKey: ["tryout-packages"],
    queryFn: fetchPackages,
  });

  const { data: profile } = useQuery({
    queryKey: ["profile"],
    queryFn: fetchProfile,
  });

  const { data: regulationsData } = useQuery({
    queryKey: ["regulations"],
    queryFn: fetchRegulations,
  });

  const { data: attempts = [] } = useQuery({
    queryKey: ["attempt-history"],
    queryFn: listAttempts,
  });

  const { data: entitlementsData } = useQuery({
    queryKey: ["entitlements"],
    queryFn: fetchEntitlements,
  });

  const [seriesFilter, setSeriesFilter] = useState<
    "ALL" | BundleSeriesId | "AKBAR"
  >("ALL");
  const [searchTerm, setSearchTerm] = useState("");
  const [briefingPackage, setBriefingPackage] =
    useState<TryoutBriefingPackageInfo | null>(null);

  const filteredPackages = useMemo(() => {
    return packages.filter((pkg) => {
      if (seriesFilter === "AKBAR" && pkg.mode !== "AKBAR") return false;
      if (
        (seriesFilter === "BUNDLING_3" ||
          seriesFilter === "BUNDLING_6" ||
          seriesFilter === "BUNDLING_12") &&
        pkg.bundleId !== seriesFilter
      ) {
        return false;
      }
      if (searchTerm.trim()) {
        const hay = `${pkg.title} ${pkg.code} ${pkg.description}`.toLowerCase();
        if (!hay.includes(searchTerm.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [packages, seriesFilter, searchTerm]);

  const activeReg = regulationsData?.regulations.find(
    (r) => r.track === (profile?.selectedTrack ?? "UMUM")
  );

  if (pkgLoading) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-24 w-full rounded-xl" />
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="h-72 rounded-xl" />
          <Skeleton className="h-72 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">110 Soal Standar BKN</Badge>
            <Badge variant="secondary" className="tabular-nums">
              <ShieldCheck data-icon="inline-start" />
              {activeReg?.label ?? "Jalur Umum"} ({activeReg?.durationMinutes ?? 100} Menit)
            </Badge>
          </div>
          <h2 className="font-heading text-2xl font-extrabold tracking-tight md:text-3xl">
            Simulasi Tryout CAT SKD CPNS 2026
          </h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            30 TWK (+5/0), 35 TIU (+5/0), dan 45 TKP (bobot 1–5/0). Kunci jawaban
            disembunyikan penuh selama ujian berlangsung dan otomatis tersimpan
            per nomor.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button asChild variant="secondary" className="min-h-10 shrink-0">
            <Link to="/paket">Paket &amp; Harga</Link>
          </Button>
          <Button asChild variant="outline" className="min-h-10 shrink-0">
            <Link to="/onboarding">Ubah Kalibrasi Jalur</Link>
          </Button>
        </div>
      </div>

      <EntitlementBar />

      <Alert>
        <Keyboard />
        <AlertTitle>Navigasi Pintasan Keyboard CAT Aktif</AlertTitle>
        <AlertDescription>
          Selama simulasi berjalan, gunakan tombol{" "}
          <strong className="font-mono">A–E</strong> untuk memilih jawaban,{" "}
          <strong className="font-mono">R</strong> untuk menandai ragu-ragu, serta{" "}
          <strong className="font-mono">← / →</strong> untuk berpindah nomor soal.
        </AlertDescription>
      </Alert>

      {/* Package Filter Bar */}
      <Card className="rounded-2xl shadow-sm">
        <CardContent className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between">
          <Tabs
            value={seriesFilter}
            onValueChange={(v) =>
              setSeriesFilter(v as "ALL" | BundleSeriesId | "AKBAR")
            }
            className="w-full lg:w-auto"
          >
            <TabsList className="grid h-auto w-full grid-cols-2 gap-1 sm:inline-flex sm:w-auto sm:flex-wrap">
              <TabsTrigger value="ALL">Semua Seri (22)</TabsTrigger>
              <TabsTrigger value="BUNDLING_3">Bundling 3 TO (1–3)</TabsTrigger>
              <TabsTrigger value="BUNDLING_6">Bundling 6 TO (4–9)</TabsTrigger>
              <TabsTrigger value="BUNDLING_12">
                Bundling 12 TO (10–21)
              </TabsTrigger>
              <TabsTrigger value="AKBAR">Tryout Akbar</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="w-full lg:w-72">
            <InputGroup className="h-10 rounded-xl bg-muted/45">
              <InputGroupAddon align="inline-start">
                <Keyboard />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari kode atau judul tryout…"
                aria-label="Cari paket tryout"
                autoComplete="off"
                spellCheck={false}
              />
            </InputGroup>
          </div>
        </CardContent>
      </Card>

      {/* Seri Bundling Showcase (Level 1 ala paket bundling) */}
      {seriesFilter === "ALL" && !searchTerm.trim() && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-heading text-lg font-extrabold text-foreground">
                Seri Bundling Tryout SKD 2026
              </h3>
              <p className="text-xs text-muted-foreground">
                Semua seri Bundling 3 TO (Part 1–3), Bundling 6 TO (Part 4–9),
                dan Bundling 12 TO (Part 10–21) menyajikan simulasi CAT SKD
                keseluruhan tipe soal TWK, TIU, dan TKP (110 soal/Part).
              </p>
            </div>
            <Badge variant="outline" className="tabular-nums">
              Total 21 Part SKD + Akbar
            </Badge>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {SEED_TRYOUT_BUNDLES.map((bundle) => {
              const partsInBundle = packages.filter(
                (p) => p.bundleId === bundle.id
              );
              const partIds = new Set(partsInBundle.map((p) => p.id));
              const donePartsCount = new Set(
                attempts
                  .filter(
                    (a) => a.status !== "IN_PROGRESS" && partIds.has(a.packageId)
                  )
                  .map((a) => a.packageId)
              ).size;
              const pct =
                partsInBundle.length > 0
                  ? Math.round((donePartsCount / partsInBundle.length) * 100)
                  : 0;
              const bannerClass =
                bundle.accentTone === "success"
                  ? "bg-success text-success-foreground"
                  : bundle.accentTone === "warning"
                    ? "bg-warning text-warning-foreground"
                    : "bg-primary text-primary-foreground";

              return (
                <Card
                  key={bundle.id}
                  className="flex min-w-0 flex-col overflow-hidden rounded-2xl p-0 shadow-sm"
                >
                  <div className={cn("flex flex-col gap-2 p-4", bannerClass)}>
                    <div className="flex items-center justify-between gap-2">
                      <Badge className="bg-background/20 font-semibold text-inherit hover:bg-background/25">
                        {bundle.partRangeLabel}
                      </Badge>
                      <span className="font-mono text-xs opacity-90">
                        {bundle.totalPackages} TO · {bundle.totalPackages * 110}{" "}
                        Soal
                      </span>
                    </div>
                    <CardTitle className="text-lg font-extrabold text-inherit">
                      {bundle.title}
                    </CardTitle>
                  </div>

                  <CardContent className="flex flex-1 flex-col justify-between gap-3 p-4">
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {bundle.description}
                    </p>

                    <div className="flex flex-col gap-1.5 rounded-xl border bg-muted/35 p-3">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="text-muted-foreground">
                          Progres pengerjaan
                        </span>
                        <span className="font-mono font-bold text-foreground">
                          {donePartsCount} / {partsInBundle.length} Part ({pct}
                          %)
                        </span>
                      </div>
                      <Progress value={pct} className="h-1.5" />
                    </div>
                  </CardContent>

                  <CardFooter className="mt-auto grid grid-cols-2 gap-2.5 border-t bg-muted/30 p-4">
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-10 min-w-0 rounded-xl bg-card px-3.5 font-semibold"
                      onClick={() => setSeriesFilter(bundle.id)}
                    >
                      Filter Tab
                    </Button>
                    <Button
                      asChild
                      className="min-h-10 min-w-0 rounded-xl px-3.5 font-bold"
                    >
                      <Link to={`/tryout/bundling/${bundle.slug}`}>
                        Buka Seri
                        <ArrowRight data-icon="inline-end" />
                      </Link>
                    </Button>
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filteredPackages.map((pkg) => {
          const inProgress = attempts.find(
            (a) => a.packageId === pkg.id && a.status === "IN_PROGRESS"
          );
          const lastDone = attempts.find(
            (a) => a.packageId === pkg.id && a.status !== "IN_PROGRESS"
          );

          return (
            <TryoutPartCard
              key={pkg.id}
              pkg={pkg}
              inProgress={inProgress}
              lastDone={lastDone}
              durationMinutes={activeReg?.durationMinutes ?? 100}
              entitlement={entitlementsData?.entitlement}
            />
          );
        })}
      </div>

      {/* Attempt History */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Award className="text-primary" />
              Riwayat Sesi &amp; Hasil Tryout
            </CardTitle>
            <CardDescription>
              Buka kembali sesi aktif atau tinjau hasil nilai, pembahasan per
              nomor, dan analisis hasil belajar.
            </CardDescription>
          </div>
          <Button asChild variant="outline" size="sm" className="shrink-0">
            <Link to="/tryout/riwayat">
              <History data-icon="inline-start" />
              Semua Histori
              <ArrowRight data-icon="inline-end" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {attempts.map((attempt) => (
            <div
              key={attempt.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3.5"
            >
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-sm">
                    {attempt.packageTitle}
                  </span>
                  <Badge
                    variant={
                      attempt.status === "IN_PROGRESS"
                        ? "secondary"
                        : attempt.isPassedPg
                        ? "default"
                        : "destructive"
                    }
                  >
                    {attempt.status === "IN_PROGRESS"
                      ? "Sedang Berjalan"
                      : attempt.isPassedPg
                      ? "Lulus Passing Grade"
                      : "Belum Lulus PG"}
                  </Badge>
                </div>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {attempt.submittedAt
                    ? `Dikumpulkan: ${new Date(attempt.submittedAt).toLocaleString("id-ID")}`
                    : `Dimulai: ${new Date(attempt.startedAt).toLocaleString("id-ID")}`}
                </span>
              </div>

              <div className="flex items-center gap-3">
                {attempt.status !== "IN_PROGRESS" && (
                  <div className="text-right tabular-nums">
                    <div className="text-xs text-muted-foreground">Skor Total</div>
                    <div className="font-heading text-lg font-semibold">
                      {attempt.totalScore} / 550
                    </div>
                  </div>
                )}

                {attempt.status === "IN_PROGRESS" ? (
                  <Button
                    type="button"
                    size="sm"
                    className="min-h-10"
                    onClick={() => {
                      const pkg = packages.find(
                        (p) => p.id === attempt.packageId
                      );
                      setBriefingPackage({
                        id: attempt.packageId,
                        code: pkg?.code,
                        title: pkg?.title ?? attempt.packageTitle,
                        totalQuestions: pkg?.totalQuestions ?? 110,
                        twkCount: pkg?.twkCount ?? 30,
                        tiuCount: pkg?.tiuCount ?? 35,
                        tkpCount: pkg?.tkpCount ?? 45,
                      });
                    }}
                  >
                    Lanjutkan
                  </Button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button asChild variant="outline" size="sm" className="min-h-10">
                      <Link to={`/tryout/hasil/${attempt.packageId}/${attempt.id}`}>
                        <FileCheck2 data-icon="inline-start" />
                        Hasil
                      </Link>
                    </Button>
                    <Button asChild size="sm" className="min-h-10">
                      <Link to={`/tryout/pembahasan/${attempt.id}`}>
                        <BookOpen data-icon="inline-start" />
                        Pembahasan
                      </Link>
                    </Button>
                    <Button asChild variant="ghost" size="sm" className="min-h-10">
                      <Link to={`/analisa/${attempt.id}`}>
                        <BarChart3 data-icon="inline-start" />
                        Analisa
                      </Link>
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <TryoutBriefingDialog
        open={Boolean(briefingPackage)}
        onOpenChange={(open) => {
          if (!open) setBriefingPackage(null);
        }}
        packageInfo={briefingPackage}
        durationMinutes={activeReg?.durationMinutes ?? 100}
        trackLabel={activeReg?.label}
        modeLabel="Lanjutkan"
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

function ActiveExamRunner({ packageId }: { packageId: string }) {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isLocationConfirmed = Boolean(
    (location.state as { confirmedBriefing?: boolean } | null)
      ?.confirmedBriefing
  );
  const [briefingConfirmed, setBriefingConfirmed] = useState<boolean>(
    () => isLocationConfirmed || hasTryoutBriefed(packageId)
  );

  useEffect(() => {
    setBriefingConfirmed(
      isLocationConfirmed || hasTryoutBriefed(packageId)
    );
  }, [packageId, isLocationConfirmed]);

  const { data: previewPackages = [] } = useQuery({
    queryKey: ["tryout-packages"],
    queryFn: fetchPackages,
    enabled: !briefingConfirmed,
  });

  const { data: previewProfile } = useQuery({
    queryKey: ["profile"],
    queryFn: fetchProfile,
    enabled: !briefingConfirmed,
  });

  const { data: previewRegulations } = useQuery({
    queryKey: ["regulations"],
    queryFn: fetchRegulations,
    enabled: !briefingConfirmed,
  });

  const { data: previewAttempts = [] } = useQuery({
    queryKey: ["attempt-history"],
    queryFn: listAttempts,
    enabled: !briefingConfirmed,
  });
  const setActiveAttemptId = useWorkspaceStore(
    (state) => state.setActiveAttemptId
  );
  const setLastAnalyticsAttemptId = useWorkspaceStore(
    (state) => state.setLastAnalyticsAttemptId
  );

  const [session, setSession] = useState<StartExamResponse | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [lockInfo, setLockInfo] = useState<{
    message: string;
    canUseQuota: boolean;
    tryoutQuota: number;
  } | null>(null);
  const [consumeQuotaOnRetry, setConsumeQuotaOnRetry] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [paletteFilter, setPaletteFilter] = useState<TestCategory | "ALL">(
    "ALL"
  );
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [draftsByQId, setDraftsByQId] = useState<Record<string, DraftAnswer>>(
    {}
  );
  const [syncState, setSyncState] = useState<"idle" | "saving" | "saved">(
    "saved"
  );
  const [remainingSec, setRemainingSec] = useState<number | null>(null);

  const serverOffsetMsRef = useRef(0);
  const autoSubmittedRef = useRef(false);
  const draftsRef = useRef<Record<string, DraftAnswer>>({});
  draftsRef.current = draftsByQId;

  // Initialize / Resume CAT Session
  useEffect(() => {
    if (!briefingConfirmed) {
      return;
    }
    let active = true;
    setLoadingSession(true);
    setSessionError(null);
    setLockInfo(null);

    startExam({ packageId, consumeQuota: consumeQuotaOnRetry })
      .then((res) => {
        if (!active) return;
        setConsumeQuotaOnRetry(false);
        void queryClient.invalidateQueries({ queryKey: ["entitlements"] });
        setSession(res);
        setActiveAttemptId(res.attemptId);

        serverOffsetMsRef.current =
          new Date(res.serverNow).getTime() - Date.now();
        const initialRemaining = Math.max(
          0,
          Math.floor(
            (new Date(res.serverEndTime).getTime() -
              (Date.now() + serverOffsetMsRef.current)) /
              1000
          )
        );
        setRemainingSec(initialRemaining);

        // Merge saved answers from backend/adapter and dedicated localStorage attempt cache
        const map: Record<string, DraftAnswer> = {};
        for (const ans of res.savedAnswers) {
          map[ans.questionId] = ans;
        }
        try {
          const cachedRaw = window.localStorage.getItem(
            `sahabat_cpns_attempt_${res.attemptId}`
          );
          if (cachedRaw) {
            const cached = JSON.parse(cachedRaw) as Record<string, DraftAnswer>;
            for (const [qId, ans] of Object.entries(cached)) {
              const prev = map[qId];
              if (
                !prev ||
                new Date(ans.updatedAt).getTime() >=
                  new Date(prev.updatedAt).getTime()
              ) {
                map[qId] = ans;
              }
            }
          }
        } catch {
          // Ignore malformed local backup
        }

        setDraftsByQId(map);
        setLoadingSession(false);

        if (res.resumed) {
          toast.info("Sesi CAT sebelumnya dilanjutkan", {
            description: `${Object.values(map).filter((d) => d.option !== null).length} jawaban tersimpan dipulihkan.`,
          });
        }
      })
      .catch((err) => {
        if (!active) return;
        setConsumeQuotaOnRetry(false);
        if (err instanceof ApiClientError && err.code === "PAYMENT_REQUIRED") {
          const details =
            err.details && typeof err.details === "object"
              ? (err.details as { canUseQuota?: boolean; tryoutQuota?: number })
              : {};
          setLockInfo({
            message: err.message,
            canUseQuota: Boolean(details.canUseQuota),
            tryoutQuota: Number(details.tryoutQuota ?? 0),
          });
          setLoadingSession(false);
          return;
        }
        setSessionError(
          err instanceof Error
            ? err.message
            : "Tidak dapat memulai simulasi Tryout CAT."
        );
        setLoadingSession(false);
      });

    return () => {
      active = false;
    };
  }, [
    packageId,
    briefingConfirmed,
    setActiveAttemptId,
    retryNonce,
    consumeQuotaOnRetry,
    queryClient,
  ]);

  const submitMutation = useMutation({
    mutationFn: submitExam,
    onSuccess: (res) => {
      setSubmitError(null);
      setConfirmSubmitOpen(false);
      clearTryoutBriefed(packageId);
      setActiveAttemptId(null);
      setLastAnalyticsAttemptId(res.attemptId);
      queryClient.invalidateQueries({ queryKey: ["attempt-history"] });
      toast.success("Ujian CAT berhasil dikumpulkan!", {
        description: `Total Skor SKD: ${res.totalScore} / 550 · ${
          res.passingGradeCheck.isPassedPg
            ? "Lulus Passing Grade"
            : "Tinjau ringkasan nilai & pembahasan"
        }`,
      });
      navigate(`/tryout/hasil/${packageId}/${res.attemptId}`);
    },
    onError: (err) => {
      autoSubmittedRef.current = false;
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "Terjadi kendala saat menyimpan hasil ujian.";
      setSubmitError(msg);
      setConfirmSubmitOpen(true);
      toast.error("Gagal mengumpulkan ujian", {
        description: `${msg} Silakan coba klik Ya, Kumpulkan Sekarang sekali lagi.`,
      });
    },
  });

  const triggerSubmit = useCallback(() => {
    if (!session || submitMutation.isPending) return;
    setSubmitError(null);
    const fallbackAnswers = session.questions.map((q) => {
      const d = draftsRef.current[q.id];
      return {
        questionId: q.id,
        option: d?.option ?? null,
        isDoubtful: d?.isDoubtful ?? false,
        timeSpentSec: d?.timeSpentSec ?? 0,
      };
    });
    submitMutation.mutate({
      attemptId: session.attemptId,
      packageId: session.packageId,
      appliedTrack: session.appliedTrack,
      startedAt: session.startedAt,
      serverEndTime: session.serverEndTime,
      durationMinutes: session.durationMinutes,
      fallbackAnswers,
    });
  }, [session, submitMutation]);

  const triggerSubmitRef = useRef(triggerSubmit);
  triggerSubmitRef.current = triggerSubmit;

  // Countdown + Per-question time-spent ticker (1s interval)
  useEffect(() => {
    if (!session) return;
    const interval = window.setInterval(() => {
      const nowServerMs = Date.now() + serverOffsetMsRef.current;
      const secsLeft = Math.max(
        0,
        Math.floor(
          (new Date(session.serverEndTime).getTime() - nowServerMs) / 1000
        )
      );
      setRemainingSec(secsLeft);

      const q = session.questions[currentIndex];
      if (q && secsLeft > 0) {
        setDraftsByQId((prev) => {
          const existing = prev[q.id];
          const updated: DraftAnswer = {
            questionId: q.id,
            questionNumber: q.questionNumber,
            option: existing?.option ?? null,
            isDoubtful: existing?.isDoubtful ?? false,
            timeSpentSec: (existing?.timeSpentSec ?? 0) + 1,
            updatedAt: existing?.updatedAt ?? new Date().toISOString(),
          };
          return { ...prev, [q.id]: updated };
        });
      }

      if (secsLeft === 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        toast.warning("Waktu ujian CAT telah habis", {
          description: "Jawaban Anda sedang dikirim secara otomatis.",
        });
        triggerSubmitRef.current();
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [session, currentIndex]);

  // Persist local backup on change
  useEffect(() => {
    if (!session) return;
    try {
      window.localStorage.setItem(
        `sahabat_cpns_attempt_${session.attemptId}`,
        JSON.stringify(draftsByQId)
      );
    } catch {
      // Ignore storage quota error
    }
  }, [session, draftsByQId]);

  // Peringatan sebelum menutup atau me-refresh tab ketika simulasi CAT masih aktif
  useEffect(() => {
    if (!session || submitMutation.isPending) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (autoSubmittedRef.current) return;
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [session, submitMutation.isPending]);

  const currentQuestion = session?.questions[currentIndex] ?? null;

  useCopyProtectionGuard(Boolean(session && currentQuestion));

  const updateQuestionDraft = useCallback(
    (
      questionId: string,
      questionNumber: number,
      patch: Partial<Pick<DraftAnswer, "option" | "isDoubtful">>
    ) => {
      if (!session) return;
      const existing = draftsRef.current[questionId];
      const next: DraftAnswer = {
        questionId,
        questionNumber,
        option: patch.option !== undefined ? patch.option : (existing?.option ?? null),
        isDoubtful:
          patch.isDoubtful !== undefined
            ? patch.isDoubtful
            : (existing?.isDoubtful ?? false),
        timeSpentSec: existing?.timeSpentSec ?? 0,
        updatedAt: new Date().toISOString(),
      };

      setDraftsByQId((prev) => ({
        ...prev,
        [questionId]: next,
      }));
      setSyncState("saving");

      syncExamAnswer({
        attemptId: session.attemptId,
        questionId,
        questionNumber,
        option: next.option,
        isDoubtful: next.isDoubtful,
        timeSpentSec: next.timeSpentSec,
      })
        .then(() => {
          setSyncState("saved");
        })
        .catch(() => {
          setSyncState("saved");
        });
    },
    [session]
  );

  // Keyboard shortcuts (A-E, R, ArrowLeft, ArrowRight)
  useEffect(() => {
    if (!session || !currentQuestion) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (confirmSubmitOpen || mobilePaletteOpen) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      const key = e.key.toUpperCase();
      if (key === "A" || key === "B" || key === "C" || key === "D" || key === "E") {
        e.preventDefault();
        updateQuestionDraft(currentQuestion.id, currentQuestion.questionNumber, {
          option: key as OptionKey,
        });
      } else if (key === "R") {
        e.preventDefault();
        const currDoubtful =
          draftsRef.current[currentQuestion.id]?.isDoubtful ?? false;
        updateQuestionDraft(currentQuestion.id, currentQuestion.questionNumber, {
          isDoubtful: !currDoubtful,
        });
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setCurrentIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setCurrentIndex((prev) =>
          Math.min(session.questions.length - 1, prev + 1)
        );
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    session,
    currentQuestion,
    confirmSubmitOpen,
    mobilePaletteOpen,
    updateQuestionDraft,
  ]);

  const stats = useMemo(() => {
    if (!session) {
      return { answered: 0, doubtful: 0, unanswered: 0 };
    }
    let answered = 0;
    let doubtful = 0;
    for (const q of session.questions) {
      const d = draftsByQId[q.id];
      if (d?.option) answered++;
      if (d?.isDoubtful) doubtful++;
    }
    return {
      answered,
      doubtful,
      unanswered: session.questions.length - answered,
    };
  }, [session, draftsByQId]);

  const filteredPaletteQuestions = useMemo(() => {
    if (!session) return [];
    return session.questions
      .map((q, index) => ({ q, index }))
      .filter(({ q }) =>
        paletteFilter === "ALL" ? true : q.category === paletteFilter
      );
  }, [session, paletteFilter]);

  if (!briefingConfirmed) {
    const previewPkg = previewPackages.find((p) => p.id === packageId);
    const previewReg = previewRegulations?.regulations.find(
      (r) => r.track === (previewProfile?.selectedTrack ?? "UMUM")
    );
    const hasInProgress = previewAttempts.some(
      (a) => a.packageId === packageId && a.status === "IN_PROGRESS"
    );
    const hasCompleted = previewAttempts.some(
      (a) => a.packageId === packageId && a.status !== "IN_PROGRESS"
    );

    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center">
        <Card className="w-full max-w-lg rounded-2xl border-dashed bg-card/80 text-center shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg">
              Menunggu Konfirmasi Persiapan CAT
            </CardTitle>
            <CardDescription>
              Baca ketentuan waktu, total 110 soal, serta persiapan kertas buram,
              sinyal stabil, dan tempat tenang sebelum timer simulasi dimulai.
            </CardDescription>
          </CardHeader>
          <CardFooter className="justify-center gap-2">
            <Button asChild variant="outline">
              <Link to="/tryout">Kembali ke Paket Soal</Link>
            </Button>
          </CardFooter>
        </Card>

        <TryoutBriefingDialog
          open={!briefingConfirmed}
          onOpenChange={(open) => {
            if (!open && !hasTryoutBriefed(packageId)) {
              navigate("/tryout");
            }
          }}
          packageInfo={{
            id: packageId,
            code: previewPkg?.code,
            title: previewPkg?.title ?? packageId,
            totalQuestions: previewPkg?.totalQuestions ?? 110,
            twkCount: previewPkg?.twkCount ?? 30,
            tiuCount: previewPkg?.tiuCount ?? 35,
            tkpCount: previewPkg?.tkpCount ?? 45,
          }}
          durationMinutes={previewReg?.durationMinutes ?? 100}
          trackLabel={previewReg?.label}
          modeLabel={
            hasInProgress ? "Lanjutkan" : hasCompleted ? "Ulangi" : "Mulai"
          }
          onConfirm={() => setBriefingConfirmed(true)}
        />
      </div>
    );
  }

  if (loadingSession || (!session && !sessionError && !lockInfo)) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-20 w-full rounded-xl" />
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <Skeleton className="h-[480px] rounded-xl" />
          <Skeleton className="h-[480px] rounded-xl" />
        </div>
      </div>
    );
  }

  if (lockInfo) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
        <Card className="overflow-hidden rounded-2xl border-primary/25 shadow-sm">
          <CardHeader className="hero-welcome-surface border-b pb-4">
            <div className="flex items-center gap-2">
              <Badge>
                <Lock data-icon="inline-start" />
                Paket Try Out Terkunci
              </Badge>
              {lockInfo.tryoutQuota > 0 && (
                <Badge variant="secondary" className="font-mono tabular-nums">
                  Kuota TO Tersedia: {lockInfo.tryoutQuota}
                </Badge>
              )}
            </div>
            <CardTitle className="mt-1 font-heading text-xl font-extrabold">
              Buka Akses Paket Try Out Ini
            </CardTitle>
            <CardDescription className="text-sm">
              {lockInfo.message}
            </CardDescription>
          </CardHeader>

          <CardFooter className="flex flex-wrap gap-2.5 bg-muted/25 p-5">
            {lockInfo.canUseQuota && (
              <Button
                type="button"
                className="font-bold"
                onClick={() => {
                  setConsumeQuotaOnRetry(true);
                  setRetryNonce((n) => n + 1);
                }}
              >
                <Unlock data-icon="inline-start" />
                Pakai 1 Kuota TO &amp; Mulai
              </Button>
            )}
            <Button
              type="button"
              variant={lockInfo.canUseQuota ? "outline" : "default"}
              className="font-bold"
              onClick={() => setCheckoutOpen(true)}
            >
              <Sparkles data-icon="inline-start" />
              Ambil All-Access · Rp 99rb
            </Button>
            <Button asChild variant="outline" className="bg-card">
              <Link to={`/tryout/detail/${packageId}`}>
                Pilih Satuan / Bundling
              </Link>
            </Button>
            <Button asChild variant="ghost">
              <Link to="/tryout">Kembali ke Lobi</Link>
            </Button>
          </CardFooter>
        </Card>

        <CheckoutDialog
          open={checkoutOpen}
          onOpenChange={setCheckoutOpen}
          packageCode="ALL_ACCESS"
          targetPackageId={packageId}
          onActivated={() => {
            setLockInfo(null);
            setRetryNonce((n) => n + 1);
          }}
        />
      </div>
    );
  }

  if (sessionError || !session || !currentQuestion) {
    return (
      <Alert variant="destructive">
        <AlertTriangle />
        <AlertTitle>Gagal Memuat Sesi CAT</AlertTitle>
        <AlertDescription className="flex flex-wrap items-center justify-between gap-4">
          <span>{sessionError ?? "Paket ujian tidak ditemukan."}</span>
          <Button asChild variant="outline" size="sm">
            <Link to="/tryout">Kembali ke Lobi Tryout</Link>
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const currentDraft = draftsByQId[currentQuestion.id];
  const progressPercent = Math.round(
    (stats.answered / Math.max(session.questions.length, 1)) * 100
  );
  const isTimeCritical = remainingSec !== null && remainingSec <= 300;

  const paletteContent = (
    <div className="flex flex-col gap-3">
      <Tabs
        value={paletteFilter}
        onValueChange={(v) => setPaletteFilter(v as TestCategory | "ALL")}
      >
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="ALL" className="min-h-8 px-2 text-xs">
            Semua
          </TabsTrigger>
          <TabsTrigger value="TWK" className="min-h-8 px-2 text-xs">
            TWK
          </TabsTrigger>
          <TabsTrigger value="TIU" className="min-h-8 px-2 text-xs">
            TIU
          </TabsTrigger>
          <TabsTrigger value="TKP" className="min-h-8 px-2 text-xs">
            TKP
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <QuestionPaletteGrid
        questions={filteredPaletteQuestions}
        currentIndex={currentIndex}
        draftsByQId={draftsByQId}
        stats={stats}
        scrollAreaClassName="h-[320px] lg:h-[360px]"
        onSelectIndex={(index) => {
          setCurrentIndex(index);
          setMobilePaletteOpen(false);
        }}
      />
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      {/* Top CAT HUD Bar (sticky right below AppLayout h-16 topbar) */}
      <Card className="sticky top-[72px] z-10 gap-0 overflow-hidden rounded-2xl border-primary/20 bg-card/95 py-0 shadow-sm backdrop-blur-sm">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 px-5 pt-4 pb-3.5">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">{session.regulation.label}</Badge>
              <Badge variant="secondary" className="tabular-nums">
                {stats.answered} / {session.questions.length} Dijawab ({progressPercent}%)
              </Badge>
            </div>
            <h2 className="font-heading text-base font-bold md:text-lg">
              {session.packageTitle}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex"
              aria-live="polite"
            >
              {syncState === "saving" ? (
                <>
                  <Spinner className="size-3.5" />
                  <span>Menyimpan…</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="size-3.5 text-success" />
                  <span>Tersimpan otomatis</span>
                </>
              )}
            </div>

            <div
              className={cn(
                "flex min-h-10 items-center gap-2 rounded-lg border px-3 py-1.5 font-mono text-base font-semibold tabular-nums",
                isTimeCritical
                  ? "border-destructive bg-destructive/10 text-destructive"
                  : "bg-muted/40 text-foreground"
              )}
              aria-label={`Sisa waktu ${formatClock(remainingSec ?? 0)}`}
            >
              <Clock className="size-4 shrink-0" />
              <span>{formatClock(remainingSec ?? session.durationMinutes * 60)}</span>
            </div>

            <Sheet open={mobilePaletteOpen} onOpenChange={setMobilePaletteOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-10 lg:hidden"
                >
                  <LayoutGrid data-icon="inline-start" />
                  Nomor ({currentQuestion.questionNumber}/{session.questions.length})
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-[90vw] sm:max-w-sm">
                <SheetHeader>
                  <SheetTitle>Peta Navigasi 110 Soal</SheetTitle>
                  <SheetDescription>
                    Ketuk nomor soal untuk berpindah secara instan.
                  </SheetDescription>
                </SheetHeader>
                <div className="px-4 pb-4">{paletteContent}</div>
              </SheetContent>
            </Sheet>

            <Button
              type="button"
              variant="default"
              className="min-h-10"
              data-testid="finish-tryout-button"
              onClick={() => {
                setSubmitError(null);
                setConfirmSubmitOpen(true);
              }}
            >
              <Send data-icon="inline-start" />
              Selesai &amp; Kumpulkan
            </Button>
          </div>
        </CardContent>
        <div className="flex flex-col gap-1.5 border-t border-border/50 bg-muted/25 px-5 py-3">
          <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground tabular-nums">
            <span>Progres pengerjaan</span>
            <span className="font-mono font-semibold text-foreground">
              {stats.answered} / {session.questions.length} soal (
              {progressPercent}%)
            </span>
          </div>
          <Progress value={progressPercent} className="h-2 rounded-full" />
        </div>
      </Card>

      {/* Main Split: Question Stage + Desktop 110 Palette */}
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_324px]">
        <Card>
          <CardHeader className="border-b pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="default" className="font-mono tabular-nums">
                  No. {currentQuestion.questionNumber} / {session.questions.length}
                </Badge>
                <Badge variant="secondary">{currentQuestion.category}</Badge>
                <Badge variant="outline">{currentQuestion.topicName}</Badge>
                {currentDraft?.isDoubtful && (
                  <Badge
                    variant="outline"
                    className="border-warning/70 bg-warning/15 text-warning-ink"
                  >
                    <Flag data-icon="inline-start" />
                    Ragu-Ragu
                  </Badge>
                )}
              </div>

              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                Durasi soal ini: {currentDraft?.timeSpentSec ?? 0} dtk
              </span>
            </div>
          </CardHeader>

          <CardContent className="pt-5">
            <CopyProtectedContent
              showNoticeBadge
              className="flex flex-col gap-5"
              label="Naskah soal dan pilihan jawaban ujian CAT dilindungi"
            >
              <QuestionStimulus
                questionText={currentQuestion.questionText}
                imageUrl={currentQuestion.imageUrl}
                altText={`Ilustrasi soal nomor ${currentQuestion.questionNumber}`}
              />

              <div
                role="radiogroup"
                aria-label={`Pilihan jawaban soal nomor ${currentQuestion.questionNumber}`}
                className="flex flex-col gap-2.5"
              >
                {currentQuestion.options.map((opt, idx) => {
                  const isSelected = currentDraft?.option === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() =>
                        updateQuestionDraft(
                          currentQuestion.id,
                          currentQuestion.questionNumber,
                          { option: opt.key }
                        )
                      }
                      className={cn(
                        "flex min-h-12 w-full items-center gap-3.5 rounded-xl border px-4 py-3 text-left text-sm transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60",
                        isSelected &&
                          "border-primary bg-primary/[0.06] ring-1 ring-inset ring-primary"
                      )}
                    >
                      <span
                        className={cn(
                          "inline-flex size-7 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-semibold leading-none",
                          isSelected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "bg-background text-foreground"
                        )}
                      >
                        {OPTION_KEYS[idx] ?? opt.key}
                      </span>
                      <span className="flex-1 leading-6">
                        <MathText text={opt.text} />
                      </span>
                      {isSelected && (
                        <Check className="size-4 shrink-0 text-primary" />
                      )}
                    </button>
                  );
                })}
              </div>
            </CopyProtectedContent>
          </CardContent>

          <CardFooter className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-10"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
              >
                <ArrowLeft data-icon="inline-start" />
                Sebelumnya
              </Button>

              <Button
                type="button"
                variant={currentDraft?.isDoubtful ? "secondary" : "outline"}
                className={cn(
                  "min-h-10",
                  currentDraft?.isDoubtful &&
                    "border-warning bg-warning text-warning-foreground hover:bg-warning/90"
                )}
                onClick={() =>
                  updateQuestionDraft(
                    currentQuestion.id,
                    currentQuestion.questionNumber,
                    { isDoubtful: !(currentDraft?.isDoubtful ?? false) }
                  )
                }
              >
                <Flag data-icon="inline-start" />
                {currentDraft?.isDoubtful ? "Batalkan Ragu" : "Ragu-Ragu (R)"}
              </Button>
            </div>

            {currentIndex < session.questions.length - 1 ? (
              <Button
                type="button"
                className="min-h-10"
                onClick={() =>
                  setCurrentIndex((prev) =>
                    Math.min(session.questions.length - 1, prev + 1)
                  )
                }
              >
                Simpan &amp; Lanjutkan
                <ArrowRight data-icon="inline-end" />
              </Button>
            ) : (
              <Button
                type="button"
                className="min-h-10"
                data-testid="finish-tryout-footer-button"
                onClick={() => {
                  setSubmitError(null);
                  setConfirmSubmitOpen(true);
                }}
              >
                <Send data-icon="inline-start" />
                Kumpulkan Ujian
              </Button>
            )}
          </CardFooter>
        </Card>

        {/* Desktop Question Navigation Grid */}
        <Card className="hidden rounded-2xl shadow-sm lg:sticky lg:top-[224px] lg:block">
          <CardHeader className="border-b pb-3">
            <CardTitle className="text-sm font-semibold">
              Navigasi Soal (1–{session.questions.length})
            </CardTitle>
            <CardDescription className="text-xs">
              Ketuk nomor atau gunakan panah kiri/kanan.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">{paletteContent}</CardContent>
        </Card>
      </div>

      {/* Submit Confirmation AlertDialog */}
      <AlertDialog
        open={confirmSubmitOpen}
        onOpenChange={setConfirmSubmitOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Kumpulkan Sesi Simulasi CAT?</AlertDialogTitle>
            <AlertDialogDescription>
              Setelah dikumpulkan, skor SKD, status Passing Grade{" "}
              <strong className="text-foreground">
                {session.regulation.label}
              </strong>{" "}
              serta analisis hasil belajar Anda akan langsung dihitung.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="grid grid-cols-2 gap-2.5 text-sm">
            <div className="rounded-lg border bg-muted/40 p-3 tabular-nums">
              <div className="text-xs text-muted-foreground">Dijawab</div>
              <div className="font-heading text-lg font-semibold text-primary">
                {stats.answered} soal
              </div>
            </div>
            <div className="rounded-lg border bg-muted/40 p-3 tabular-nums">
              <div className="text-xs text-muted-foreground">Ragu / Kosong</div>
              <div className="font-heading text-lg font-semibold">
                {stats.doubtful} / {stats.unanswered}
              </div>
            </div>
          </div>

          {submitError && (
            <Alert variant="destructive">
              <AlertTriangle />
              <AlertTitle>Gagal Mengumpulkan Ujian</AlertTitle>
              <AlertDescription>{submitError}</AlertDescription>
            </Alert>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitMutation.isPending}>
              Kembali ke Soal
            </AlertDialogCancel>
            <AlertDialogAction
              data-testid="confirm-submit-tryout"
              onClick={(e) => {
                e.preventDefault();
                triggerSubmit();
              }}
              disabled={submitMutation.isPending}
            >
              {submitMutation.isPending ? (
                <>
                  <Spinner data-icon="inline-start" />
                  Menghitung Skor…
                </>
              ) : (
                "Ya, Kumpulkan Sekarang"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
