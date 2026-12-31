import { BookOpen, CheckCircle2, Flag, XCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { CopyProtectedContent } from "@/app/components/CopyProtectedContent";
import { MarkdownContent } from "@/app/components/MarkdownContent";
import { MathText } from "@/app/components/MathText";
import { QuestionStimulus } from "@/app/components/QuestionStimulus";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import type { AnswerReviewItem } from "@/types/api";

interface AnswerReviewCardProps {
  item: AnswerReviewItem;
}

/**
 * Kartu pembahasan satu soal SKD (TWK/TIU/TKP) yang dapat digunakan kembali
 * di Analisa Tryout CAT maupun Hasil Drilling Soal.
 */
export function AnswerReviewCard({ item }: AnswerReviewCardProps) {
  return (
    <div className="review-card-optimize flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="default" className="font-mono tabular-nums">
            No. {item.questionNumber}
          </Badge>
          <Badge variant="outline">{item.category}</Badge>
          <Badge variant="secondary">{item.topicName}</Badge>
          {item.isDoubtful && (
            <Badge
              variant="outline"
              className="border-warning/70 bg-warning/15 text-warning-ink"
            >
              <Flag data-icon="inline-start" />
              Ditandai Ragu
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 tabular-nums">
          <span className="font-mono text-xs text-muted-foreground">
            {item.timeSpentSec} dtk
          </span>
          <Badge
            className={cn(
              item.awardedScore === item.maxQuestionScore
                ? "bg-success text-success-foreground"
                : item.awardedScore > 0
                  ? "bg-warning text-warning-foreground"
                  : "bg-destructive text-destructive-foreground"
            )}
          >
            Skor +{item.awardedScore} / {item.maxQuestionScore}
          </Badge>
        </div>
      </div>

      <CopyProtectedContent className="flex flex-col gap-3">
        <QuestionStimulus
          questionText={item.questionText}
          imageUrl={item.imageUrl}
          compact
          altText={`Ilustrasi soal nomor ${item.questionNumber}`}
        />

        <div className="grid gap-2">
          {item.options.map((opt) => {
            const isPicked = item.selectedOption === opt.key;
            const isMaxPoint =
              item.category === "TKP" ? opt.scoreWeight === 5 : opt.isCorrect;

            return (
              <div
                key={opt.key}
                className={cn(
                  "flex flex-col gap-1 rounded-lg border px-3 py-2 text-sm",
                  isMaxPoint && "border-success bg-success/10",
                  isPicked &&
                    !isMaxPoint &&
                    "border-destructive/60 bg-destructive/10"
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full border bg-background font-mono text-xs font-semibold leading-none">
                      {opt.key}
                    </span>
                    <span className="leading-6">
                      <MathText text={opt.text} />
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {isPicked && <Badge variant="outline">Jawaban Anda</Badge>}
                    {item.category === "TKP" ? (
                      <Badge
                        variant={opt.scoreWeight === 5 ? "default" : "secondary"}
                        className="tabular-nums"
                      >
                        Bobot {opt.scoreWeight}
                      </Badge>
                    ) : isMaxPoint ? (
                      <CheckCircle2 className="size-4 text-success" />
                    ) : isPicked ? (
                      <XCircle className="size-4 text-destructive" />
                    ) : null}
                  </div>
                </div>

                {opt.rationale &&
                  (item.category === "TKP" ||
                    (!opt.rationale.startsWith("Benar (+5):") &&
                      !opt.rationale.startsWith("Salah (0):"))) && (
                    <p className="pl-8 text-xs leading-relaxed text-muted-foreground">
                      {opt.rationale}
                    </p>
                  )}
              </div>
            );
          })}
        </div>

        <Separator />

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted/40 p-3">
          <div className="flex-1 text-xs leading-relaxed text-muted-foreground">
            <span className="font-semibold text-foreground">Pembahasan: </span>
            <MarkdownContent markdown={item.explanationMarkdown} />
          </div>

          <Button
            asChild
            variant="outline"
            size="sm"
            className="min-h-9 shrink-0"
          >
            <Link to={`/materi/${item.topicSlug}`}>
              <BookOpen data-icon="inline-start" />
              Buka Materi Bab Ini
            </Link>
          </Button>
        </div>
      </CopyProtectedContent>
    </div>
  );
}
