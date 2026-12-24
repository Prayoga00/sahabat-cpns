import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import type { DraftAnswer } from "@/types/domain";

export interface PaletteQuestionItem {
  id: string;
  questionNumber: number;
}

interface QuestionPaletteGridProps {
  questions: Array<{ q: PaletteQuestionItem; index: number }>;
  currentIndex: number;
  draftsByQId: Record<string, DraftAnswer>;
  stats: {
    answered: number;
    doubtful: number;
    unanswered: number;
  };
  lockedIds?: Record<string, boolean>;
  disablePastOrLocked?: boolean;
  scrollAreaClassName?: string;
  onSelectIndex: (index: number) => void;
}

/**
 * Grid nomor navigasi soal CAT / Drilling:
 * - Memberi padding aman `p-2` di dalam `ScrollArea` agar outline `ring-2` soal aktif tidak terpotong.
 * - Menampilkan huruf jawaban terpilih kecil (`1 D`) di samping nomor agar user mudah melacak jawaban.
 */
export function QuestionPaletteGrid({
  questions,
  currentIndex,
  draftsByQId,
  stats,
  lockedIds = {},
  disablePastOrLocked = false,
  scrollAreaClassName = "h-[300px] lg:h-[340px]",
  onSelectIndex,
}: QuestionPaletteGridProps) {
  return (
    <div className="flex flex-col gap-3">
      <ScrollArea className={cn("pr-2", scrollAreaClassName)}>
        <div className="grid grid-cols-5 gap-2 p-2 sm:grid-cols-6 lg:grid-cols-5">
          {questions.map(({ q, index }) => {
            const draft = draftsByQId[q.id];
            const pickedOption = draft?.option ?? null;
            const isAnswered = Boolean(pickedOption);
            const isDoubtful = Boolean(draft?.isDoubtful);
            const isCurrent = index === currentIndex;
            const locked = Boolean(lockedIds[q.id]);

            const statusLabel = isDoubtful
              ? isAnswered
                ? `ditandai ragu-ragu, dijawab ${pickedOption}`
                : "ditandai ragu-ragu"
              : isAnswered
                ? `dijawab ${pickedOption}`
                : "belum dijawab";

            return (
              <button
                key={q.id}
                type="button"
                disabled={disablePastOrLocked && (index < currentIndex || locked)}
                onClick={() => onSelectIndex(index)}
                aria-label={`Soal nomor ${q.questionNumber}, ${statusLabel}`}
                className={cn(
                  "relative flex h-10 cursor-pointer items-center justify-center rounded-lg border px-1 font-mono text-xs font-semibold tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                  isDoubtful
                    ? "border-warning bg-warning text-warning-foreground"
                    : isAnswered
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-background text-foreground hover:bg-muted",
                  isCurrent &&
                    "z-10 ring-2 ring-foreground ring-offset-2 ring-offset-card"
                )}
              >
                <span className="inline-flex items-baseline justify-center gap-0.5 leading-none">
                  <span>{q.questionNumber}</span>
                  {pickedOption && (
                    <span className="text-[9.5px] font-bold uppercase leading-none opacity-90">
                      {pickedOption}
                    </span>
                  )}
                </span>
                {isDoubtful && <span className="sr-only">Ragu</span>}
              </button>
            );
          })}
        </div>
      </ScrollArea>

      <Separator />

      <div className="grid grid-cols-3 gap-2 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <span className="size-3 shrink-0 rounded-sm bg-primary" />
          <span className="tabular-nums">Dijawab ({stats.answered})</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="size-3 shrink-0 rounded-sm bg-warning" />
          <span className="tabular-nums">Ragu ({stats.doubtful})</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="size-3 shrink-0 rounded-sm border bg-background" />
          <span className="tabular-nums">Kosong ({stats.unanswered})</span>
        </div>
      </div>
    </div>
  );
}
