import type { SanitizedQuestion } from "@/types/api";
import type { OptionKey, QuestionRecord } from "@/types/domain";

export const OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D", "E"];

export interface ClientRuntimeEnv {
  BASE_URL?: string;
  PROD?: boolean;
  VITE_ADMIN_WHATSAPP?: string;
  VITE_ALLOW_PAYMENT_SIMULATION?: string;
}

/** Mengakses variabel runtime Vite secara aman di client maupun lingkungan Node/test. */
export function getClientRuntimeEnv(): ClientRuntimeEnv {
  return (import.meta as { env?: ClientRuntimeEnv }).env ?? {};
}

/** Menyelaraskan path aset statis `public/` terhadap `import.meta.env.BASE_URL` (mis. `/` atau `/sahabat-cpns/`). */
export function resolvePublicUrl(assetPath: string): string {
  if (/^(?:[a-z]+:)?\/\//i.test(assetPath) || assetPath.startsWith("data:")) {
    return assetPath;
  }
  const rawBase = getClientRuntimeEnv().BASE_URL ?? "/";
  const normalizedBase = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
  const cleanPath = assetPath.replace(/^\/+/, "");
  return cleanPath ? `${normalizedBase}${cleanPath}` : normalizedBase;
}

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
