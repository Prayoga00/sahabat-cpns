import { MarkdownContent } from "@/app/components/MarkdownContent";
import { resolvePublicUrl } from "@/app/lib/exam-helpers";
import { cn } from "@/lib/utils";

interface QuestionStimulusProps {
  questionText: string;
  imageUrl?: string | null;
  altText?: string;
  className?: string;
  compact?: boolean;
}

/**
 * Menampilkan naskah soal (dukungan tabel GFM, daftar, & rumus KaTeX)
 * beserta gambar/diagram pendukung dalam kanvas putih berbingkai agar tetap kontras
 * baik di mode terang maupun mode gelap.
 */
export function QuestionStimulus({
  questionText,
  imageUrl,
  altText = "Ilustrasi atau diagram soal SKD",
  className,
  compact = false,
}: QuestionStimulusProps) {
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <MarkdownContent
        markdown={questionText}
        className={cn(
          "[&_p]:font-medium [&_p]:text-foreground",
          compact ? "[&_p]:text-sm" : "[&_p]:text-base"
        )}
      />

      {imageUrl && (
        <figure className="overflow-hidden rounded-xl border border-border/80 bg-white p-3 shadow-2xs sm:p-4">
          <img
            src={resolvePublicUrl(imageUrl)}
            alt={altText}
            width={640}
            height={320}
            loading="lazy"
            decoding="async"
            draggable={false}
            className={cn(
              "mx-auto h-auto w-auto max-w-full rounded-md object-contain",
              compact ? "max-h-72" : "max-h-96"
            )}
          />
        </figure>
      )}
    </div>
  );
}
