import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  LayoutGrid,
  Lock,
  Sparkles,
  Target,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckoutDialog } from "@/app/components/CheckoutDialog";
import {
  CopyProtectedContent,
  useCopyProtectionGuard,
} from "@/app/components/CopyProtectedContent";
import { MarkdownContent } from "@/app/components/MarkdownContent";
import { MathText } from "@/app/components/MathText";
import { QuestionStimulus } from "@/app/components/QuestionStimulus";
import { DEMO_ANALYTICS_ATTEMPT_ID, fetchAnalytics } from "@/app/lib/api-client";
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
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import type { AnswerReviewItem } from "@/types/api";
import type { TestCategory } from "@/types/domain";

/**
 * Halaman Pembahasan Soal per Nomor (terinspirasi `#!/ujian/pembahasan/...`
 * dengan Theme EduCAT Sahabat CPNS: highlight hijau kunci/skor 5, merah salah dipilih,
 * grid nomor status warna + huruf jawaban kecil, dropdown Tipe Soal, dan collapse soal).
 */
export function TryoutPembahasanPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const resolvedAttemptId = attemptId || DEMO_ANALYTICS_ATTEMPT_ID;

  const { data: analytics, isLoading } = useQuery({
    queryKey: ["analytics", resolvedAttemptId, "ALL"],
    queryFn: () => fetchAnalytics(resolvedAttemptId, "ALL"),
  });

  const [categoryFilter, setCategoryFilter] = useState<TestCategory | "ALL">(
    "ALL"
  );
  const [selectedQuestionNumber, setSelectedQuestionNumber] =
    useState<number>(1);
  const [questionVisible, setQuestionVisible] = useState<boolean>(true);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState<boolean>(false);
  const [allAccessOpen, setAllAccessOpen] = useState<boolean>(false);

  useCopyProtectionGuard(
    Boolean(!isLoading && analytics && !analytics.reviewLocked)
  );

  const allAnswers = useMemo(
    () =>
      (analytics?.answers ?? [])
        .slice()
        .sort((a, b) => a.questionNumber - b.questionNumber),
    [analytics]
  );

  const filteredQuestions = useMemo(() => {
    if (categoryFilter === "ALL") return allAnswers;
    return allAnswers.filter((a) => a.category === categoryFilter);
  }, [allAnswers, categoryFilter]);

  const activeItem: AnswerReviewItem | undefined = useMemo(() => {
    if (filteredQuestions.length === 0) return undefined;
    const found = filteredQuestions.find(
      (q) => q.questionNumber === selectedQuestionNumber
    );
    return found ?? filteredQuestions[0];
  }, [filteredQuestions, selectedQuestionNumber]);

  const activeIdxInFiltered = useMemo(() => {
    if (!activeItem) return 0;
    const idx = filteredQuestions.findIndex(
      (q) => q.questionNumber === activeItem.questionNumber
    );
    return idx >= 0 ? idx : 0;
  }, [filteredQuestions, activeItem]);

  // Saat kategori Tipe Soal diubah, lompat ke nomor pertama kategori tersebut bila perlu
  const handleCategoryChange = (nextCat: TestCategory | "ALL") => {
    setCategoryFilter(nextCat);
    const list =
      nextCat === "ALL"
        ? allAnswers
        : allAnswers.filter((a) => a.category === nextCat);
    if (list[0]) {
      setSelectedQuestionNumber(list[0].questionNumber);
    }
  };

  // Pintasan keyboard ArrowLeft / ArrowRight untuk navigasi pembahasan
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (mobilePaletteOpen) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "ArrowLeft" && activeIdxInFiltered > 0) {
        e.preventDefault();
        const prevItem = filteredQuestions[activeIdxInFiltered - 1];
        if (prevItem) setSelectedQuestionNumber(prevItem.questionNumber);
      } else if (
        e.key === "ArrowRight" &&
        activeIdxInFiltered < filteredQuestions.length - 1
      ) {
        e.preventDefault();
        const nextItem = filteredQuestions[activeIdxInFiltered + 1];
        if (nextItem) setSelectedQuestionNumber(nextItem.questionNumber);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [activeIdxInFiltered, filteredQuestions, mobilePaletteOpen]);

  if (!isLoading && analytics?.reviewLocked) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <Button asChild variant="outline" className="bg-card">
            <Link
              to={`/tryout/hasil/${analytics.attempt.packageId}/${analytics.attempt.id}`}
            >
              <ArrowLeft data-icon="inline-start" />
              Kembali ke Ringkasan Nilai
            </Link>
          </Button>
          <Button asChild variant="outline" className="bg-card">
            <Link to={`/analisa/${analytics.attempt.id}`}>
              <BarChart3 data-icon="inline-start" />
              Analisis Hasil Belajar
            </Link>
          </Button>
        </div>

        <Card className="overflow-hidden rounded-2xl border-primary/25 shadow-sm">
          <CardHeader className="hero-welcome-surface border-b pb-4">
            <div className="flex items-center gap-2">
              <Badge>
                <Lock data-icon="inline-start" />
                Pembahasan Terkunci
              </Badge>
              <Badge variant="outline" className="bg-card font-mono tabular-nums">
                Skor {analytics.attempt.totalScore} / 550
              </Badge>
            </div>
            <CardTitle className="mt-1 font-heading text-xl font-extrabold">
              Buka Pembahasan {analytics.attempt.packageTitle}
            </CardTitle>
            <CardDescription className="text-sm">
              Kunci jawaban dan pembahasan 110 soal tersedia apabila paket Try
              Out terkait sudah dibuka atau akun Anda mengaktifkan Paket
              Lengkap All-Access.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 pt-5 text-sm text-muted-foreground">
            <p>
              Anda tetap dapat meninjau rincian nilai TWK ({analytics.attempt.scoreTwk}),
              TIU ({analytics.attempt.scoreTiu}), dan TKP ({analytics.attempt.scoreTkp})
              secara gratis di halaman ringkasan nilai.
            </p>
          </CardContent>
          <CardFooter className="flex flex-wrap gap-2.5 border-t bg-muted/25 p-5">
            <Button asChild className="font-bold">
              <Link to={`/tryout/detail/${analytics.attempt.packageId}`}>
                <BookOpen data-icon="inline-start" />
                Buka Pembahasan Paket TO Terkait
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              className="bg-card font-semibold"
              onClick={() => setAllAccessOpen(true)}
            >
              <Sparkles data-icon="inline-start" />
              Ambil All-Access · Rp 99rb
            </Button>
          </CardFooter>
        </Card>

        <CheckoutDialog
          open={allAccessOpen}
          onOpenChange={setAllAccessOpen}
          packageCode="ALL_ACCESS"
          targetPackageId={analytics.attempt.packageId}
        />
      </div>
    );
  }

  if (isLoading || !analytics || !activeItem) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-12 w-72 rounded-xl" />
        <div className="grid gap-6 lg:grid-cols-[1fr_324px]">
          <Skeleton className="h-[540px] rounded-2xl" />
          <Skeleton className="h-[540px] rounded-2xl" />
        </div>
      </div>
    );
  }

  // Pada tampilan Soal A-E, opsi diurutkan A..E sesuai yang tampil saat ujian
  const chronologicalOptions = activeItem.options
    .slice()
    .sort((a, b) => a.key.localeCompare(b.key));

  const isAnswerOptimal =
    activeItem.selectedOption !== null &&
    (activeItem.category === "TKP"
      ? activeItem.awardedScore === 5
      : Boolean(activeItem.isCorrect));

  const renderQuestionGrid = (scrollHeightClass: string) => (
    <div className="flex flex-col gap-3">
      <ScrollArea className={cn("pr-2", scrollHeightClass)}>
        <div className="grid grid-cols-5 gap-2 p-2 sm:grid-cols-6 lg:grid-cols-5">
          {filteredQuestions.map((q) => {
            const isActive = q.questionNumber === activeItem.questionNumber;
            const picked = q.selectedOption;
            const isRight =
              picked !== null &&
              (q.category === "TKP" ? q.awardedScore === 5 : Boolean(q.isCorrect));

            return (
              <button
                key={q.questionId}
                type="button"
                onClick={() => {
                  setSelectedQuestionNumber(q.questionNumber);
                  setMobilePaletteOpen(false);
                }}
                aria-label={`Pembahasan nomor ${q.questionNumber}, ${
                  picked === null
                    ? "tidak dijawab"
                    : isRight
                      ? `dijawab ${picked}, benar`
                      : `dijawab ${picked}, skor ${q.awardedScore}`
                }`}
                className={cn(
                  "relative flex h-10 cursor-pointer items-center justify-center rounded-lg border px-1 font-mono text-xs font-semibold tabular-nums transition-colors",
                  isActive
                    ? picked === null
                      ? "z-10 border-warning bg-warning/15 text-warning-ink ring-2 ring-warning ring-offset-2 ring-offset-card"
                      : "z-10 border-warning bg-warning text-warning-foreground ring-2 ring-warning/60 ring-offset-2 ring-offset-card"
                    : isRight
                      ? "border-success bg-success text-success-foreground hover:bg-success/90"
                      : "border-destructive bg-destructive text-destructive-foreground hover:bg-destructive/90"
                )}
              >
                <span className="inline-flex items-baseline justify-center gap-0.5 leading-none">
                  <span>{q.questionNumber}</span>
                  {picked && (
                    <span className="text-[9.5px] font-bold uppercase leading-none opacity-90">
                      {picked}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </ScrollArea>

      <Separator />

      <div className="grid grid-cols-3 gap-2 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <span className="size-3 shrink-0 rounded-sm bg-success" />
          <span>Benar / 5</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="size-3 shrink-0 rounded-sm bg-destructive" />
          <span>Salah / 0</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="size-3 shrink-0 rounded-sm bg-warning" />
          <span>Dibuka</span>
        </div>
      </div>
    </div>
  );

  const subtestSelector = (
    <Select
      value={categoryFilter}
      onValueChange={(v) => handleCategoryChange(v as TestCategory | "ALL")}
    >
      <SelectTrigger className="w-full" aria-label="Pilih tipe soal subtes">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectItem value="ALL">
            Semua Subtes (1–{allAnswers.length})
          </SelectItem>
          <SelectItem value="TWK">
            TWK · Tes Wawasan Kebangsaan
          </SelectItem>
          <SelectItem value="TIU">
            TIU · Tes Intelegensi Umum
          </SelectItem>
          <SelectItem value="TKP">
            TKP · Tes Karakteristik Pribadi
          </SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
  );

  return (
    <div className="flex flex-col gap-5">
      {/* Top Bar (menggantikan breadcrumb kembali + shortcut analisa 3x SKB) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <Button asChild variant="outline" className="bg-card">
          <Link
            to={`/tryout/hasil/${analytics.attempt.packageId}/${analytics.attempt.id}`}
          >
            <ArrowLeft data-icon="inline-start" />
            <span className="max-w-[240px] truncate sm:max-w-md">
              {analytics.attempt.packageTitle}
            </span>
          </Link>
        </Button>

        <Button asChild variant="outline" className="bg-card">
          <Link to={`/analisa/${analytics.attempt.id}`}>
            <BarChart3 data-icon="inline-start" />
            Analisis Hasil Belajar
          </Link>
        </Button>
      </div>

      {/* Mobile Compact Header Navigation (sesuai pola Al Faiz 390px) */}
      <div className="grid gap-3 lg:hidden">
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="flex flex-col gap-3 py-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Navigasi Soal
              </span>
              <Sheet open={mobilePaletteOpen} onOpenChange={setMobilePaletteOpen}>
                <SheetTrigger asChild>
                  <Button type="button" variant="outline" size="sm">
                    <LayoutGrid data-icon="inline-start" />
                    Pilih Soal ({activeItem.questionNumber}/{allAnswers.length})
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="w-[90vw] sm:max-w-sm">
                  <SheetHeader>
                    <SheetTitle>Daftar Soal Pembahasan</SheetTitle>
                    <SheetDescription>
                      Hijau = benar / TKP 5, Merah = salah / kurang dari 5.
                    </SheetDescription>
                  </SheetHeader>
                  <div className="px-4 pb-4">
                    {renderQuestionGrid("h-[calc(100dvh-13rem)]")}
                  </div>
                </SheetContent>
              </Sheet>
            </div>
            {subtestSelector}
          </CardContent>
        </Card>
      </div>

      {/* 2-Column Main Split: Left Question + Pembahasan | Right Tipe Soal + Daftar Soal */}
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_324px]">
        {/* Left Main Column */}
        <div className="flex flex-col gap-5">
          {/* Card 1: Soal & 5 Bar Pilihan A-E */}
          <Card className="rounded-2xl shadow-sm">
            <CardHeader className="border-b pb-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="font-mono font-bold tabular-nums">
                    Soal Nomor {activeItem.questionNumber}
                  </Badge>
                  <Badge variant="outline">{activeItem.category}</Badge>
                  <Badge variant="secondary">{activeItem.topicName}</Badge>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    disabled={activeIdxInFiltered === 0}
                    aria-label="Soal sebelumnya"
                    onClick={() => {
                      const prev = filteredQuestions[activeIdxInFiltered - 1];
                      if (prev) setSelectedQuestionNumber(prev.questionNumber);
                    }}
                  >
                    <ChevronLeft />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    disabled={
                      activeIdxInFiltered >= filteredQuestions.length - 1
                    }
                    aria-label="Soal berikutnya"
                    onClick={() => {
                      const next = filteredQuestions[activeIdxInFiltered + 1];
                      if (next) setSelectedQuestionNumber(next.questionNumber);
                    }}
                  >
                    <ChevronRight />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setQuestionVisible((v) => !v)}
                  >
                    {questionVisible ? "Sembunyikan" : "Tampilkan"}
                    {questionVisible ? (
                      <ChevronUp data-icon="inline-end" />
                    ) : (
                      <ChevronDown data-icon="inline-end" />
                    )}
                  </Button>
                </div>
              </div>
            </CardHeader>

            {questionVisible && (
              <CardContent className="pt-5">
                <CopyProtectedContent
                  showNoticeBadge
                  className="flex flex-col gap-5"
                  label="Soal dan kunci jawaban pembahasan tryout dilindungi"
                >
                  <QuestionStimulus
                    questionText={activeItem.questionText}
                    imageUrl={activeItem.imageUrl}
                  />

                  <div className="flex flex-col gap-2.5">
                    {chronologicalOptions.map((opt) => {
                      const isPicked = activeItem.selectedOption === opt.key;
                      const isBest =
                        activeItem.category === "TKP"
                          ? opt.scoreWeight === 5
                          : opt.isCorrect;

                      return (
                        <div
                          key={opt.key}
                          className={cn(
                            "flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm transition-colors",
                            isBest
                              ? "border-success bg-success text-success-foreground"
                              : isPicked
                                ? "border-destructive bg-destructive text-destructive-foreground"
                                : "border-border bg-muted/40 text-foreground"
                          )}
                        >
                          <div className="flex flex-1 items-center gap-3">
                            <span
                              className={cn(
                                "inline-flex size-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold leading-none",
                                isBest || isPicked
                                  ? "bg-background/20 text-inherit"
                                  : "border bg-card text-foreground"
                              )}
                            >
                              {opt.key}
                            </span>
                            <span className="flex-1 leading-6">
                              <MathText text={opt.text} />
                            </span>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            {isPicked && (
                              <Badge
                                className={cn(
                                  "font-semibold",
                                  isBest || isPicked
                                    ? "bg-background/20 text-inherit"
                                    : "bg-card text-foreground"
                                )}
                              >
                                Jawaban Anda
                              </Badge>
                            )}

                            {activeItem.category === "TKP" ? (
                              <Badge
                                className={cn(
                                  "font-mono tabular-nums",
                                  isBest || isPicked
                                    ? "bg-background/20 text-inherit"
                                    : "bg-card text-foreground border border-border"
                                )}
                              >
                                Skor {opt.scoreWeight}
                              </Badge>
                            ) : isBest ? (
                              <Badge className="bg-background/20 font-semibold text-inherit">
                                <CheckCircle2 data-icon="inline-start" />
                                Kunci (+5)
                              </Badge>
                            ) : isPicked ? (
                              <Badge className="bg-background/20 font-semibold text-inherit">
                                <XCircle data-icon="inline-start" />
                                Salah (0)
                              </Badge>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CopyProtectedContent>
              </CardContent>
            )}
          </Card>

          {/* Card 2: Pembahasan Nomor X */}
          <Card className="rounded-2xl shadow-sm">
            <CardHeader className="border-b pb-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <CardTitle className="text-lg font-bold">
                    Pembahasan Nomor {activeItem.questionNumber}
                  </CardTitle>
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-muted-foreground">Jawaban Anda:</span>
                    <span className="font-mono font-bold text-foreground">
                      {activeItem.selectedOption ?? "—"}
                    </span>
                    {activeItem.selectedOption === null ? (
                      <Badge variant="destructive">Tidak Dijawab</Badge>
                    ) : isAnswerOptimal ? (
                      <Badge className="bg-success text-success-foreground">
                        {activeItem.category === "TKP"
                          ? "Benar · Skor 5"
                          : "Benar (+5)"}
                      </Badge>
                    ) : (
                      <Badge variant="destructive">
                        {activeItem.category === "TKP"
                          ? `Kurang Optimal (Skor ${activeItem.awardedScore})`
                          : "Salah (0)"}
                      </Badge>
                    )}
                  </div>
                </div>

                <Badge variant="outline" className="font-mono tabular-nums">
                  <Clock data-icon="inline-start" />
                  Durasi {activeItem.timeSpentSec} dtk
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="pt-5">
              <Tabs defaultValue="pembahasan">
                <TabsList variant="line">
                  <TabsTrigger value="pembahasan">
                    <BookOpen data-icon="inline-start" />
                    Pembahasan Soal
                  </TabsTrigger>
                  <TabsTrigger value="strategi">
                    <Sparkles data-icon="inline-start" />
                    Strategi &amp; Kisi-Kisi 2026
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="pembahasan" className="mt-5 flex flex-col gap-5">
                  <CopyProtectedContent
                    className="flex flex-col gap-5"
                    label="Pembahasan lengkap soal tryout dilindungi"
                  >
                    {/* TKP: Tabel/Grid SKOR JAWABAN 2 kolom ala Al Faiz */}
                    {activeItem.category === "TKP" && (
                      <div className="flex flex-col gap-2.5 rounded-xl border bg-muted/30 p-4">
                        <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                          Skor Jawaban Psikometrik (A–E)
                        </span>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {chronologicalOptions.map((opt) => (
                            <div
                              key={opt.key}
                              className={cn(
                                "flex flex-col gap-1 rounded-lg border px-3 py-2 text-xs",
                                opt.scoreWeight === 5
                                  ? "border-success/40 bg-success/10"
                                  : "bg-card"
                              )}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono font-bold text-foreground">
                                  Pilihan {opt.key}
                                </span>
                                <Badge
                                  className={cn(
                                    "font-mono tabular-nums",
                                    opt.scoreWeight === 5
                                      ? "bg-success text-success-foreground"
                                      : "bg-secondary text-secondary-foreground"
                                  )}
                                >
                                  Skor {opt.scoreWeight}
                                </Badge>
                              </div>
                              {opt.rationale && (
                                <span className="leading-relaxed text-muted-foreground">
                                  {opt.rationale}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="rounded-xl border bg-muted/25 p-4 text-sm leading-relaxed text-foreground">
                      <MarkdownContent markdown={activeItem.explanationMarkdown} />
                    </div>
                  </CopyProtectedContent>

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
                    <span className="text-xs text-muted-foreground">
                      Bab terhubung:{" "}
                      <strong className="text-foreground">
                        {activeItem.topicName}
                      </strong>
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button asChild variant="outline" size="sm">
                        <Link to={`/materi/${activeItem.topicSlug}`}>
                          <BookOpen data-icon="inline-start" />
                          Pelajari Materi Bab
                        </Link>
                      </Button>
                      <Button asChild size="sm">
                        <Link to="/drilling">
                          <Target data-icon="inline-start" />
                          Drilling Topik Ini
                        </Link>
                      </Button>
                    </div>
                  </div>
                </TabsContent>

                <TabsContent value="strategi" className="mt-5 flex flex-col gap-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border bg-muted/25 p-4">
                      <div className="text-xs font-medium text-muted-foreground">
                        Tempo Pengerjaan Soal Ini
                      </div>
                      <div className="mt-1 font-mono text-2xl font-extrabold tabular-nums">
                        {activeItem.timeSpentSec} detik
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {activeItem.timeSpentSec <= 55
                          ? "Sesuai batas ideal BKN (≤ 54,5 dtk/soal)."
                          : "Melebihi ideal 54,5 dtk — latih eliminasi cepat di mode Drilling 10–20 menit."}
                      </div>
                    </div>
                    <div className="rounded-xl border bg-muted/25 p-4">
                      <div className="text-xs font-medium text-muted-foreground">
                        Kategori &amp; Klasifikasi Kisi-Kisi
                      </div>
                      <div className="mt-1 text-base font-bold text-foreground">
                        {activeItem.category} · {activeItem.topicName}
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        Poin diperoleh: +{activeItem.awardedScore} /{" "}
                        {activeItem.maxQuestionScore}
                      </div>
                    </div>
                  </div>
                </TabsContent>
              </Tabs>
            </CardContent>

            <CardFooter className="flex items-center justify-between gap-2.5 border-t bg-muted/20 p-4">
              <Button
                type="button"
                variant="outline"
                disabled={activeIdxInFiltered === 0}
                onClick={() => {
                  const prev = filteredQuestions[activeIdxInFiltered - 1];
                  if (prev) setSelectedQuestionNumber(prev.questionNumber);
                }}
              >
                <ArrowLeft data-icon="inline-start" />
                Sebelumnya
              </Button>

              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {activeIdxInFiltered + 1} / {filteredQuestions.length}
              </span>

              <Button
                type="button"
                disabled={activeIdxInFiltered >= filteredQuestions.length - 1}
                onClick={() => {
                  const next = filteredQuestions[activeIdxInFiltered + 1];
                  if (next) setSelectedQuestionNumber(next.questionNumber);
                }}
              >
                Selanjutnya
                <ArrowRight data-icon="inline-end" />
              </Button>
            </CardFooter>
          </Card>
        </div>

        {/* Right Sticky Sidebar: Card Tipe Soal + Card Daftar Soal */}
        <div className="hidden lg:sticky lg:top-20 lg:flex lg:flex-col lg:gap-4">
          <Card className="rounded-2xl shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-bold">Tipe Soal</CardTitle>
              <CardDescription className="text-xs">
                Filter tampilan nomor soal berdasarkan subtes.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-0">{subtestSelector}</CardContent>
          </Card>

          <Card className="rounded-2xl shadow-sm">
            <CardHeader className="border-b pb-3">
              <CardTitle className="text-sm font-bold">
                Daftar Soal ({filteredQuestions.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Ketuk nomor atau gunakan tombol ← / → di keyboard.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              {renderQuestionGrid("h-[400px]")}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
