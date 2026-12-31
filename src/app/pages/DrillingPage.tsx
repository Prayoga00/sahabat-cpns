import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Filter,
  Flag,
  History,
  Info,
  Layers,
  LayoutGrid,
  Lock,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Target,
  Timer,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { AnswerReviewCard } from "@/app/components/AnswerReviewCard";
import { CheckoutDialog } from "@/app/components/CheckoutDialog";
import {
  CopyProtectedContent,
  useCopyProtectionGuard,
} from "@/app/components/CopyProtectedContent";
import { EntitlementBar } from "@/app/components/EntitlementBar";
import { MarkdownContent } from "@/app/components/MarkdownContent";
import { MathText } from "@/app/components/MathText";
import { QuestionPaletteGrid } from "@/app/components/QuestionPaletteGrid";
import { QuestionStimulus } from "@/app/components/QuestionStimulus";
import { ApiClientError, fetchEntitlements } from "@/app/lib/api-client";
import { SEED_MATERIALS } from "@/data/seed-data";
import {
  abandonDrillingSessionAsync,
  type ActiveDrillingSession,
  DRILLING_DURATIONS,
  DRILLING_PER_QUESTION_SECS,
  DRILLING_QUESTION_PRESETS,
  type DrillingCategoryMeta,
  type DrillingDurationMinutes,
  type DrillingHistoryItem,
  type DrillingResult,
  type DrillingTimingMode,
  estimateCategoryDistribution,
  fetchActiveDrillingSession,
  fetchDrillingCurriculumMeta,
  fetchDrillingHistory,
  fetchDrillingResult,
  getActiveDrillingSession,
  getAvailableQuestionCount,
  getDrillingCurriculumMeta,
  getDrillingResult,
  getTopicQuestionCountMap,
  listDrillingHistory,
  startDrillingSessionAsync,
  submitDrillingSessionAsync,
  syncDrillingDraftAsync,
  updateDrillingIndexAsync,
} from "@/app/lib/drilling-client";
import { formatClock, OPTION_KEYS } from "@/app/lib/exam-helpers";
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
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from "@/components/ui/field";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import type { AnswerReviewFilter } from "@/types/api";
import type {
  DraftAnswer,
  OptionKey,
  PackageBillingCode,
  TestCategory,
} from "@/types/domain";

const CATEGORY_BADGE_CLASS: Record<TestCategory, string> = {
  TWK: "bg-info text-info-foreground",
  TIU: "bg-primary text-primary-foreground",
  TKP: "bg-success text-success-foreground",
};

const CATEGORY_BORDER_TOP_CLASS: Record<TestCategory, string> = {
  TWK: "border-t-4 border-t-info",
  TIU: "border-t-4 border-t-primary",
  TKP: "border-t-4 border-t-success",
};

const CATEGORY_SEGMENT_CLASS: Record<TestCategory, string> = {
  TWK: "bg-info",
  TIU: "bg-primary",
  TKP: "bg-success",
};

export function DrillingPage() {
  const { sessionId } = useParams<{ sessionId?: string }>();
  const navigate = useNavigate();

  const [subView, setSubView] = useState<"setup" | "history">("setup");
  const [curriculumMeta, setCurriculumMeta] = useState<DrillingCategoryMeta[]>(
    () => getDrillingCurriculumMeta()
  );
  const [activeSession, setActiveSession] =
    useState<ActiveDrillingSession | null>(null);
  const [historyItems, setHistoryItems] = useState<DrillingHistoryItem[]>(() =>
    listDrillingHistory()
  );
  const [pendingResume, setPendingResume] =
    useState<ActiveDrillingSession | null>(() => getActiveDrillingSession());
  const [loadedResult, setLoadedResult] = useState<DrillingResult | null>(() =>
    sessionId ? getDrillingResult(sessionId) : null
  );
  const [resultLoading, setResultLoading] = useState<boolean>(
    () => Boolean(sessionId && !getDrillingResult(sessionId))
  );

  const refreshHistory = useCallback(async () => {
    const [items, active] = await Promise.all([
      fetchDrillingHistory(),
      fetchActiveDrillingSession(),
    ]);
    setHistoryItems(items);
    setPendingResume(active);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetchDrillingCurriculumMeta().then((meta) => {
      if (!cancelled && meta.categories.length > 0) {
        setCurriculumMeta(meta.categories);
      }
    });
    void refreshHistory();
    return () => {
      cancelled = true;
    };
  }, [refreshHistory]);

  // Muat hasil jika rute /drilling/:sessionId dibuka langsung (termasuk lintas perangkat dari Supabase)
  useEffect(() => {
    if (!sessionId) {
      setLoadedResult(null);
      setResultLoading(false);
      return;
    }
    const localImmediate = getDrillingResult(sessionId);
    if (localImmediate) {
      setLoadedResult(localImmediate);
      setResultLoading(false);
      return;
    }
    let cancelled = false;
    setResultLoading(true);
    void fetchDrillingResult(sessionId).then((res) => {
      if (!cancelled) {
        setLoadedResult(res);
        setResultLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const handleStartSession = (session: ActiveDrillingSession) => {
    setActiveSession(session);
    setPendingResume(session);
    void refreshHistory();
  };

  const handleCompleteSession = (result: DrillingResult) => {
    setActiveSession(null);
    setLoadedResult(result);
    void refreshHistory();
    navigate(`/drilling/${result.sessionId}`);
  };

  const handleAbandonActive = async (targetId: string) => {
    await abandonDrillingSessionAsync(targetId);
    setActiveSession(null);
    await refreshHistory();
    toast("Sesi drilling dihentikan");
  };

  if (activeSession) {
    return (
      <ActiveDrillingRunner
        initialSession={activeSession}
        onComplete={handleCompleteSession}
        onExitToLobby={() => {
          setActiveSession(null);
          void refreshHistory();
        }}
      />
    );
  }

  if (sessionId) {
    if (resultLoading) {
      return (
        <Card className="rounded-2xl p-8 text-center shadow-sm">
          <CardContent className="flex flex-col items-center gap-3 py-8">
            <Clock className="size-8 animate-pulse text-primary" />
            <p className="text-sm font-semibold text-foreground">
              Memuat hasil &amp; pembahasan sesi drilling dari server...
            </p>
          </CardContent>
        </Card>
      );
    }
    return (
      <DrillingResultView
        result={loadedResult}
        onRestartSameConfig={async (res) => {
          try {
            const next = await startDrillingSessionAsync({
              selectedTopicSlugs: res.selectedTopicSlugs,
              questionCount: res.totalQuestions,
              timingMode: res.timingMode,
              durationMinutes: (DRILLING_DURATIONS.includes(
                res.durationMinutes as DrillingDurationMinutes
              )
                ? res.durationMinutes
                : 20) as DrillingDurationMinutes,
              perQuestionSeconds: res.perQuestionSeconds,
              shuffle: true,
            });
            navigate("/drilling");
            handleStartSession(next);
          } catch (err) {
            toast.error(
              err instanceof Error ? err.message : "Gagal memulai ulang sesi drilling"
            );
          }
        }}
        onBackToSetup={() => {
          setSubView("setup");
          navigate("/drilling");
        }}
      />
    );
  }

  if (subView === "history") {
    return (
      <DrillingHistoryView
        items={historyItems}
        onOpenResult={(id) => navigate(`/drilling/${id}`)}
        onBack={() => setSubView("setup")}
      />
    );
  }

  return (
    <DrillingConfigurator
      curriculumMeta={curriculumMeta}
      historyCount={historyItems.length}
      pendingResume={pendingResume}
      onResumePending={() => {
        if (pendingResume) setActiveSession(pendingResume);
      }}
      onAbandonPending={handleAbandonActive}
      onOpenHistory={() => {
        void refreshHistory();
        setSubView("history");
      }}
      onStart={handleStartSession}
    />
  );
}

interface DrillingConfiguratorProps {
  curriculumMeta: DrillingCategoryMeta[];
  historyCount: number;
  pendingResume: ActiveDrillingSession | null;
  onResumePending: () => void;
  onAbandonPending: (sessionId: string) => void;
  onOpenHistory: () => void;
  onStart: (session: ActiveDrillingSession) => void;
}

function DrillingConfigurator({
  curriculumMeta,
  historyCount,
  pendingResume,
  onResumePending,
  onAbandonPending,
  onOpenHistory,
  onStart,
}: DrillingConfiguratorProps) {
  const queryClient = useQueryClient();
  const { data: entitlementsData } = useQuery({
    queryKey: ["entitlements"],
    queryFn: fetchEntitlements,
  });
  const entitlement = entitlementsData?.entitlement;
  const hasUnlimitedDrilling = Boolean(
    entitlement?.hasAllAccess || entitlement?.hasUnlimitedDrilling
  );
  const drillingQuota = entitlement?.drillingQuota ?? 0;

  const [guideOpen, setGuideOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [checkoutCode, setCheckoutCode] =
    useState<PackageBillingCode | null>(null);
  const [previewTopicSlug, setPreviewTopicSlug] = useState<string | null>(null);
  const previewMaterial = useMemo(
    () =>
      previewTopicSlug
        ? SEED_MATERIALS.find((m) => m.topicSlug === previewTopicSlug) ?? null
        : null,
    [previewTopicSlug]
  );

  const allTopicSlugs = useMemo(
    () => curriculumMeta.flatMap((c) => c.topics.map((t) => t.slug)),
    [curriculumMeta]
  );
  const topicCounts = useMemo(
    () => getTopicQuestionCountMap(),
    [curriculumMeta]
  );

  // Default awal memilih fokus kategori TWK atau semua TWK agar langsung siap mulai
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>(
    () => curriculumMeta.find((c) => c.category === "TWK")?.topics.map((t) => t.slug) ?? []
  );
  const [questionCount, setQuestionCount] = useState<number>(20);
  const [timingMode, setTimingMode] = useState<DrillingTimingMode>("TOTAL");
  const [durationMinutes, setDurationMinutes] =
    useState<DrillingDurationMinutes>(20);
  const [perQuestionSeconds, setPerQuestionSeconds] = useState<number>(50);
  const [shuffle, setShuffle] = useState<boolean>(true);
  const [launching, setLaunching] = useState<boolean>(false);

  const selectedSet = useMemo(() => new Set(selectedSlugs), [selectedSlugs]);
  const availableCount = useMemo(
    () => getAvailableQuestionCount(selectedSlugs),
    [selectedSlugs, curriculumMeta]
  );

  const effectiveQuestionCount = useMemo(() => {
    if (availableCount === 0) return 0;
    return Math.min(questionCount, availableCount);
  }, [questionCount, availableCount]);

  const allocation = useMemo(
    () =>
      estimateCategoryDistribution(
        selectedSlugs,
        Math.max(effectiveQuestionCount, 0)
      ),
    [selectedSlugs, effectiveQuestionCount, curriculumMeta]
  );

  const quickPresetValue = useMemo(() => {
    if (selectedSlugs.length === 0) return "";
    if (selectedSlugs.length === allTopicSlugs.length) return "ALL";
    for (const meta of curriculumMeta) {
      const catSlugs = meta.topics.map((t) => t.slug);
      if (
        catSlugs.length === selectedSlugs.length &&
        catSlugs.every((s) => selectedSet.has(s))
      ) {
        return meta.category;
      }
    }
    return "CUSTOM";
  }, [selectedSlugs, allTopicSlugs, curriculumMeta, selectedSet]);

  const handleQuickPreset = (val: string) => {
    if (!val) return;
    if (val === "ALL") {
      setSelectedSlugs(allTopicSlugs);
      return;
    }
    const found = curriculumMeta.find((c) => c.category === val);
    if (found) {
      setSelectedSlugs(found.topics.map((t) => t.slug));
    }
  };

  const toggleAllTopics = () => {
    if (selectedSlugs.length === allTopicSlugs.length) {
      setSelectedSlugs([]);
    } else {
      setSelectedSlugs(allTopicSlugs);
    }
  };

  const toggleCategory = (catMeta: DrillingCategoryMeta) => {
    const catSlugs = catMeta.topics.map((t) => t.slug);
    const allInCatSelected = catSlugs.every((s) => selectedSet.has(s));
    if (allInCatSelected) {
      setSelectedSlugs((prev) => prev.filter((s) => !catSlugs.includes(s)));
    } else {
      setSelectedSlugs((prev) =>
        Array.from(new Set([...prev, ...catSlugs]))
      );
    }
  };

  const toggleSingleTopic = (slug: string) => {
    setSelectedSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
    );
  };

  const maxSelectableCount = Math.max(availableCount, 5);
  const adjustQuestionCount = (delta: number) => {
    setQuestionCount((prev) => {
      const next = prev + delta;
      return Math.max(5, Math.min(maxSelectableCount, next));
    });
  };

  const paceSecondsPerQuestion = useMemo(() => {
    if (effectiveQuestionCount === 0) return 0;
    if (timingMode === "PER_QUESTION") return perQuestionSeconds;
    return Number(((durationMinutes * 60) / effectiveQuestionCount).toFixed(1));
  }, [
    effectiveQuestionCount,
    timingMode,
    perQuestionSeconds,
    durationMinutes,
  ]);

  const handleLaunch = async (preview = false) => {
    if (availableCount === 0 || launching) {
      if (availableCount === 0) {
        toast.error("Pilih minimal 1 kategori atau submateri di Langkah 1.");
      }
      return;
    }
    setLaunching(true);
    try {
      const session = await startDrillingSessionAsync({
        selectedTopicSlugs: selectedSlugs,
        questionCount: preview
          ? Math.min(Math.max(effectiveQuestionCount, 3), 5)
          : Math.max(1, effectiveQuestionCount),
        timingMode,
        durationMinutes,
        perQuestionSeconds,
        shuffle,
        preview,
      });
      void queryClient.invalidateQueries({ queryKey: ["entitlements"] });
      setUpgradeOpen(false);
      onStart(session);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "PAYMENT_REQUIRED") {
        setUpgradeOpen(true);
        return;
      }
      toast.error(
        err instanceof Error ? err.message : "Gagal menyiapkan sesi drilling"
      );
    } finally {
      setLaunching(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <EntitlementBar onQuickUpgrade={() => setCheckoutCode("ALL_ACCESS")} />
      {/* 1. Hero Banner (EduCAT Sahabat CPNS Surface + Referensi Drilling Summary Pills) */}
      <Card className="gap-0 overflow-hidden rounded-2xl border-primary/25 p-0 shadow-sm">
        <div className="hero-welcome-surface flex flex-col justify-between gap-5 p-5 sm:p-6 lg:flex-row lg:items-center">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="bg-card/90">
                <Target data-icon="inline-start" />
                Latihan Fokus SKD 2026
              </Badge>
              <Badge className="bg-primary text-primary-foreground tabular-nums">
                Pilihan Durasi 10 · 20 · 30 · 40 Menit
              </Badge>
            </div>

            <div>
              <h2 className="font-heading text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                Drilling Soal TWK, TIU &amp; TKP
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                Latihan SKD lebih terarah! Pilih satu kategori fokus (TWK, TIU,
                atau TKP) maupun kombinasi submateri prioritas, atur jumlah soal,
                serta tentukan durasi 10 hingga 40 menit sesuai target tempo Anda.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {curriculumMeta.map((cat) => (
                <Badge
                  key={cat.category}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-mono text-xs font-semibold tabular-nums",
                    CATEGORY_BADGE_CLASS[cat.category]
                  )}
                >
                  {cat.category} · {cat.topics.length} submateri (
                  {cat.questionCount} soal)
                </Badge>
              ))}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-10 rounded-xl bg-card font-semibold"
              onClick={() => setGuideOpen(true)}
            >
              <Info data-icon="inline-start" />
              Panduan
            </Button>

            <Button
              type="button"
              variant="default"
              className="min-h-10 rounded-xl font-bold shadow-xs"
              onClick={onOpenHistory}
            >
              <History data-icon="inline-start" />
              Riwayat Latihan ({historyCount})
            </Button>
          </div>
        </div>
      </Card>

      {/* 2. Banner Lanjutkan Sesi Aktif (bila ada sesi belum dikumpulkan) */}
      {pendingResume && (
        <Alert className="border-primary/35 bg-accent/40">
          <Sparkles />
          <AlertTitle>Sesi Drilling Belum Selesai Tersedia</AlertTitle>
          <AlertDescription className="mt-0.5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <span>
              <strong>{pendingResume.title}</strong> masih berjalan (
              {pendingResume.savedAnswers.filter((a) => a.option !== null).length}{" "}
              dari {pendingResume.questions.length} soal terisi).
            </span>
            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <Button
                type="button"
                size="sm"
                onClick={onResumePending}
              >
                <Play data-icon="inline-start" />
                Lanjutkan Sesi
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="bg-card"
                onClick={() => onAbandonPending(pendingResume.sessionId)}
              >
                <Trash2 data-icon="inline-start" />
                Batalkan
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {/* 3. Strip "Sebelum Memulai" */}
      <Alert className="bg-card shadow-sm">
        <ShieldCheck />
        <AlertTitle>Sebelum Memulai Drilling Soal</AlertTitle>
        <AlertDescription>
          Pilih kategori fokus <strong>TWK</strong>, <strong>TIU</strong>,{" "}
          <strong>TKP</strong> atau centang submateri tertentu di Langkah 1.
          Kunci jawaban, bobot TKP 1–5, dan pembahasan lengkap otomatis terbuka
          sesudah Anda mengumpulkan jawaban.
        </AlertDescription>
      </Alert>

      {/* 4. Langkah 1 — Pilih Materi & Kategori */}
      <Card className="rounded-2xl shadow-sm">
        <CardHeader className="border-b pb-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <Badge className="rounded-md bg-primary px-2.5 py-0.5 font-mono text-xs font-bold text-primary-foreground">
                  Langkah 1
                </Badge>
                <CardTitle className="text-lg font-bold">
                  Pilih Kategori &amp; Submateri
                </CardTitle>
              </div>
              <CardDescription>
                Pilih satu kategori fokus atau centang beberapa sub-topik
                sekaligus sesuai target evaluasi Anda.
              </CardDescription>
            </div>

            <ToggleGroup
              type="single"
              value={quickPresetValue === "CUSTOM" ? "" : quickPresetValue}
              onValueChange={handleQuickPreset}
              variant="outline"
              size="sm"
              className="flex-wrap"
            >
              <ToggleGroupItem
                value="TWK"
                className="min-h-9 px-3 font-semibold data-[state=on]:border-info data-[state=on]:bg-info data-[state=on]:text-info-foreground"
              >
                Fokus TWK
              </ToggleGroupItem>
              <ToggleGroupItem
                value="TIU"
                className="min-h-9 px-3 font-semibold data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
              >
                Fokus TIU
              </ToggleGroupItem>
              <ToggleGroupItem
                value="TKP"
                className="min-h-9 px-3 font-semibold data-[state=on]:border-success data-[state=on]:bg-success data-[state=on]:text-success-foreground"
              >
                Fokus TKP
              </ToggleGroupItem>
              <ToggleGroupItem
                value="ALL"
                className="min-h-9 px-3 font-semibold data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
              >
                Semua Materi
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-5 pt-5">
          {/* Quick-Toggle Box "Semua materi" */}
          <FieldLabel
            htmlFor="drill-select-all"
            className={cn(
              "flex w-full cursor-pointer items-center justify-between gap-4 rounded-xl border-2 border-dashed p-4 transition-colors hover:bg-muted/40",
              selectedSlugs.length === allTopicSlugs.length &&
                "border-primary bg-accent/45"
            )}
          >
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-bold text-foreground">
                Semua materi SKD 2026 ({allTopicSlugs.length} submateri)
              </span>
              <span className="text-xs text-muted-foreground">
                {selectedSlugs.length === allTopicSlugs.length
                  ? "Semua materi aktif — tekan kembali bila ingin memilih topik tertentu di bawah."
                  : "Soal akan diambil secara proporsional dari seluruh kategori TWK, TIU, dan TKP."}
              </span>
            </div>
            <Checkbox
              id="drill-select-all"
              checked={
                selectedSlugs.length === allTopicSlugs.length
                  ? true
                  : selectedSlugs.length > 0
                    ? "indeterminate"
                    : false
              }
              onCheckedChange={toggleAllTopics}
            />
          </FieldLabel>

          {/* 3 Kartu Kategori Bertumpuk (TWK, TIU, TKP) */}
          <div className="flex flex-col gap-4">
            {curriculumMeta.map((catMeta) => {
              const catSlugs = catMeta.topics.map((t) => t.slug);
              const selectedInCat = catSlugs.filter((s) =>
                selectedSet.has(s)
              ).length;
              const isAllCat = selectedInCat === catSlugs.length;
              const isPartialCat = selectedInCat > 0 && !isAllCat;

              return (
                <Card
                  key={catMeta.category}
                  className={cn(
                    "overflow-hidden rounded-2xl shadow-xs",
                    CATEGORY_BORDER_TOP_CLASS[catMeta.category]
                  )}
                >
                  <CardHeader className="border-b bg-muted/25 pb-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <Badge
                          className={cn(
                            "mt-0.5 rounded-lg px-2.5 py-1 font-mono text-xs font-extrabold",
                            CATEGORY_BADGE_CLASS[catMeta.category]
                          )}
                        >
                          {catMeta.category}
                        </Badge>
                        <div className="flex flex-col gap-0.5">
                          <CardTitle className="text-base font-bold">
                            {catMeta.title}
                          </CardTitle>
                          <CardDescription className="text-xs tabular-nums">
                            {selectedInCat === 0
                              ? `${catMeta.topics.length} submateri · ${catMeta.questionCount.toLocaleString("id-ID")} soal`
                              : isAllCat
                                ? `Semua ${catMeta.topics.length} submateri dipilih (${catMeta.questionCount.toLocaleString("id-ID")} soal)`
                                : `${selectedInCat} dari ${catMeta.topics.length} submateri dipilih`}{" "}
                            · {catMeta.scoringRule}
                            {catMeta.passingGradeMin !== null &&
                              ` · PG Min ${catMeta.passingGradeMin}`}
                          </CardDescription>
                        </div>
                      </div>

                      <FieldLabel
                        htmlFor={`cat-all-${catMeta.category}`}
                        className="flex cursor-pointer items-center gap-2 rounded-lg border bg-card px-3 py-1.5 text-xs font-semibold hover:bg-muted/50"
                      >
                        <Checkbox
                          id={`cat-all-${catMeta.category}`}
                          checked={
                            isAllCat
                              ? true
                              : isPartialCat
                                ? "indeterminate"
                                : false
                          }
                          onCheckedChange={() => toggleCategory(catMeta)}
                        />
                        <span>Pilih Semua {catMeta.category}</span>
                      </FieldLabel>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-4">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                      {catMeta.topics.map((topic) => {
                        const checked = selectedSet.has(topic.slug);
                        return (
                          <div
                            key={topic.id}
                            className={cn(
                              "flex w-full flex-col justify-between gap-2 rounded-xl border bg-card p-3 transition-colors hover:bg-muted/40",
                              checked && "border-primary bg-accent/45"
                            )}
                          >
                            <FieldLabel
                              htmlFor={`topic-${topic.slug}`}
                              className="flex w-full cursor-pointer items-start gap-2.5 text-left"
                            >
                              <Checkbox
                                id={`topic-${topic.slug}`}
                                checked={checked}
                                onCheckedChange={() =>
                                  toggleSingleTopic(topic.slug)
                                }
                                className="mt-0.5"
                              />
                              <div className="flex min-w-0 flex-1 items-start justify-between gap-1.5">
                                <span className="text-xs font-semibold leading-snug text-foreground">
                                  {topic.name}
                                </span>
                                <Badge
                                  variant="outline"
                                  className="shrink-0 px-1.5 py-0 font-mono text-[10px] tabular-nums"
                                >
                                  {topicCounts[topic.slug] ?? 0} soal
                                </Badge>
                              </div>
                            </FieldLabel>

                            <div className="flex items-center justify-between gap-2 pl-6">
                              <div className="flex min-w-0 flex-wrap items-center gap-1">
                                <span className="truncate text-[11px] text-muted-foreground">
                                  {topic.parentGroup}
                                </span>
                                {topic.is2026Priority && (
                                  <Badge
                                    variant="secondary"
                                    className="px-1.5 py-0 text-[10px]"
                                  >
                                    Prioritas 2026
                                  </Badge>
                                )}
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 shrink-0 gap-1 rounded-lg px-2 text-[11px] font-semibold text-primary hover:bg-primary/10 hover:text-primary"
                                onClick={() => setPreviewTopicSlug(topic.slug)}
                                aria-label={`Lihat materi singkat ${topic.name}`}
                              >
                                <BookOpen className="size-3" />
                                Materi
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* 5. Langkah 2 — Jumlah Soal & Pilihan Waktu (10, 20, 30, 40 Menit) */}
      <Card className="rounded-2xl shadow-sm">
        <CardHeader className="border-b pb-4">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <Badge className="rounded-md bg-primary px-2.5 py-0.5 font-mono text-xs font-bold text-primary-foreground">
                Langkah 2
              </Badge>
              <CardTitle className="text-lg font-bold">
                Jumlah Soal &amp; Pilihan Waktu
              </CardTitle>
            </div>
            <CardDescription>
              Tentukan target jumlah soal serta pilih batas waktu{" "}
              <strong className="text-foreground">
                10, 20, 30, atau 40 menit
              </strong>{" "}
              (atau aktifkan timer otomatis per nomor soal).
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-6 pt-5">
          {/* Sub-panel A: Jumlah Soal */}
          <div className="flex flex-col gap-3 rounded-xl border bg-muted/25 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-bold text-foreground">
                  Mau berapa soal?
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  Tersedia{" "}
                  <strong className="text-foreground">
                    {availableCount} soal
                  </strong>{" "}
                  pada materi yang Anda pilih.
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Atur sendiri:
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label="Kurangi jumlah soal"
                  disabled={availableCount === 0 || effectiveQuestionCount <= 5}
                  onClick={() => adjustQuestionCount(-1)}
                >
                  <Minus />
                </Button>
                <span className="min-w-10 text-center font-mono text-sm font-bold text-foreground tabular-nums">
                  {effectiveQuestionCount}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label="Tambah jumlah soal"
                  disabled={
                    availableCount === 0 ||
                    effectiveQuestionCount >= availableCount
                  }
                  onClick={() => adjustQuestionCount(1)}
                >
                  <Plus />
                </Button>
              </div>
            </div>

            <ToggleGroup
              type="single"
              value={String(questionCount)}
              onValueChange={(val) => {
                if (val) setQuestionCount(Number(val));
              }}
              variant="outline"
              className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4"
            >
              {DRILLING_QUESTION_PRESETS.map((preset) => {
                const disabled = availableCount > 0 && preset > availableCount;
                return (
                  <ToggleGroupItem
                    key={preset}
                    value={String(preset)}
                    disabled={disabled}
                    className="min-h-11 rounded-xl bg-card font-mono text-xs font-semibold data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground sm:text-sm"
                  >
                    {preset} Soal
                  </ToggleGroupItem>
                );
              })}
            </ToggleGroup>

            {/* Live Segmented Bar "Perkiraan pembagian soal" */}
            {allocation.length > 0 && (
              <div className="flex flex-col gap-2 rounded-xl border bg-card p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-foreground">
                    Perkiraan pembagian soal
                  </span>
                  <span className="font-mono text-muted-foreground tabular-nums">
                    Total {effectiveQuestionCount} soal
                  </span>
                </div>
                <div
                  className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
                  aria-hidden="true"
                >
                  {allocation.map((item) => (
                    <div
                      key={item.category}
                      className={cn(
                        "h-full transition-[width] duration-300",
                        CATEGORY_SEGMENT_CLASS[item.category]
                      )}
                      style={{ width: `${item.percent}%` }}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground tabular-nums">
                  {allocation.map((item) => (
                    <div
                      key={item.category}
                      className="flex items-center gap-1.5"
                    >
                      <span
                        className={cn(
                          "size-2.5 rounded-full shrink-0",
                          CATEGORY_SEGMENT_CLASS[item.category]
                        )}
                      />
                      <span>
                        <strong className="text-foreground">
                          {item.category}
                        </strong>{" "}
                        ±{item.count} soal ({item.percent}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Sub-panel B: Mode Waktu */}
          <FieldSet>
            <FieldLegend variant="label" className="text-sm font-bold">
              Bagaimana waktunya?
            </FieldLegend>
            <RadioGroup
              value={timingMode}
              onValueChange={(v) => setTimingMode(v as DrillingTimingMode)}
              className="grid gap-3 sm:grid-cols-2"
            >
              <FieldLabel
                htmlFor="mode-total"
                className="cursor-pointer rounded-xl border bg-card p-4 transition-colors hover:bg-muted/40 has-data-[state=checked]:border-primary has-data-[state=checked]:bg-accent/45"
              >
                <Field orientation="horizontal">
                  <FieldContent className="gap-1">
                    <FieldTitle className="text-sm font-bold">
                      Batas waktu keseluruhan
                    </FieldTitle>
                    <FieldDescription className="text-xs leading-relaxed">
                      Pilih 10, 20, 30, atau 40 menit untuk semua soal. Bebas
                      berpindah dan menandai ragu kapan saja.
                    </FieldDescription>
                  </FieldContent>
                  <RadioGroupItem value="TOTAL" id="mode-total" />
                </Field>
              </FieldLabel>

              <FieldLabel
                htmlFor="mode-per-question"
                className="cursor-pointer rounded-xl border bg-card p-4 transition-colors hover:bg-muted/40 has-data-[state=checked]:border-primary has-data-[state=checked]:bg-accent/45"
              >
                <Field orientation="horizontal">
                  <FieldContent className="gap-1">
                    <FieldTitle className="text-sm font-bold">
                      Batas waktu tiap soal
                    </FieldTitle>
                    <FieldDescription className="text-xs leading-relaxed">
                      Timer hitung mundur per nomor soal (40–60 detik). Bila
                      waktu habis, otomatis pindah &amp; mengunci soal.
                    </FieldDescription>
                  </FieldContent>
                  <RadioGroupItem
                    value="PER_QUESTION"
                    id="mode-per-question"
                  />
                </Field>
              </FieldLabel>
            </RadioGroup>
          </FieldSet>

          {/* Sub-panel C: Pilihan Durasi Adaptif (10, 20, 30, 40 Menit) */}
          <div className="flex flex-col gap-3 rounded-xl border bg-muted/25 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-bold text-foreground">
                  {timingMode === "TOTAL"
                    ? "Pilih durasi waktu (10, 20, 30, atau 40 menit)"
                    : "Berapa detik untuk setiap soal?"}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  Estimasi kecepatan:{" "}
                  <strong className="text-foreground">
                    {paceSecondsPerQuestion} dtk/soal
                  </strong>{" "}
                  (ambang optimal BKN: 54,5 dtk/soal)
                </span>
              </div>
              <Badge variant="outline" className="font-mono tabular-nums">
                <Clock data-icon="inline-start" />
                {timingMode === "TOTAL"
                  ? `${durationMinutes} Menit`
                  : `${perQuestionSeconds} Detik/Soal`}
              </Badge>
            </div>

            {timingMode === "TOTAL" ? (
              <ToggleGroup
                type="single"
                value={String(durationMinutes)}
                onValueChange={(val) => {
                  if (val)
                    setDurationMinutes(Number(val) as DrillingDurationMinutes);
                }}
                variant="outline"
                className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4"
              >
                {DRILLING_DURATIONS.map((mins) => (
                  <ToggleGroupItem
                    key={mins}
                    value={String(mins)}
                    className="min-h-12 flex-col gap-0.5 rounded-xl bg-card py-2 font-mono font-bold data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                  >
                    <span className="text-sm">{mins} Menit</span>
                    <span className="font-sans text-[11px] font-normal opacity-80 tabular-nums">
                      {effectiveQuestionCount > 0
                        ? `~${Math.round((mins * 60) / effectiveQuestionCount)} dtk/soal`
                        : "Fleksibel"}
                    </span>
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            ) : (
              <ToggleGroup
                type="single"
                value={String(perQuestionSeconds)}
                onValueChange={(val) => {
                  if (val) setPerQuestionSeconds(Number(val));
                }}
                variant="outline"
                className="grid w-full grid-cols-3 gap-2"
              >
                {DRILLING_PER_QUESTION_SECS.map((sec) => (
                  <ToggleGroupItem
                    key={sec}
                    value={String(sec)}
                    className="min-h-12 flex-col gap-0.5 rounded-xl bg-card py-2 font-mono font-bold data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                  >
                    <span className="text-sm">{sec} Detik</span>
                    <span className="font-sans text-[11px] font-normal opacity-80 tabular-nums">
                      Total ~
                      {Math.max(
                        1,
                        Math.ceil((effectiveQuestionCount * sec) / 60)
                      )}{" "}
                      mnt
                    </span>
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            )}

            <Separator />

            <FieldGroup>
              <Field orientation="horizontal" className="justify-between">
                <FieldContent className="gap-0.5">
                  <FieldLabel
                    htmlFor="drill-shuffle"
                    className="flex items-center gap-2 text-xs font-semibold"
                  >
                    <Shuffle className="size-3.5 text-primary" />
                    Acak &amp; rotasi soal per tipe setiap mulai test
                  </FieldLabel>
                  <FieldDescription className="text-xs">
                    Setiap klik mulai test akan memilih komposisi soal baru di
                    tiap tipe soal, memprioritaskan soal yang belum pernah
                    dikerjakan.
                  </FieldDescription>
                </FieldContent>
                <Switch
                  id="drill-shuffle"
                  checked={shuffle}
                  onCheckedChange={setShuffle}
                />
              </Field>
            </FieldGroup>
          </div>
        </CardContent>
      </Card>

      {/* 6. Footer Action & Live Summary Card */}
      <Card className="rounded-2xl border-primary/25 shadow-sm">
        <CardContent className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex-1 text-sm leading-relaxed" aria-live="polite">
            {availableCount === 0 ? (
              <span className="text-muted-foreground">
                Pilih minimal satu kategori atau submateri di{" "}
                <strong className="text-foreground">Langkah 1</strong> untuk
                memulai sesi drilling.
              </span>
            ) : (
              <span className="text-muted-foreground tabular-nums">
                Kamu akan mengerjakan{" "}
                <strong className="text-foreground">
                  {effectiveQuestionCount} soal
                </strong>{" "}
                dari{" "}
                <strong className="text-foreground">
                  {allocation.map((a) => `${a.category} (${a.count})`).join(", ")}
                </strong>{" "}
                dengan{" "}
                <strong className="text-foreground">
                  {timingMode === "TOTAL"
                    ? `waktu keseluruhan ${durationMinutes} menit`
                    : `batas ${perQuestionSeconds} detik per soal`}
                </strong>
                .
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!hasUnlimitedDrilling && drillingQuota === 0 && (
              <Button
                type="button"
                size="lg"
                variant="outline"
                disabled={availableCount === 0 || launching}
                className="min-h-12 shrink-0 rounded-xl bg-card px-4 font-semibold"
                onClick={() => handleLaunch(true)}
              >
                <Sparkles data-icon="inline-start" />
                Preview Gratis (5 Soal)
              </Button>
            )}

            <Button
              type="button"
              size="lg"
              disabled={availableCount === 0 || launching}
              className="min-h-12 shrink-0 rounded-xl px-6 font-bold shadow-xs"
              onClick={() => handleLaunch(false)}
            >
              <Timer data-icon="inline-start" />
              {launching ? "Menyiapkan Soal…" : "Mulai Test Drilling"}
              <ArrowRight data-icon="inline-end" />
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Modal Panduan Drilling */}
      <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Info className="size-4 text-primary" />
              Panduan Drilling Soal SKD 2026
            </DialogTitle>
            <DialogDescription>
              Aturan praktis agar sesi latihan fokus TWK, TIU, atau TKP
              berjalan efektif.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-3 text-sm text-muted-foreground">
            <div className="rounded-xl border bg-muted/35 p-3">
              <strong className="text-foreground">
                1. Pilih Fokus Kategori atau Campuran
              </strong>
              <p className="mt-1 text-xs leading-relaxed">
                Gunakan preset Fokus TWK / TIU / TKP untuk mempertajam subtes
                tertentu, atau centang submateri spesifik seperti Penalaran
                Induktif dan Adaptasi TIK.
              </p>
            </div>
            <div className="rounded-xl border bg-muted/35 p-3">
              <strong className="text-foreground">
                2. Pilihan Waktu 10–40 Menit vs Tiap Soal
              </strong>
              <p className="mt-1 text-xs leading-relaxed">
                Pada mode keseluruhan (10, 20, 30, 40 menit), Anda bebas
                berpindah soal dan menandai Ragu. Pada mode tiap soal, nomor
                yang waktunya habis terkunci otomatis dan lanjut ke nomor
                berikutnya.
              </p>
            </div>
            <div className="rounded-xl border bg-muted/35 p-3">
              <strong className="text-foreground">
                3. Pembahasan Terbuka Sesudah Kumpul
              </strong>
              <p className="mt-1 text-xs leading-relaxed">
                Selama latihan aktif, kunci jawaban disembunyikan penuh. Skor,
                bobot TKP 1–5 beserta alasannya, dan evaluasi tempo per soal
                tampil otomatis sesudah selesai.
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              className="w-full rounded-xl font-bold sm:w-auto"
              onClick={() => setGuideOpen(false)}
            >
              Mengerti
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Materi Singkat & Cheatsheet langsung dari halaman Drilling */}
      <Dialog
        open={Boolean(previewMaterial)}
        onOpenChange={(open) => {
          if (!open) setPreviewTopicSlug(null);
        }}
      >
        <DialogContent className="max-h-[88vh] max-w-3xl overflow-hidden flex flex-col">
          {previewMaterial && (
            <>
              <DialogHeader className="shrink-0">
                <div className="flex flex-wrap items-center gap-2 pr-6">
                  <Badge
                    className={cn(
                      "font-mono",
                      CATEGORY_BADGE_CLASS[previewMaterial.category]
                    )}
                  >
                    {previewMaterial.category}
                  </Badge>
                  <Badge variant="outline" className="tabular-nums">
                    {topicCounts[previewMaterial.topicSlug] ?? 0} Soal Drilling
                  </Badge>
                  <Badge variant="secondary" className="tabular-nums">
                    ~{previewMaterial.estimatedReadMinutes} menit baca
                  </Badge>
                </div>
                <DialogTitle className="text-lg font-extrabold leading-snug">
                  {previewMaterial.title}
                </DialogTitle>
                <DialogDescription>{previewMaterial.summary}</DialogDescription>
              </DialogHeader>

              <Tabs
                defaultValue="ringkasan"
                className="flex min-h-0 flex-1 flex-col gap-3"
              >
                <TabsList className="w-full justify-start sm:w-fit">
                  <TabsTrigger value="ringkasan">Materi Singkat</TabsTrigger>
                  <TabsTrigger value="cheatsheet">Cheatsheet Cepat</TabsTrigger>
                </TabsList>

                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
                  {previewMaterial.category === "TIU" &&
                  !entitlement?.hasAllAccess ? (
                    <div className="flex flex-col gap-3 rounded-xl border border-primary/25 bg-muted/30 p-4">
                      <div className="flex items-center gap-2">
                        <Badge>
                          <Lock data-icon="inline-start" />
                          Materi TIU All-Access
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        Isi materi lengkap &amp; cheatsheet cepat sub-topik TIU
                        terbuka dengan <strong>Paket Lengkap All-Access</strong>{" "}
                        (Rp 99.000).
                      </p>
                      <Button
                        type="button"
                        className="w-fit font-bold"
                        onClick={() => {
                          setPreviewTopicSlug(null);
                          setCheckoutCode("ALL_ACCESS");
                        }}
                      >
                        <Sparkles data-icon="inline-start" />
                        Upgrade All-Access · Rp 99.000
                      </Button>
                    </div>
                  ) : (
                    <>
                      <TabsContent value="ringkasan" className="mt-0 pb-2">
                        <MarkdownContent markdown={previewMaterial.contentMarkdown} />
                      </TabsContent>
                      <TabsContent value="cheatsheet" className="mt-0 pb-2">
                        <MarkdownContent
                          markdown={previewMaterial.cheatsheetMarkdown}
                        />
                      </TabsContent>
                    </>
                  )}
                </div>
              </Tabs>

              <DialogFooter className="shrink-0 flex-wrap gap-2 border-t pt-3 sm:justify-between">
                <Button asChild variant="outline" className="min-h-10 rounded-xl">
                  <Link
                    to={`/materi/${previewMaterial.topicSlug}`}
                    onClick={() => setPreviewTopicSlug(null)}
                  >
                    <BookOpen data-icon="inline-start" />
                    Buka Modul Lengkap
                  </Link>
                </Button>
                <div className="flex flex-wrap gap-2">
                  {!selectedSet.has(previewMaterial.topicSlug) && (
                    <Button
                      type="button"
                      variant="secondary"
                      className="min-h-10 rounded-xl font-semibold"
                      onClick={() => {
                        toggleSingleTopic(previewMaterial.topicSlug);
                        setPreviewTopicSlug(null);
                      }}
                    >
                      <Check data-icon="inline-start" />
                      Pilih untuk Drilling
                    </Button>
                  )}
                  <Button
                    type="button"
                    className="min-h-10 rounded-xl font-bold"
                    onClick={() => setPreviewTopicSlug(null)}
                  >
                    Tutup
                  </Button>
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal Upgrade / Preview Gratis ketika kuota drilling habis */}
      <Dialog open={upgradeOpen} onOpenChange={setUpgradeOpen}>
        <DialogContent className="flex max-h-[92dvh] w-full flex-col gap-0 overflow-hidden rounded-2xl border-border/80 bg-card p-0 text-card-foreground shadow-xl sm:max-w-xl [&>[data-slot=dialog-close]]:top-3.5 [&>[data-slot=dialog-close]]:right-3.5">
          <DialogHeader className="shrink-0 border-b border-border/70 bg-primary/5 px-5 py-4 text-left dark:bg-primary/10 sm:px-6">
            <div className="flex items-center gap-2 pr-8">
              <Badge>
                <Lock data-icon="inline-start" />
                Kuota Drilling Habis
              </Badge>
            </div>
            <DialogTitle className="mt-1 font-heading text-xl font-extrabold">
              Lanjutkan Latihan Drilling Tanpa Batas
            </DialogTitle>
            <DialogDescription className="text-sm">
              Anda dapat mencoba <strong>Mode Preview Gratis (5 soal)</strong>{" "}
              terlebih dahulu, atau mengaktifkan paket untuk membuka sesi drilling
              penuh.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2.5 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6 sm:py-5">
            <button
              type="button"
              onClick={() => {
                setUpgradeOpen(false);
                setCheckoutCode("ALL_ACCESS");
              }}
              className="flex items-center justify-between gap-3 rounded-xl border-2 border-primary bg-primary/[0.06] p-3.5 text-left transition-colors hover:bg-primary/10"
            >
              <div>
                <div className="text-sm font-bold text-foreground">
                  Paket Lengkap All-Access
                </div>
                <div className="text-xs text-muted-foreground">
                  Semua TO + Pembahasan + Materi TIU + Drilling sepuasnya
                </div>
              </div>
              <span className="shrink-0 font-mono text-sm font-extrabold text-primary tabular-nums">
                Rp 99.000
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setUpgradeOpen(false);
                setCheckoutCode("BUNDLING_12");
              }}
              className="flex items-center justify-between gap-3 rounded-xl border bg-card p-3.5 text-left transition-colors hover:border-primary"
            >
              <div>
                <div className="text-sm font-bold text-foreground">
                  Bundling 12 Paket TO + Drilling Sepuasnya
                </div>
                <div className="text-xs text-muted-foreground">
                  12 Kuota TO + Pembahasan + Drilling soal tanpa batas
                </div>
              </div>
              <span className="shrink-0 font-mono text-sm font-bold text-foreground tabular-nums">
                Rp 55.000
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setUpgradeOpen(false);
                setCheckoutCode("BUNDLING_3");
              }}
              className="flex items-center justify-between gap-3 rounded-xl border bg-card p-3.5 text-left transition-colors hover:border-primary"
            >
              <div>
                <div className="text-sm font-bold text-foreground">
                  Bundling 3 Paket TO + 12x Drilling
                </div>
                <div className="text-xs text-muted-foreground">
                  3 Kuota TO + Bonus 12x sesi drilling soal
                </div>
              </div>
              <span className="shrink-0 font-mono text-sm font-bold text-foreground tabular-nums">
                Rp 15.000
              </span>
            </button>
          </div>

          <DialogFooter className="mx-0 mb-0 shrink-0 gap-3 rounded-b-2xl border-t border-border/70 bg-muted/35 p-5 sm:justify-between sm:px-6 sm:py-5">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="rounded-xl bg-card px-5 font-semibold"
              onClick={() => handleLaunch(true)}
            >
              <Sparkles data-icon="inline-start" />
              Coba Preview Gratis (5 Soal)
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="lg"
              className="rounded-xl px-5 font-semibold"
              onClick={() => setUpgradeOpen(false)}
            >
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {checkoutCode && (
        <CheckoutDialog
          open={Boolean(checkoutCode)}
          onOpenChange={(open) => {
            if (!open) setCheckoutCode(null);
          }}
          packageCode={checkoutCode}
        />
      )}
    </div>
  );
}

interface ActiveDrillingRunnerProps {
  initialSession: ActiveDrillingSession;
  onComplete: (result: DrillingResult) => void;
  onExitToLobby: () => void;
}

function ActiveDrillingRunner({
  initialSession,
  onComplete,
  onExitToLobby,
}: ActiveDrillingRunnerProps) {
  const [currentIndex, setCurrentIndex] = useState<number>(
    initialSession.currentIndex
  );
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);

  const [draftsByQId, setDraftsByQId] = useState<Record<string, DraftAnswer>>(
    () => {
      const map: Record<string, DraftAnswer> = {};
      for (const ans of initialSession.savedAnswers) {
        map[ans.questionId] = ans;
      }
      return map;
    }
  );

  const [lockedIds, setLockedIds] = useState<Record<string, boolean>>({});
  const [remainingTotalSec, setRemainingTotalSec] = useState<number>(() =>
    Math.max(
      0,
      Math.floor(
        (new Date(initialSession.serverEndTime).getTime() - Date.now()) / 1000
      )
    )
  );
  const [questionLeftSec, setQuestionLeftSec] = useState<number>(
    initialSession.perQuestionSeconds
  );

  const autoSubmittedRef = useRef(false);
  const draftsRef = useRef(draftsByQId);
  draftsRef.current = draftsByQId;

  const isPerQuestion = initialSession.timingMode === "PER_QUESTION";
  const currentQuestion = initialSession.questions[currentIndex]!;
  const isCurrentLocked = Boolean(lockedIds[currentQuestion.id]);

  useCopyProtectionGuard(true);

  const triggerSubmit = useCallback(async () => {
    if (autoSubmittedRef.current) return;
    autoSubmittedRef.current = true;
    setConfirmSubmitOpen(false);

    const fallbackAnswers = initialSession.questions.map((q) => {
      const d = draftsRef.current[q.id];
      return {
        questionId: q.id,
        questionNumber: q.questionNumber,
        option: d?.option ?? null,
        isDoubtful: d?.isDoubtful ?? false,
        timeSpentSec: d?.timeSpentSec ?? 0,
      };
    });

    try {
      const result = await submitDrillingSessionAsync(
        initialSession.sessionId,
        fallbackAnswers
      );
      toast.success("Sesi drilling selesai!", {
        description: `Skor ${result.obtainedScore} / ${result.maxScore} (${result.accuracyPercent}%)`,
      });
      onComplete(result);
    } catch (err) {
      autoSubmittedRef.current = false;
      toast.error(
        err instanceof Error ? err.message : "Gagal mengumpulkan jawaban drilling"
      );
    }
  }, [initialSession, onComplete]);

  // Reset per-question timer saat pindah nomor di mode PER_QUESTION
  useEffect(() => {
    if (isPerQuestion) {
      setQuestionLeftSec(initialSession.perQuestionSeconds);
    }
    void updateDrillingIndexAsync(initialSession.sessionId, currentIndex);
  }, [
    currentIndex,
    isPerQuestion,
    initialSession.perQuestionSeconds,
    initialSession.sessionId,
  ]);

  // Ticker 1 detik untuk timer keseluruhan & tiap soal
  useEffect(() => {
    const interval = window.setInterval(() => {
      const q = initialSession.questions[currentIndex];
      if (!q) return;

      // Tambah durasi soal aktif
      setDraftsByQId((prev) => {
        const existing = prev[q.id];
        const next: DraftAnswer = {
          questionId: q.id,
          questionNumber: q.questionNumber,
          option: existing?.option ?? null,
          isDoubtful: existing?.isDoubtful ?? false,
          timeSpentSec: (existing?.timeSpentSec ?? 0) + 1,
          updatedAt: existing?.updatedAt ?? new Date().toISOString(),
        };
        return { ...prev, [q.id]: next };
      });

      if (isPerQuestion) {
        setQuestionLeftSec((prevLeft) => {
          if (prevLeft <= 1) {
            setLockedIds((l) => ({ ...l, [q.id]: true }));
            if (currentIndex >= initialSession.questions.length - 1) {
              triggerSubmit();
              return 0;
            }
            setCurrentIndex((idx) =>
              Math.min(initialSession.questions.length - 1, idx + 1)
            );
            return initialSession.perQuestionSeconds;
          }
          return prevLeft - 1;
        });
      } else {
        const left = Math.max(
          0,
          Math.floor(
            (new Date(initialSession.serverEndTime).getTime() - Date.now()) /
              1000
          )
        );
        setRemainingTotalSec(left);
        if (left === 0 && !autoSubmittedRef.current) {
          toast.warning("Waktu drilling telah habis", {
            description: "Jawaban dikumpulkan secara otomatis.",
          });
          triggerSubmit();
        }
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [
    currentIndex,
    initialSession.perQuestionSeconds,
    initialSession.questions,
    initialSession.serverEndTime,
    isPerQuestion,
    triggerSubmit,
  ]);

  const updateAnswer = useCallback(
    (
      questionId: string,
      questionNumber: number,
      patch: Partial<Pick<DraftAnswer, "option" | "isDoubtful">>
    ) => {
      if (lockedIds[questionId]) return;
      const existing = draftsRef.current[questionId];
      const next: DraftAnswer = {
        questionId,
        questionNumber,
        option:
          patch.option !== undefined ? patch.option : (existing?.option ?? null),
        isDoubtful:
          patch.isDoubtful !== undefined
            ? patch.isDoubtful
            : (existing?.isDoubtful ?? false),
        timeSpentSec: existing?.timeSpentSec ?? 0,
        updatedAt: new Date().toISOString(),
      };

      setDraftsByQId((prev) => ({ ...prev, [questionId]: next }));
      void syncDrillingDraftAsync({
        sessionId: initialSession.sessionId,
        questionId,
        questionNumber,
        option: next.option,
        isDoubtful: next.isDoubtful,
        timeSpentSec: next.timeSpentSec,
        currentIndex,
      });
    },
    [currentIndex, initialSession.sessionId, lockedIds]
  );

  // Peringatan sebelum menutup atau me-refresh tab saat sesi Drilling masih berlangsung
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (autoSubmittedRef.current) return;
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  // Pintasan keyboard A–E, R, panah kiri/kanan
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (confirmSubmitOpen || confirmExitOpen || mobilePaletteOpen) return;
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
      if (
        key === "A" ||
        key === "B" ||
        key === "C" ||
        key === "D" ||
        key === "E"
      ) {
        e.preventDefault();
        updateAnswer(currentQuestion.id, currentQuestion.questionNumber, {
          option: key as OptionKey,
        });
      } else if (key === "R" && !isPerQuestion) {
        e.preventDefault();
        const currDoubt = draftsRef.current[currentQuestion.id]?.isDoubtful ?? false;
        updateAnswer(currentQuestion.id, currentQuestion.questionNumber, {
          isDoubtful: !currDoubt,
        });
      } else if (e.key === "ArrowLeft" && !isPerQuestion) {
        e.preventDefault();
        setCurrentIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (isPerQuestion) {
          setLockedIds((l) => ({ ...l, [currentQuestion.id]: true }));
        }
        setCurrentIndex((prev) =>
          Math.min(initialSession.questions.length - 1, prev + 1)
        );
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    confirmExitOpen,
    confirmSubmitOpen,
    currentQuestion,
    initialSession.questions.length,
    isPerQuestion,
    mobilePaletteOpen,
    updateAnswer,
  ]);

  const stats = useMemo(() => {
    let answered = 0;
    let doubtful = 0;
    for (const q of initialSession.questions) {
      const d = draftsByQId[q.id];
      if (d?.option) answered++;
      if (d?.isDoubtful) doubtful++;
    }
    return {
      answered,
      doubtful,
      unanswered: initialSession.questions.length - answered,
    };
  }, [initialSession.questions, draftsByQId]);

  const currentDraft = draftsByQId[currentQuestion.id];
  const progressPercent = Math.round(
    (stats.answered / Math.max(initialSession.questions.length, 1)) * 100
  );
  const displayClockSec = isPerQuestion ? questionLeftSec : remainingTotalSec;
  const isTimeCritical = isPerQuestion
    ? questionLeftSec <= 10
    : remainingTotalSec <= 60;

  const paletteQuestions = useMemo(
    () => initialSession.questions.map((q, index) => ({ q, index })),
    [initialSession.questions]
  );

  const paletteContent = (
    <QuestionPaletteGrid
      questions={paletteQuestions}
      currentIndex={currentIndex}
      draftsByQId={draftsByQId}
      stats={stats}
      lockedIds={lockedIds}
      disablePastOrLocked={isPerQuestion}
      scrollAreaClassName="h-[290px] lg:h-[320px]"
      onSelectIndex={(index) => {
        if (!isPerQuestion) {
          setCurrentIndex(index);
          setMobilePaletteOpen(false);
        }
      }}
    />
  );

  return (
    <div className="flex flex-col gap-5">
      {/* Top Sticky Drilling HUD */}
      <Card className="sticky top-[72px] z-10 gap-0 overflow-hidden rounded-2xl border-primary/20 bg-card/95 py-0 shadow-sm backdrop-blur-sm">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 px-5 pt-4 pb-3.5">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">
                {isPerQuestion
                  ? `${initialSession.perQuestionSeconds} dtk / soal`
                  : `Durasi ${initialSession.durationMinutes} Menit`}
              </Badge>
              <Badge variant="secondary" className="tabular-nums">
                {stats.answered} / {initialSession.questions.length} Dijawab (
                {progressPercent}%)
              </Badge>
            </div>
            <h2 className="font-heading text-base font-bold md:text-lg">
              {initialSession.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              className={cn(
                "flex min-h-10 items-center gap-2 rounded-lg border px-3 py-1.5 font-mono text-base font-semibold tabular-nums",
                isTimeCritical
                  ? "border-destructive bg-destructive/10 text-destructive"
                  : "bg-muted/40 text-foreground"
              )}
              aria-label={`Sisa waktu ${formatClock(displayClockSec)}`}
            >
              <Clock className="size-4 shrink-0" />
              <span>{formatClock(displayClockSec)}</span>
            </div>

            <Sheet open={mobilePaletteOpen} onOpenChange={setMobilePaletteOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-10 lg:hidden"
                >
                  <LayoutGrid data-icon="inline-start" />
                  Nomor ({currentQuestion.questionNumber}/
                  {initialSession.questions.length})
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-[90vw] sm:max-w-sm">
                <SheetHeader>
                  <SheetTitle>Peta Soal Drilling</SheetTitle>
                  <SheetDescription>
                    Ketuk nomor soal untuk menavigasi latihan aktif.
                  </SheetDescription>
                </SheetHeader>
                <div className="px-4 pb-4">{paletteContent}</div>
              </SheetContent>
            </Sheet>

            <Button
              type="button"
              variant="outline"
              className="min-h-10"
              onClick={() => setConfirmExitOpen(true)}
            >
              Keluar
            </Button>

            <Button
              type="button"
              variant="default"
              className="min-h-10 font-bold"
              onClick={() => setConfirmSubmitOpen(true)}
            >
              <Send data-icon="inline-start" />
              Selesai &amp; Koreksi
            </Button>
          </div>
        </CardContent>
        <div className="flex flex-col gap-1.5 border-t border-border/50 bg-muted/25 px-5 py-3">
          <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground tabular-nums">
            <span>Progres pengerjaan</span>
            <span className="font-mono font-semibold text-foreground">
              {stats.answered} / {initialSession.questions.length} soal (
              {progressPercent}%)
            </span>
          </div>
          <Progress value={progressPercent} className="h-2 rounded-full" />
        </div>
      </Card>

      {/* Main Split: Question Stage + Desktop Palette */}
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_320px]">
        <Card className="rounded-2xl shadow-sm">
          <CardHeader className="border-b pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="default" className="font-mono tabular-nums">
                  No. {currentQuestion.questionNumber} /{" "}
                  {initialSession.questions.length}
                </Badge>
                <Badge
                  className={cn(
                    "font-mono",
                    CATEGORY_BADGE_CLASS[currentQuestion.category]
                  )}
                >
                  {currentQuestion.category}
                </Badge>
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
              label="Soal dan pilihan jawaban drilling dilindungi"
            >
              <QuestionStimulus
                questionText={currentQuestion.questionText}
                imageUrl={currentQuestion.imageUrl}
                altText={`Ilustrasi soal drilling nomor ${currentQuestion.questionNumber}`}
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
                      disabled={isCurrentLocked}
                      onClick={() =>
                        updateAnswer(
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
                disabled={isPerQuestion || currentIndex === 0}
                onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
              >
                <ArrowLeft data-icon="inline-start" />
                Sebelumnya
              </Button>

              {!isPerQuestion && (
                <Button
                  type="button"
                  variant={currentDraft?.isDoubtful ? "secondary" : "outline"}
                  className={cn(
                    "min-h-10",
                    currentDraft?.isDoubtful &&
                      "border-warning bg-warning text-warning-foreground hover:bg-warning/90"
                  )}
                  onClick={() =>
                    updateAnswer(
                      currentQuestion.id,
                      currentQuestion.questionNumber,
                      { isDoubtful: !(currentDraft?.isDoubtful ?? false) }
                    )
                  }
                >
                  <Flag data-icon="inline-start" />
                  {currentDraft?.isDoubtful ? "Batalkan Ragu" : "Ragu-Ragu (R)"}
                </Button>
              )}
            </div>

            {currentIndex < initialSession.questions.length - 1 ? (
              <Button
                type="button"
                className="min-h-10 font-bold"
                onClick={() => {
                  if (isPerQuestion) {
                    setLockedIds((l) => ({
                      ...l,
                      [currentQuestion.id]: true,
                    }));
                  }
                  setCurrentIndex((prev) =>
                    Math.min(initialSession.questions.length - 1, prev + 1)
                  );
                }}
              >
                {isPerQuestion
                  ? "Kunci & Soal Berikutnya"
                  : "Simpan & Lanjutkan"}
                <ArrowRight data-icon="inline-end" />
              </Button>
            ) : (
              <Button
                type="button"
                className="min-h-10 font-bold"
                onClick={() => setConfirmSubmitOpen(true)}
              >
                <Send data-icon="inline-start" />
                Selesai &amp; Koreksi
              </Button>
            )}
          </CardFooter>
        </Card>

        <Card className="hidden rounded-2xl shadow-sm lg:sticky lg:top-[224px] lg:block">
          <CardHeader className="border-b pb-3">
            <CardTitle className="text-sm font-semibold">
              Navigasi Soal (1–{initialSession.questions.length})
            </CardTitle>
            <CardDescription className="text-xs">
              {isPerQuestion
                ? "Mode per-soal: berpindah otomatis saat timer habis."
                : "Ketuk nomor atau gunakan tombol A–E & panah."}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">{paletteContent}</CardContent>
        </Card>
      </div>

      {/* Submit AlertDialog */}
      <AlertDialog
        open={confirmSubmitOpen}
        onOpenChange={setConfirmSubmitOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Kumpulkan Sesi Drilling Soal?</AlertDialogTitle>
            <AlertDialogDescription>
              Setelah dikumpulkan, skor per kategori serta kunci &amp;
              pembahasan lengkap akan langsung ditampilkan.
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

          <AlertDialogFooter>
            <AlertDialogCancel>Lanjut Kerjakan</AlertDialogCancel>
            <AlertDialogAction onClick={triggerSubmit}>
              Ya, Kumpulkan Sekarang
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Exit AlertDialog */}
      <AlertDialog open={confirmExitOpen} onOpenChange={setConfirmExitOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Simpan &amp; Keluar Sementara?</AlertDialogTitle>
            <AlertDialogDescription>
              Progres jawaban tersimpan sementara dan dapat dilanjutkan kembali
              dari halaman Drilling Soal selama waktu masih berlaku.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Tetap di Sesi</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmExitOpen(false);
                onExitToLobby();
              }}
            >
              Simpan &amp; Kembali ke Menu
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

interface DrillingResultViewProps {
  result: DrillingResult | null;
  onRestartSameConfig: (result: DrillingResult) => void;
  onBackToSetup: () => void;
}

function DrillingResultView({
  result,
  onRestartSameConfig,
  onBackToSetup,
}: DrillingResultViewProps) {
  const [reviewFilter, setReviewFilter] = useState<AnswerReviewFilter>("ALL");
  useCopyProtectionGuard(Boolean(result));

  const filteredAnswers = useMemo(() => {
    if (!result) return [];
    switch (reviewFilter) {
      case "WRONG":
        return result.answers.filter(
          (a) =>
            a.selectedOption !== null &&
            ((a.category !== "TKP" && a.awardedScore === 0) ||
              (a.category === "TKP" && a.awardedScore < 5))
        );
      case "UNANSWERED":
        return result.answers.filter((a) => a.selectedOption === null);
      case "TKP_BELOW_5":
        return result.answers.filter(
          (a) => a.category === "TKP" && a.awardedScore < 5
        );
      default:
        return result.answers;
    }
  }, [result, reviewFilter]);

  if (!result) {
    return (
      <Empty className="min-h-80 rounded-2xl border bg-card">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <AlertTriangle />
          </EmptyMedia>
          <EmptyTitle>Hasil Sesi Drilling Tidak Ditemukan</EmptyTitle>
          <EmptyDescription>
            Sesi latihan ini belum diselesaikan atau riwayatnya telah dihapus
            dari browser.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button type="button" onClick={onBackToSetup}>
            Kembali ke Menu Drilling
          </Button>
        </EmptyContent>
      </Empty>
    );
  }

  const isStrongScore = result.accuracyPercent >= 70;

  return (
    <div className="flex flex-col gap-6">
      {/* Hero Evaluasi Drilling */}
      <Card className="gap-0 overflow-hidden rounded-2xl border-0 p-0 shadow-sm">
        <div
          className={cn(
            "flex flex-col justify-between gap-4 p-5 sm:p-6 lg:flex-row lg:items-center",
            isStrongScore
              ? "bg-success text-success-foreground"
              : "bg-primary text-primary-foreground"
          )}
        >
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-background/20 font-semibold text-inherit">
                {result.categories.join(" · ")}
              </Badge>
              <Badge className="bg-background/15 font-mono text-xs text-inherit tabular-nums">
                {result.timingMode === "PER_QUESTION"
                  ? `${result.perQuestionSeconds} dtk / soal`
                  : `${result.durationMinutes} Menit`}
              </Badge>
              <span className="text-xs opacity-90 tabular-nums">
                • Selesai{" "}
                {new Date(result.submittedAt).toLocaleDateString("id-ID")}
              </span>
            </div>

            <h2 className="font-heading text-xl font-extrabold tracking-tight text-inherit sm:text-2xl">
              {result.title}
            </h2>
            <p className="max-w-2xl text-xs opacity-90 sm:text-sm">
              {isStrongScore
                ? "Penguasaan sangat solid! Pertahankan konsistensi ketepatan dan kecepatan tempo di bawah 54,5 detik/soal."
                : "Tinjau pembahasan tiap nomor di bawah dan ulangi drilling sub-topik prioritas untuk menaikkan akurasi."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              className="min-h-10 rounded-xl bg-background! font-semibold text-foreground! hover:bg-background/90!"
              onClick={onBackToSetup}
            >
              <ArrowLeft data-icon="inline-start" />
              Konfigurasi Baru
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="min-h-10 rounded-xl bg-background font-bold text-foreground hover:bg-background/90"
              onClick={() => onRestartSameConfig(result)}
            >
              <RotateCcw data-icon="inline-start" />
              Ulangi Konfigurasi
            </Button>
          </div>
        </div>
      </Card>

      {/* 4-Column Hairline KPI Strip */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border shadow-sm lg:grid-cols-4">
        <div className="flex flex-col gap-1 bg-card p-4 sm:p-5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Total Skor Drilling
          </span>
          <div className="font-mono text-2xl font-extrabold text-foreground tabular-nums">
            {result.obtainedScore}{" "}
            <span className="text-sm font-normal text-muted-foreground">
              / {result.maxScore}
            </span>
          </div>
          <span className="text-xs text-muted-foreground tabular-nums">
            {result.answeredCount} dari {result.totalQuestions} terjawab
          </span>
        </div>

        <div className="flex flex-col gap-1 bg-card p-4 sm:p-5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Persentase Capaian
          </span>
          <div className="font-mono text-2xl font-extrabold text-primary tabular-nums">
            {result.accuracyPercent}%
          </div>
          <Progress value={result.accuracyPercent} className="mt-1 h-1.5" />
        </div>

        <div className="flex flex-col gap-1 bg-card p-4 sm:p-5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Rata-Rata Tempo
          </span>
          <div className="font-mono text-2xl font-extrabold text-foreground tabular-nums">
            {result.avgSecPerQuestion} dtk
          </div>
          <span className="text-xs text-muted-foreground tabular-nums">
            Target ideal BKN: {result.idealSecPerQuestion} dtk/soal
          </span>
        </div>

        <div className="flex flex-col gap-1 bg-card p-4 sm:p-5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Poin Penuh (+5)
          </span>
          <div className="font-mono text-2xl font-extrabold text-success tabular-nums">
            {result.maxPointCount} Soal
          </div>
          <span className="text-xs text-muted-foreground tabular-nums">
            Dari total {result.totalQuestions} soal drilling
          </span>
        </div>
      </div>

      {/* Ringkasan Penguasaan Submateri */}
      <Card className="rounded-2xl shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base font-bold">
            <Award className="text-primary" />
            Pemetaan Submateri pada Sesi Ini
          </CardTitle>
          <CardDescription>
            Langsung perdalam bab dengan akurasi terendah melalui modul SKD.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-2">
            {result.topicBreakdown.map((item) => (
              <div
                key={item.topicId}
                className="flex flex-col gap-2 rounded-xl border bg-muted/20 p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge
                      className={cn(
                        "font-mono",
                        CATEGORY_BADGE_CLASS[item.category]
                      )}
                    >
                      {item.category}
                    </Badge>
                    <span className="text-sm font-semibold text-foreground">
                      {item.topicName}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-bold tabular-nums">
                    {item.obtainedScore}/{item.maxScore} ({item.accuracyPercent}%)
                  </span>
                </div>
                <Progress value={item.accuracyPercent} className="h-1.5" />
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{item.questionCount} soal</span>
                  <Link
                    to={item.recommendedMaterialPath}
                    className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                  >
                    Pelajari Materi
                    <ArrowRight className="size-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Review & Pembahasan Kunci Jawaban */}
      <Card className="rounded-2xl shadow-sm">
        <CardHeader className="border-b">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg font-bold">
                <Filter className="text-primary" />
                Review &amp; Pembahasan Kunci Jawaban ({filteredAnswers.length}{" "}
                Soal)
              </CardTitle>
              <CardDescription>
                Untuk soal TKP, kelima opsi diurutkan otomatis dari bobot 5 ke
                1 lengkap dengan rasional psikometriknya.
              </CardDescription>
            </div>

            <ToggleGroup
              type="single"
              value={reviewFilter}
              onValueChange={(val) =>
                val && setReviewFilter(val as AnswerReviewFilter)
              }
              variant="outline"
              size="sm"
              className="flex-wrap"
            >
              <ToggleGroupItem value="ALL" className="min-h-9 px-3">
                Semua
              </ToggleGroupItem>
              <ToggleGroupItem value="WRONG" className="min-h-9 px-3">
                Salah / Kurang
              </ToggleGroupItem>
              <ToggleGroupItem value="UNANSWERED" className="min-h-9 px-3">
                Kosong
              </ToggleGroupItem>
              {result.categories.includes("TKP") && (
                <ToggleGroupItem value="TKP_BELOW_5" className="min-h-9 px-3">
                  TKP &lt; 5
                </ToggleGroupItem>
              )}
            </ToggleGroup>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-4 pt-5">
          {filteredAnswers.length === 0 ? (
            <Alert>
              <CheckCircle2 />
              <AlertTitle>Tidak ada item di filter ini</AlertTitle>
              <AlertDescription>
                Pilih filter &ldquo;Semua&rdquo; untuk menampilkan kembali
                seluruh soal drilling.
              </AlertDescription>
            </Alert>
          ) : (
            filteredAnswers.map((item) => (
              <AnswerReviewCard key={item.questionId} item={item} />
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

interface DrillingHistoryViewProps {
  items: DrillingHistoryItem[];
  onOpenResult: (sessionId: string) => void;
  onBack: () => void;
}

function DrillingHistoryView({
  items,
  onOpenResult,
  onBack,
}: DrillingHistoryViewProps) {
  const [catFilter, setCatFilter] = useState<TestCategory | "ALL">("ALL");

  const filtered = useMemo(() => {
    if (catFilter === "ALL") return items;
    return items.filter((item) => item.categories.includes(catFilter));
  }, [items, catFilter]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            className="min-h-10 rounded-xl bg-card font-semibold"
            onClick={onBack}
          >
            <ArrowLeft data-icon="inline-start" />
            Kembali
          </Button>
          <div>
            <h2 className="font-heading text-xl font-extrabold tracking-tight sm:text-2xl">
              Riwayat Latihan Drilling
            </h2>
            <p className="text-xs text-muted-foreground">
              Tinjau ulang nilai, akurasi, dan pembahasan sesi drilling Anda.
            </p>
          </div>
        </div>

        <ToggleGroup
          type="single"
          value={catFilter}
          onValueChange={(v) => v && setCatFilter(v as TestCategory | "ALL")}
          variant="outline"
          size="sm"
        >
          <ToggleGroupItem value="ALL" className="min-h-9 px-3">
            Semua
          </ToggleGroupItem>
          <ToggleGroupItem value="TWK" className="min-h-9 px-3">
            TWK
          </ToggleGroupItem>
          <ToggleGroupItem value="TIU" className="min-h-9 px-3">
            TIU
          </ToggleGroupItem>
          <ToggleGroupItem value="TKP" className="min-h-9 px-3">
            TKP
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      {filtered.length === 0 ? (
        <Empty className="min-h-72 rounded-2xl border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Layers />
            </EmptyMedia>
            <EmptyTitle>Belum ada riwayat sesi drilling</EmptyTitle>
            <EmptyDescription>
              Sesi drilling per kategori TWK, TIU, atau TKP akan otomatis
              tercatat di sini setelah Anda menyelesaikan latihan.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button type="button" onClick={onBack}>
              <Play data-icon="inline-start" />
              Mulai Drilling Sekarang
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((item) => (
            <Card key={item.sessionId} className="rounded-2xl shadow-sm">
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.categories.map((cat) => (
                      <Badge
                        key={cat}
                        className={cn("font-mono", CATEGORY_BADGE_CLASS[cat])}
                      >
                        {cat}
                      </Badge>
                    ))}
                    <Badge variant="outline" className="tabular-nums">
                      {item.timingMode === "PER_QUESTION"
                        ? `${item.perQuestionSeconds} dtk/soal`
                        : `${item.durationMinutes} Menit`}
                    </Badge>
                  </div>
                  <Badge
                    variant={
                      item.status === "SUBMITTED" ? "default" : "secondary"
                    }
                  >
                    {item.status === "SUBMITTED"
                      ? "Selesai"
                      : item.status === "IN_PROGRESS"
                        ? "Berjalan"
                        : "Ditinggalkan"}
                  </Badge>
                </div>
                <CardTitle className="mt-1 text-base font-bold">
                  {item.title}
                </CardTitle>
                <CardDescription className="text-xs tabular-nums">
                  {new Date(item.startedAt).toLocaleString("id-ID")} · Tempo{" "}
                  {item.avgSecPerQuestion} dtk/soal
                </CardDescription>
              </CardHeader>
              <CardContent className="flex items-center justify-between pt-1 text-sm tabular-nums">
                <div>
                  <span className="text-xs text-muted-foreground">Skor: </span>
                  <span className="font-mono font-extrabold text-foreground">
                    {item.obtainedScore} / {item.maxScore}
                  </span>{" "}
                  <span className="font-mono text-xs text-primary">
                    ({item.accuracyPercent}%)
                  </span>
                </div>
                {item.status === "SUBMITTED" ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="min-h-9 rounded-xl"
                    onClick={() => onOpenResult(item.sessionId)}
                  >
                    <BookOpen data-icon="inline-start" />
                    Pembahasan
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={onBack}
                  >
                    Kembali ke Setup
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
