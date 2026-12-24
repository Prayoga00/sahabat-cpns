import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Clock,
  FileCheck2,
  Keyboard,
  PenLine,
  Play,
  ShieldCheck,
  VolumeX,
  Wifi,
} from "lucide-react";
import { fetchProfile, fetchRegulations } from "@/app/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const BRIEFED_STORAGE_PREFIX = "sahabat_cpns_briefed_";

function markTryoutBriefed(packageId: string) {
  try {
    window.sessionStorage.setItem(`${BRIEFED_STORAGE_PREFIX}${packageId}`, "1");
  } catch {
    // Abaikan jika sessionStorage tidak tersedia
  }
}

export function hasTryoutBriefed(packageId: string): boolean {
  try {
    return (
      window.sessionStorage.getItem(`${BRIEFED_STORAGE_PREFIX}${packageId}`) ===
      "1"
    );
  } catch {
    return false;
  }
}

export function clearTryoutBriefed(packageId: string) {
  try {
    window.sessionStorage.removeItem(`${BRIEFED_STORAGE_PREFIX}${packageId}`);
  } catch {
    // Abaikan jika sessionStorage tidak tersedia
  }
}

export interface TryoutBriefingPackageInfo {
  id: string;
  code?: string;
  title: string;
  totalQuestions?: number;
  twkCount?: number;
  tiuCount?: number;
  tkpCount?: number;
}

export interface TryoutBriefingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  packageInfo: TryoutBriefingPackageInfo | null;
  durationMinutes?: number;
  trackLabel?: string;
  modeLabel?: "Lanjutkan" | "Ulangi" | "Mulai";
  onConfirm: () => void;
  onCancel?: () => void;
}

export function TryoutBriefingDialog({
  open,
  onOpenChange,
  packageInfo,
  durationMinutes,
  trackLabel,
  modeLabel = "Mulai",
  onConfirm,
  onCancel,
}: TryoutBriefingDialogProps) {
  const needsTrackFallback = open && (!trackLabel || durationMinutes === undefined);

  const { data: profile } = useQuery({
    queryKey: ["profile"],
    queryFn: fetchProfile,
    enabled: needsTrackFallback,
  });

  const { data: regulationsData } = useQuery({
    queryKey: ["regulations"],
    queryFn: fetchRegulations,
    enabled: needsTrackFallback,
  });

  if (!packageInfo) {
    return null;
  }

  const activeReg = regulationsData?.regulations.find(
    (r) => r.track === (profile?.selectedTrack ?? "UMUM")
  );
  const resolvedDuration = durationMinutes ?? activeReg?.durationMinutes ?? 100;
  const resolvedTrackLabel =
    trackLabel ?? activeReg?.label ?? "Jalur Umum (Reguler)";

  const totalQuestions = packageInfo.totalQuestions ?? 110;
  const twkCount = packageInfo.twkCount ?? 30;
  const tiuCount = packageInfo.tiuCount ?? 35;
  const tkpCount = packageInfo.tkpCount ?? 45;
  const secondsPerQuestion =
    totalQuestions > 0
      ? ((resolvedDuration * 60) / totalQuestions).toFixed(1)
      : "0.0";

  const confirmCtaLabel =
    modeLabel === "Lanjutkan"
      ? "Siap, Lanjutkan Simulasi CAT"
      : modeLabel === "Ulangi"
        ? "Siap, Ulangi Simulasi CAT"
        : "Siap, Mulai Simulasi CAT";

  const checklistItems = [
    {
      id: "buram",
      icon: PenLine,
      title: "Kertas Buram & Alat Tulis",
      description: "Siapkan untuk coretan hitungan numerik dan logika TIU.",
    },
    {
      id: "sinyal",
      icon: Wifi,
      title: "Sinyal & Koneksi Bagus",
      description: "Pastikan jaringan stabil agar tidak lag saat sinkronisasi.",
    },
    {
      id: "tempat",
      icon: VolumeX,
      title: "Tempat Tenang & Fokus",
      description: "Kerjakan di ruangan kondusif dan senyapkan notifikasi.",
    },
  ];

  const handleClose = () => {
    onCancel?.();
    onOpenChange(false);
  };

  const handleConfirm = () => {
    markTryoutBriefed(packageInfo.id);
    onOpenChange(false);
    onConfirm();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          onCancel?.();
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        className="flex max-h-[92dvh] w-full flex-col gap-0 overflow-hidden rounded-2xl border-border/80 bg-card p-0 text-card-foreground shadow-xl sm:max-w-lg [&>[data-slot=dialog-close]]:top-3.5 [&>[data-slot=dialog-close]]:right-3.5"
        data-testid="tryout-briefing-dialog"
      >
        <DialogHeader className="shrink-0 border-b border-border/70 bg-primary/5 px-5 py-4 text-left dark:bg-primary/10 sm:px-6">
          <div className="flex flex-wrap items-center gap-1.5 pr-8">
            {packageInfo.code ? (
              <Badge
                variant="outline"
                className="bg-background/80 font-mono text-[11px]"
              >
                {packageInfo.code}
              </Badge>
            ) : null}
            {resolvedTrackLabel ? (
              <Badge variant="secondary" className="text-[11px] font-semibold">
                {resolvedTrackLabel}
              </Badge>
            ) : null}
            {modeLabel !== "Mulai" ? (
              <Badge
                variant="outline"
                className="border-primary/40 bg-primary/10 text-[11px] font-semibold text-primary"
              >
                {modeLabel === "Lanjutkan"
                  ? "Lanjutkan Sesi"
                  : "Ulangi Simulasi"}
              </Badge>
            ) : null}
          </div>

          <DialogTitle className="mt-2 flex items-center gap-2 text-base font-bold tracking-tight text-foreground sm:text-lg">
            <ShieldCheck className="size-4 shrink-0 text-primary sm:size-5" />
            <span>Persiapan Simulasi CAT SKD</span>
          </DialogTitle>
          <DialogDescription className="text-xs leading-snug text-muted-foreground sm:text-sm">
            <span className="font-semibold text-foreground">
              {packageInfo.title}
            </span>
          </DialogDescription>
        </DialogHeader>

        <div
          className="min-h-0 flex-1 space-y-3.5 overflow-x-hidden overflow-y-auto px-5 py-4 sm:px-6 sm:py-5"
          data-testid="tryout-briefing-body"
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-border/80 bg-muted/40 px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <Clock className="size-3.5 shrink-0 text-primary" />
                <span>Waktu Ujian</span>
              </div>
              <div className="mt-1 text-base font-bold tracking-tight tabular-nums text-foreground sm:text-lg">
                {resolvedDuration} Menit
              </div>
              <p className="mt-0.5 text-[11px] leading-tight text-muted-foreground tabular-nums">
                Timer otomatis · ~{secondsPerQuestion} dtk/soal
              </p>
            </div>

            <div className="rounded-xl border border-border/80 bg-muted/40 px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <FileCheck2 className="size-3.5 shrink-0 text-primary" />
                <span>Total Soal</span>
              </div>
              <div className="mt-1 text-base font-bold tracking-tight tabular-nums text-foreground sm:text-lg">
                {totalQuestions} Soal SKD
              </div>
              <p className="mt-0.5 text-[11px] leading-tight text-muted-foreground tabular-nums">
                {twkCount} TWK · {tiuCount} TIU · {tkpCount} TKP
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Persiapan Sebelum Mulai
            </p>
            <ul className="space-y-2">
              {checklistItems.map((item) => {
                const Icon = item.icon;
                return (
                  <li
                    key={item.id}
                    className="flex items-center gap-3 rounded-xl border border-border/60 bg-background/70 px-3.5 py-2.5"
                  >
                    <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Icon className="size-3.5" />
                    </div>
                    <div className="min-w-0 flex-1 text-xs leading-snug">
                      <span className="font-semibold text-foreground">
                        {item.title}:
                      </span>{" "}
                      <span className="text-muted-foreground">
                        {item.description}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="flex items-center gap-2 pt-0.5 text-[11px] leading-snug text-muted-foreground">
            <Keyboard className="size-3.5 shrink-0 text-primary" />
            <span>
              Pintasan CAT: <kbd className="font-mono font-semibold text-foreground">A–E</kbd>{" "}
              jawab, <kbd className="font-mono font-semibold text-foreground">R</kbd>{" "}
              ragu-ragu, <kbd className="font-mono font-semibold text-foreground">←/→</kbd>{" "}
              pindah soal (tersimpan otomatis).
            </span>
          </div>
        </div>

        <DialogFooter className="mx-0 mb-0 shrink-0 gap-2.5 rounded-b-2xl border-t border-border/70 bg-muted/30 px-5 py-4 sm:px-6 sm:py-4">
          <Button
            type="button"
            variant="outline"
            className="min-h-10 rounded-xl px-4 font-semibold"
            onClick={handleClose}
          >
            Nanti Dulu
          </Button>
          <Button
            type="button"
            className="min-h-10 rounded-xl px-5 font-bold"
            data-testid="confirm-tryout-briefing"
            onClick={handleConfirm}
          >
            <Play data-icon="inline-start" />
            {confirmCtaLabel}
            <ArrowRight data-icon="inline-end" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
