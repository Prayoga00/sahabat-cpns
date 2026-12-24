import type { SanitizedQuestion } from "@/types/api";
import type { OptionKey, QuestionRecord } from "@/types/domain";

export const OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D", "E"];

/** Memformat detik menjadi string jam digital HH:MM:SS. */
export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, "0")).join(":");
}

/**
 * Mengonversi soal bank lengkap menjadi `SanitizedQuestion[]` (Zero Key Exposure)
 * sehingga kunci jawaban, bobot TKP, dan pembahasan tidak dikirim selama sesi aktif.
 */
export function sanitizeQuestions(
  orderedQuestions: Array<{ questionNumber: number; question: QuestionRecord }>
): SanitizedQuestion[] {
  return orderedQuestions.map(({ questionNumber, question }) => ({
    id: question.id,
    questionNumber,
    category: question.category,
    topicSlug: question.topicSlug,
    topicName: question.topicName,
    subTopicTag: question.subTopicTag,
    questionText: question.questionText,
    imageUrl: question.imageUrl ?? null,
    options: question.options.map((opt) => ({
      key: opt.optionKey,
      text: opt.optionText,
      imageUrl: opt.imageUrl ?? null,
    })),
  }));
}
