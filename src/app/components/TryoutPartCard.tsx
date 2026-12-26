import {
  ArrowRight,
  Clock,
  FileCheck2,
  Play,
  RotateCcw,
  Timer,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { TryoutBriefingDialog } from "@/app/components/TryoutBriefingDialog";
import {
  getBundleSeriesLabel,
  getTryoutModeLabel,
  type LocalAttemptSummary,
} from "@/app/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { ExamPackageRecord } from "@/types/domain";

interface TryoutPartCardProps {
  pkg: ExamPackageRecord;
  inProgress?: LocalAttemptSummary;
  lastDone?: LocalAttemptSummary;
  durationMinutes: number;
  compact?: boolean;
}

export function TryoutPartCard({
  pkg,
  inProgress,
  lastDone,
  durationMinutes,
  compact = false,
}: TryoutPartCardProps) {
  const navigate = useNavigate();
  const [briefingOpen, setBriefingOpen] = useState(false);

  const headerSurfaceClass =
    pkg.bundleId === "BUNDLING_3"
      ? "bg-success text-success-foreground"
      : pkg.bundleId === "BUNDLING_12"
        ? "bg-warning text-warning-foreground"
        : "bg-primary text-primary-foreground";

  const seriesBadgeText = pkg.bundleId
    ? getBundleSeriesLabel(pkg.bundleId)
    : getTryoutModeLabel(pkg.mode);

  return (
    <Card className="flex min-w-0 flex-col gap-0 overflow-hidden rounded-2xl p-0 shadow-sm">
      <div
        className={cn(
          "flex flex-col gap-2",
          compact ? "p-4" : "p-5",
          headerSurfaceClass
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge className="bg-background/20 font-semibold text-inherit hover:bg-background/25">
            {pkg.partNumber ? `Part ${pkg.partNumber}` : seriesBadgeText}
          </Badge>
          <span className="font-mono text-xs opacity-90">{pkg.code}</span>
        </div>

        <CardTitle
          className={cn(
            "mt-0.5 font-bold leading-snug text-inherit",
            compact ? "text-base" : "text-lg sm:text-xl"
          )}
        >
          {pkg.title}
        </CardTitle>

        {!compact && (
          <p className="line-clamp-2 text-xs leading-relaxed opacity-90">
            {pkg.description}
          </p>
        )}
      </div>

      <CardContent
        className={cn("flex flex-1 flex-col gap-3", compact ? "p-4" : "p-5")}
      >
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border bg-muted/35 p-2">
            <div className="text-[11px] text-muted-foreground">TWK</div>
            <div className="font-heading text-sm font-semibold tabular-nums sm:text-base">
              {pkg.twkCount} soal
            </div>
          </div>
          <div className="rounded-xl border bg-muted/35 p-2">
            <div className="text-[11px] text-muted-foreground">TIU</div>
            <div className="font-heading text-sm font-semibold tabular-nums sm:text-base">
              {pkg.tiuCount} soal
            </div>
          </div>
          <div className="rounded-xl border bg-muted/35 p-2">
            <div className="text-[11px] text-muted-foreground">TKP</div>
            <div className="font-heading text-sm font-semibold tabular-nums sm:text-base">
              {pkg.tkpCount} soal
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl border bg-muted/35 px-3 py-2 text-xs text-muted-foreground tabular-nums">
          <span className="flex items-center gap-1.5">
            <Clock className="size-3.5 text-primary" />
            Durasi:{" "}
            <strong className="text-foreground">{durationMinutes} menit</strong>
          </span>
          <span>Target 54,5 dtk/soal</span>
        </div>

        {lastDone ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border bg-card px-3 py-2 text-xs tabular-nums">
            <span className="text-muted-foreground">Skor Terakhir</span>
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold text-foreground">
                {lastDone.totalScore} / 550
              </span>
              <Badge
                className={cn(
                  "text-[11px]",
                  lastDone.isPassedPg
                    ? "bg-success text-success-foreground"
                    : "bg-destructive text-destructive-foreground"
                )}
              >
                {lastDone.isPassedPg ? "Lulus PG" : "Belum PG"}
              </Badge>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed bg-muted/25 px-3 py-2 text-xs text-muted-foreground">
            <span>Status</span>
            <span className="font-medium text-foreground">
              Siap Dikerjakan · 110 Soal
            </span>
          </div>
        )}
      </CardContent>

      <CardFooter className="mt-auto flex items-center gap-2.5 border-t bg-muted/30 p-4 sm:p-5">
        {inProgress ? (
          <Button
            type="button"
            className="min-h-10 flex-1 rounded-xl font-bold"
            onClick={() => setBriefingOpen(true)}
          >
            <Play data-icon="inline-start" />
            Lanjutkan Sesi
          </Button>
        ) : (
          <Button
            type="button"
            className={cn(
              "min-h-10 flex-1 rounded-xl font-bold",
              pkg.bundleId === "BUNDLING_3" &&
                "bg-success text-success-foreground hover:bg-success/90"
            )}
            onClick={() => setBriefingOpen(true)}
          >
            {lastDone ? (
              <RotateCcw data-icon="inline-start" />
            ) : (
              <Timer data-icon="inline-start" />
            )}
            {lastDone ? "Ulangi Simulasi" : "Mulai Simulasi CAT"}
            <ArrowRight data-icon="inline-end" />
          </Button>
        )}

        {lastDone && (
          <Button
            asChild
            variant="outline"
            size="icon"
            className="size-10 shrink-0 rounded-xl bg-card"
            aria-label={`Lihat hasil & pembahasan ${pkg.title}`}
          >
            <Link to={`/tryout/hasil/${pkg.id}/${lastDone.id}`}>
              <FileCheck2 />
            </Link>
          </Button>
        )}
      </CardFooter>

      <TryoutBriefingDialog
        open={briefingOpen}
        onOpenChange={setBriefingOpen}
        packageInfo={{
          id: pkg.id,
          code: pkg.code,
          title: pkg.title,
          totalQuestions: pkg.totalQuestions,
          twkCount: pkg.twkCount,
          tiuCount: pkg.tiuCount,
          tkpCount: pkg.tkpCount,
        }}
        durationMinutes={durationMinutes}
        modeLabel={inProgress ? "Lanjutkan" : lastDone ? "Ulangi" : "Mulai"}
        onConfirm={() =>
          navigate(`/tryout/${pkg.id}`, {
            state: { confirmedBriefing: true },
          })
        }
      />
    </Card>
  );
}
