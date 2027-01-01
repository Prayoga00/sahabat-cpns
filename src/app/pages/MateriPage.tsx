import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  Lightbulb,
  Lock,
  RotateCcw,
  Search,
  Sparkles,
  Timer,
  X,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { CheckoutDialog } from "@/app/components/CheckoutDialog";
import {
  CopyProtectedContent,
  useCopyProtectionGuard,
} from "@/app/components/CopyProtectedContent";
import { EntitlementBar } from "@/app/components/EntitlementBar";
import { MarkdownContent } from "@/app/components/MarkdownContent";
import { MathText } from "@/app/components/MathText";
import { QuestionStimulus } from "@/app/components/QuestionStimulus";
import {
  fetchMaterials,
  getMiniQuizQuestionsByTopic,
} from "@/app/lib/api-client";
import { useWorkspaceStore } from "@/app/store/workspace-store";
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
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import type { OptionKey, QuestionRecord, TestCategory } from "@/types/domain";

const CATEGORY_LABELS: Record<TestCategory, string> = {
  TWK: "TWK · Wawasan Kebangsaan",
  TIU: "TIU · Intelegensia Umum",
  TKP: "TKP · Karakteristik Pribadi",
};

export function MateriPage() {
  const { slug } = useParams<{ slug?: string }>();

  const [categoryFilter, setCategoryFilter] = useState<TestCategory | "ALL">(
    "ALL"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [detailTab, setDetailTab] = useState<"ringkasan" | "cheatsheet" | "quiz">(
    "ringkasan"
  );

  // Mini-Quiz state scoped per selected topic
  const [quizAnswers, setQuizAnswers] = useState<Record<string, OptionKey>>({});
  const [quizChecked, setQuizChecked] = useState(false);

  const bookmarkedMaterialIds = useWorkspaceStore(
    (state) => state.bookmarkedMaterialIds
  );
  const toggleBookmark = useWorkspaceStore((state) => state.toggleBookmark);

  const { data, isLoading } = useQuery({
    queryKey: ["materials", categoryFilter, searchQuery],
    queryFn: () =>
      fetchMaterials({
        category: categoryFilter,
        search: searchQuery,
      }),
    staleTime: 60_000,
  });

  const filteredItems = useMemo(() => {
    if (!data) return [];
    const topicById = new Map(data.topics.map((t) => [t.id, t]));
    return data.materials
      .map((material) => ({
        material,
        topic: topicById.get(material.topicId),
      }))
      .filter((item) => {
        if (!item.topic) return false;
        if (
          bookmarkedOnly &&
          !bookmarkedMaterialIds.includes(item.material.id)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const categoryRank: Record<string, number> = { TWK: 0, TIU: 1, TKP: 2 };
        const rankDiff =
          (categoryRank[a.topic?.category ?? 'TKP'] ?? 9) -
          (categoryRank[b.topic?.category ?? 'TKP'] ?? 9);
        if (rankDiff !== 0) return rankDiff;
        return (a.topic?.sortOrder ?? 0) - (b.topic?.sortOrder ?? 0);
      });
  }, [data, bookmarkedOnly, bookmarkedMaterialIds]);

  const selectedEntry = useMemo(() => {
    if (filteredItems.length === 0) return null;
    if (slug) {
      const exact = filteredItems.find(
        (item) => item.topic?.slug === slug || item.material.slug === slug
      );
      if (exact) return exact;
    }
    return filteredItems[0] ?? null;
  }, [filteredItems, slug]);

  // Reset quiz progress whenever user switches to a different topic
  useEffect(() => {
    setQuizAnswers({});
    setQuizChecked(false);
  }, [selectedEntry?.topic?.slug]);

  const miniQuizQuestions: QuestionRecord[] = useMemo(() => {
    if (!selectedEntry?.topic) return [];
    return getMiniQuizQuestionsByTopic(selectedEntry.topic.slug);
  }, [selectedEntry?.topic]);

  useCopyProtectionGuard(
    Boolean(
      selectedEntry &&
        !selectedEntry.material.isLocked &&
        detailTab === "quiz" &&
        miniQuizQuestions.length > 0
    )
  );

  const handleToggleBookmark = (materialId: string, title: string) => {
    const added = toggleBookmark(materialId);
    toast(added ? "Materi ditandai ke bookmark" : "Bookmark dihapus", {
      description: title,
    });
  };

  const handleSelectQuizOption = (questionId: string, optionKey: OptionKey) => {
    if (quizChecked) return;
    setQuizAnswers((prev) => ({ ...prev, [questionId]: optionKey }));
  };

  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const quizScoreSummary = useMemo(() => {
    let obtained = 0;
    let maxScore = 0;
    for (const q of miniQuizQuestions) {
      maxScore += 5;
      const picked = quizAnswers[q.id];
      if (!picked) continue;
      const opt = q.options.find((o) => o.optionKey === picked);
      if (!opt) continue;
      if (q.category === "TKP") {
        obtained += opt.scoreWeight;
      } else {
        obtained += opt.isCorrect ? 5 : 0;
      }
    }
    return {
      obtained,
      maxScore,
      answered: miniQuizQuestions.filter((q) => Boolean(quizAnswers[q.id]))
        .length,
    };
  }, [miniQuizQuestions, quizAnswers]);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-24 w-full rounded-xl" />
        <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
          <Skeleton className="h-[520px] rounded-xl" />
          <Skeleton className="h-[520px] rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">
              {data?.topics.length ?? 26} Sub-Topik Resmi
            </Badge>
            <Badge variant="secondary">Kisi-Kisi KepmenPAN-RB 2026</Badge>
          </div>
          <h2 className="font-heading text-2xl font-extrabold tracking-tight md:text-3xl">
            Modul Materi SKD, Cheatsheet &amp; Mini-Quiz
          </h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Pelajari{" "}
            <strong className="font-medium text-foreground">8 modul TWK</strong>,{" "}
            <strong className="font-medium text-foreground">12 modul TIU</strong>{" "}
            (Verbal, Numerikal &amp; Figural), dan{" "}
            <strong className="font-medium text-foreground">6 modul TKP</strong>{" "}
            (Pelayanan Publik hingga Anti Radikalisme), serta sub-topik berlabel{" "}
            <strong className="font-medium text-foreground">Prioritas 2026</strong>{" "}
            seperti Saling Mengawasi &amp; Mengimbangi, Penalaran Induktif, Deret &amp; Matriks, Kecukupan Data, dan Adaptasi TIK.
          </p>
        </div>

        <Button asChild className="min-h-10 shrink-0 rounded-xl font-bold">
          <Link to="/tryout">
            <Timer data-icon="inline-start" />
            Uji Kemampuan di Tryout CAT
            <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
      </div>

      {/* Study Progress Summary Card (Educat-inspired progress header) */}
      <EntitlementBar onQuickUpgrade={() => setCheckoutOpen(true)} />

      <Card className="rounded-2xl shadow-sm">
        <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Progres Kurikulum SKD 2026
            </span>
            <div className="text-sm font-semibold text-foreground tabular-nums">
              {bookmarkedMaterialIds.length} dari {data?.topics.length ?? 26} sub-topik ditandai untuk pendalaman cepat
            </div>
          </div>
          <div className="flex w-full items-center gap-3 sm:w-72">
            <Progress
              value={Math.round(
                (bookmarkedMaterialIds.length /
                  Math.max(data?.topics.length ?? 26, 1)) *
                  100
              )}
              className="h-2 flex-1"
            />
            <span className="font-mono text-xs font-bold text-primary tabular-nums">
              {Math.round(
                (bookmarkedMaterialIds.length /
                  Math.max(data?.topics.length ?? 26, 1)) *
                  100
              )}
              %
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Filter Toolbar */}
      <Card className="rounded-2xl shadow-sm">
        <CardContent className="flex flex-col gap-3 pt-4 md:flex-row md:items-center md:justify-between">
          <Tabs
            value={categoryFilter}
            onValueChange={(val) =>
              setCategoryFilter(val as TestCategory | "ALL")
            }
          >
            <TabsList className="flex-wrap">
              <TabsTrigger value="ALL">
                Semua
              </TabsTrigger>
              <TabsTrigger value="TWK">
                TWK
              </TabsTrigger>
              <TabsTrigger value="TIU">
                TIU
              </TabsTrigger>
              <TabsTrigger value="TKP">
                TKP
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex flex-wrap items-center gap-2">
            <div className="w-full sm:w-72">
              <InputGroup className="h-10">
                <InputGroupAddon align="inline-start">
                  <Search />
                </InputGroupAddon>
                <InputGroupInput
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari sub-topik, rumus, atau bab…"
                  aria-label="Cari materi SKD 2026"
                  autoComplete="off"
                  spellCheck={false}
                />
                {searchQuery && (
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      size="icon-xs"
                      onClick={() => setSearchQuery("")}
                      aria-label="Hapus pencarian"
                    >
                      <X />
                    </InputGroupButton>
                  </InputGroupAddon>
                )}
              </InputGroup>
            </div>

            <Button
              type="button"
              variant={bookmarkedOnly ? "default" : "outline"}
              className="min-h-10"
              onClick={() => setBookmarkedOnly((prev) => !prev)}
            >
              {bookmarkedOnly ? (
                <BookmarkCheck data-icon="inline-start" />
              ) : (
                <Bookmark data-icon="inline-start" />
              )}
              Bookmark ({bookmarkedMaterialIds.length})
            </Button>
          </div>
        </CardContent>
      </Card>

      {filteredItems.length === 0 ? (
        <Empty className="min-h-72 border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BookOpen />
            </EmptyMedia>
            <EmptyTitle>Materi tidak ditemukan</EmptyTitle>
            <EmptyDescription>
              Tidak ada sub-topik yang cocok dengan kata kunci atau filter
              bookmark saat ini.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setCategoryFilter("ALL");
                setSearchQuery("");
                setBookmarkedOnly(false);
              }}
            >
              Reset Filter Materi
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[340px_1fr]">
          {/* Sub-topic Navigation List */}
          <Card className="min-w-0 overflow-hidden">
            <CardHeader className="border-b pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold">
                  Daftar Sub-Topik ({filteredItems.length})
                </CardTitle>
                <Badge variant="outline" className="tabular-nums">
                  {categoryFilter === "ALL" ? "TWK · TIU · TKP" : categoryFilter}
                </Badge>
              </div>
            </CardHeader>
            <ScrollArea className="h-[340px] lg:h-[620px]">
              <div className="flex flex-col divide-y">
                {filteredItems.map(({ material, topic }) => {
                  if (!topic) return null;
                  const isSelected =
                    selectedEntry?.material.id === material.id;
                  const isBookmarked = bookmarkedMaterialIds.includes(
                    material.id
                  );

                  return (
                    <Link
                      key={material.id}
                      to={`/materi/${topic.slug}`}
                      className={cn(
                        "flex min-h-14 w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60",
                        isSelected && "bg-sidebar border-l-4 border-l-primary"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Badge variant="outline">{topic.category}</Badge>
                          {topic.is2026Priority && (
                            <Badge variant="default" className="gap-1">
                              <Flame data-icon="inline-start" />
                              Prioritas 2026
                            </Badge>
                          )}
                          {material.isLocked && (
                            <Badge variant="secondary" className="gap-1">
                              <Lock className="size-3" aria-hidden="true" />
                              All-Access
                            </Badge>
                          )}
                        </div>
                        {isBookmarked && (
                          <BookmarkCheck
                            className="size-4 shrink-0 text-primary"
                            aria-label="Ditandai bookmark"
                          />
                        )}
                      </div>
                      <span className="text-sm font-medium leading-snug text-foreground">
                        {topic.name}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {topic.parentGroup} · {material.estimatedReadMinutes} mnt
                      </span>
                    </Link>
                  );
                })}
              </div>
            </ScrollArea>
          </Card>

          {/* Material Reader + Cheatsheet + Mini-Quiz */}
          {selectedEntry && selectedEntry.topic && (
            <Card className="min-w-0">
              <CardHeader className="border-b">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">
                        {CATEGORY_LABELS[selectedEntry.topic.category]}
                      </Badge>
                      {selectedEntry.topic.is2026Priority && (
                        <Badge variant="default">
                          <Sparkles data-icon="inline-start" />
                          Fokus Kisi-Kisi 2026
                        </Badge>
                      )}
                      <Badge variant="outline" className="tabular-nums">
                        <Clock data-icon="inline-start" />
                        {selectedEntry.material.estimatedReadMinutes} menit baca
                      </Badge>
                    </div>
                    <CardTitle className="text-xl md:text-2xl">
                      {selectedEntry.material.title}
                    </CardTitle>
                    <CardDescription className="text-sm">
                      {selectedEntry.material.summary}
                    </CardDescription>
                  </div>

                  <Button
                    type="button"
                    variant={
                      bookmarkedMaterialIds.includes(selectedEntry.material.id)
                        ? "secondary"
                        : "outline"
                    }
                    className="min-h-10 shrink-0"
                    onClick={() =>
                      handleToggleBookmark(
                        selectedEntry.material.id,
                        selectedEntry.material.title
                      )
                    }
                  >
                    {bookmarkedMaterialIds.includes(
                      selectedEntry.material.id
                    ) ? (
                      <>
                        <BookmarkCheck data-icon="inline-start" />
                        Tersimpan
                      </>
                    ) : (
                      <>
                        <Bookmark data-icon="inline-start" />
                        Bookmark
                      </>
                    )}
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="pt-5">
                {selectedEntry.material.isLocked ? (
                  <div className="flex flex-col gap-4 rounded-2xl border border-primary/25 bg-muted/25 p-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge>
                        <Lock data-icon="inline-start" />
                        Modul TIU Terkunci
                      </Badge>
                      <Badge variant="outline" className="bg-card">
                        Khusus Paket Lengkap All-Access
                      </Badge>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <h3 className="font-heading text-lg font-extrabold text-foreground">
                        Buka Seluruh 12 Modul Materi TIU, Cheatsheet &amp; Mini-Quiz
                      </h3>
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        Judul bab materi TIU dapat ditelusuri gratis, sedangkan isi
                        materi terstruktur, cheatsheet trik cepat hitung &amp;
                        silogisme, serta mini-quiz per topik terbuka permanen dengan{" "}
                        <strong className="text-foreground">
                          Paket Lengkap All-Access (Rp 99.000)
                        </strong>
                        .
                      </p>
                    </div>

                    <div className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-3">
                      <div className="rounded-xl border bg-card p-3">
                        <strong className="text-foreground">Ringkasan Konsep</strong>
                        <p className="mt-1">Konsep Verbal, Numerik &amp; Figural</p>
                      </div>
                      <div className="rounded-xl border bg-card p-3">
                        <strong className="text-foreground">Cheatsheet Cepat</strong>
                        <p className="mt-1">Trik eliminasi 54,5 detik per soal</p>
                      </div>
                      <div className="rounded-xl border bg-card p-3">
                        <strong className="text-foreground">Mini-Quiz TIU</strong>
                        <p className="mt-1">Latihan terfokus + pembahasan instan</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2.5 pt-1">
                      <Button
                        type="button"
                        className="font-bold"
                        onClick={() => setCheckoutOpen(true)}
                      >
                        <Sparkles data-icon="inline-start" />
                        Upgrade All-Access · Rp 99.000
                      </Button>
                      <Button asChild variant="outline" className="bg-card">
                        <Link to="/drilling">Coba Preview Drilling TIU</Link>
                      </Button>
                    </div>
                  </div>
                ) : (
                <Tabs
                  value={detailTab}
                  onValueChange={(v) =>
                    setDetailTab(v as "ringkasan" | "cheatsheet" | "quiz")
                  }
                >
                  <TabsList variant="line" className="flex-wrap">
                    <TabsTrigger value="ringkasan">
                      <BookOpen data-icon="inline-start" />
                      Ringkasan Konsep
                    </TabsTrigger>
                    <TabsTrigger value="cheatsheet">
                      <Lightbulb data-icon="inline-start" />
                      Cheatsheet Cepat
                    </TabsTrigger>
                    <TabsTrigger value="quiz">
                      <CheckCircle2 data-icon="inline-start" />
                      Mini-Quiz ({miniQuizQuestions.length})
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="ringkasan" className="mt-5">
                    <MarkdownContent
                      markdown={selectedEntry.material.contentMarkdown}
                    />
                  </TabsContent>

                  <TabsContent value="cheatsheet" className="mt-5 flex flex-col gap-4">
                    <Alert>
                      <Lightbulb />
                      <AlertTitle>Poin Kunci untuk Ujian CAT</AlertTitle>
                      <AlertDescription>
                        Gunakan catatan cepat berikut untuk mengeliminasi opsi
                        pengecoh di bawah target waktu 54,5 detik per soal.
                      </AlertDescription>
                    </Alert>
                    <div className="rounded-xl border bg-muted/35 p-4 md:p-5">
                      <MarkdownContent
                        markdown={selectedEntry.material.cheatsheetMarkdown}
                      />
                    </div>
                  </TabsContent>

                  <TabsContent value="quiz" className="mt-5 flex flex-col gap-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/35 p-4">
                      <div>
                        <h3 className="font-heading text-base font-semibold">
                          Latihan Terfokus: {selectedEntry.topic.name}
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          Pilih jawaban terbaik untuk {miniQuizQuestions.length} soal
                          lalu periksa pembahasan lengkapnya.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {quizChecked && (
                          <Badge variant="default" className="font-mono tabular-nums">
                            Skor: {quizScoreSummary.obtained} /{" "}
                            {quizScoreSummary.maxScore}
                          </Badge>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          className="min-h-10"
                          onClick={() => {
                            setQuizAnswers({});
                            setQuizChecked(false);
                          }}
                        >
                          <RotateCcw data-icon="inline-start" />
                          Ulangi
                        </Button>
                        {!quizChecked && (
                          <Button
                            type="button"
                            className="min-h-10"
                            disabled={quizScoreSummary.answered === 0}
                            onClick={() => setQuizChecked(true)}
                          >
                            <CheckCircle2 data-icon="inline-start" />
                            Periksa ({quizScoreSummary.answered}/
                            {miniQuizQuestions.length})
                          </Button>
                        )}
                      </div>
                    </div>

                    <CopyProtectedContent
                      showNoticeBadge
                      className="flex flex-col gap-4"
                      label="Soal, pilihan jawaban, dan pembahasan mini-quiz dilindungi"
                    >
                      {miniQuizQuestions.map((question, qIndex) => {
                        const selectedKey = quizAnswers[question.id] ?? null;
                        const pickedOption = question.options.find(
                          (o) => o.optionKey === selectedKey
                        );
                        const orderedOptions =
                          quizChecked && question.category === "TKP"
                            ? [...question.options].sort(
                                (a, b) => b.scoreWeight - a.scoreWeight
                              )
                            : question.options;

                        return (
                          <div
                            key={question.id}
                            className="flex flex-col gap-3 rounded-xl border bg-card p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <Badge variant="outline" className="tabular-nums">
                                  Soal {qIndex + 1}
                                </Badge>
                                <Badge variant="secondary">
                                  {question.subTopicTag}
                                </Badge>
                              </div>

                              {quizChecked && pickedOption && (
                                <Badge
                                  variant={
                                    question.category === "TKP"
                                      ? pickedOption.scoreWeight === 5
                                        ? "default"
                                        : "secondary"
                                      : pickedOption.isCorrect
                                      ? "default"
                                      : "destructive"
                                  }
                                  className="tabular-nums"
                                >
                                  {question.category === "TKP"
                                    ? `Bobot +${pickedOption.scoreWeight}`
                                    : pickedOption.isCorrect
                                    ? "Benar (+5)"
                                    : "Kurang Tepat (0)"}
                                </Badge>
                              )}
                            </div>

                            <QuestionStimulus
                              questionText={question.questionText}
                              imageUrl={question.imageUrl}
                              compact
                              altText={`Ilustrasi mini-quiz ${selectedEntry.topic?.name ?? "SKD"}`}
                            />

                            <div className="flex flex-col gap-2">
                              {orderedOptions.map((opt) => {
                                const isUserChoice =
                                  selectedKey === opt.optionKey;
                                const isRightAnswer =
                                  question.category !== "TKP" && opt.isCorrect;

                                return (
                                  <button
                                    key={opt.optionKey}
                                    type="button"
                                    disabled={quizChecked}
                                    onClick={() =>
                                      handleSelectQuizOption(
                                        question.id,
                                        opt.optionKey
                                      )
                                    }
                                    className={cn(
                                      "flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60",
                                      !quizChecked &&
                                        "hover:bg-muted/50",
                                      !quizChecked &&
                                        isUserChoice &&
                                        "border-primary bg-primary/[0.06] ring-1 ring-inset ring-primary font-medium",
                                      quizChecked &&
                                        isRightAnswer &&
                                        "border-success bg-success/10",
                                      quizChecked &&
                                        question.category === "TKP" &&
                                        opt.scoreWeight === 5 &&
                                        "border-success bg-success/10",
                                      quizChecked &&
                                        isUserChoice &&
                                        !isRightAnswer &&
                                        question.category !== "TKP" &&
                                        "border-destructive bg-destructive/10"
                                    )}
                                  >
                                    <div className="flex items-center gap-3">
                                      <span
                                        className={cn(
                                          "inline-flex size-7 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-semibold leading-none",
                                          !quizChecked && isUserChoice
                                            ? "border-primary bg-primary text-primary-foreground"
                                            : "bg-background text-foreground"
                                        )}
                                      >
                                        {opt.optionKey}
                                      </span>
                                      <div className="flex flex-col gap-1">
                                        <span className="leading-6">
                                          <MathText text={opt.optionText} />
                                        </span>
                                        {quizChecked &&
                                          question.category === "TKP" &&
                                          opt.rationale && (
                                            <span className="text-xs text-muted-foreground">
                                              {opt.rationale}
                                            </span>
                                          )}
                                      </div>
                                    </div>

                                    {quizChecked && (
                                      <div className="flex shrink-0 items-center gap-1.5">
                                        {question.category === "TKP" ? (
                                          <Badge
                                            variant={
                                              opt.scoreWeight === 5
                                                ? "default"
                                                : "outline"
                                            }
                                            className="tabular-nums"
                                          >
                                            Skor {opt.scoreWeight}
                                          </Badge>
                                        ) : isRightAnswer ? (
                                          <CheckCircle2 className="size-4 text-success" />
                                        ) : isUserChoice ? (
                                          <XCircle className="size-4 text-destructive" />
                                        ) : null}
                                      </div>
                                    )}
                                  </button>
                                );
                              })}
                            </div>

                            {quizChecked && (
                              <>
                                <Separator />
                                <div className="flex flex-col gap-1.5 rounded-lg bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
                                  <span className="font-semibold text-foreground">
                                    Pembahasan:
                                  </span>
                                  <MarkdownContent
                                    markdown={question.explanationMarkdown}
                                  />
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </CopyProtectedContent>
                  </TabsContent>
                </Tabs>
                )}
              </CardContent>

              <CardFooter className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-muted-foreground">
                  Siap mengukur kecepatan pengerjaan secara penuh?
                </span>
                <Button asChild variant="outline" className="min-h-10">
                  <Link to="/tryout">
                    Mulai Simulasi 110 Soal
                    <ArrowRight data-icon="inline-end" />
                  </Link>
                </Button>
              </CardFooter>
            </Card>
          )}
        </div>
      )}

      <CheckoutDialog
        open={checkoutOpen}
        onOpenChange={setCheckoutOpen}
        packageCode="ALL_ACCESS"
      />
    </div>
  );
}
