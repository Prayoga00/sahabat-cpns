import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  CheckCircle2,
  Copy,
  MessageCircle,
  QrCode,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  BILLING_BY_CODE,
  confirmPaymentWebhook,
  createTransaction,
} from "@/app/lib/api-client";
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
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import type {
  CreateTransactionResponse,
  PaymentWebhookResponse,
} from "@/types/api";
import type { PackageBillingCode } from "@/types/domain";

export interface CheckoutDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  packageCode: PackageBillingCode;
  targetPackageId?: string;
  onActivated?: (response: PaymentWebhookResponse) => void;
}

function legacyCopyText(text: string): boolean {
  const prevFocus = document.activeElement as HTMLElement | null;
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.cssText = "position:fixed;inset-block-start:0;opacity:0";
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
    prevFocus?.focus?.({ preventScroll: true });
  }
}

export function CheckoutDialog({
  open,
  onOpenChange,
  packageCode,
  targetPackageId,
  onActivated,
}: CheckoutDialogProps) {
  const queryClient = useQueryClient();
  const spec = BILLING_BY_CODE.get(packageCode);
  const [paymentMethod, setPaymentMethod] = useState<
    "qris_static_sim" | "manual_qris_wa"
  >("qris_static_sim");
  const [invoice, setInvoice] = useState<CreateTransactionResponse | null>(null);
  const [paidResult, setPaidResult] = useState<PaymentWebhookResponse | null>(
    null
  );
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle"
  );
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      setInvoice(null);
      setPaidResult(null);
      setCopyState("idle");
    }
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, [open, packageCode]);

  const createMutation = useMutation({
    mutationFn: () =>
      createTransaction({
        packageCode,
        paymentMethod,
        targetPackageId,
      }),
    onSuccess: (res) => {
      setInvoice(res);
      toast.info("Invoice pembayaran QRIS dibuat", {
        description: `Order ID ${res.transaction.orderId}`,
      });
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Gagal membuat invoice transaksi"
      );
    },
  });

  const confirmMutation = useMutation({
    mutationFn: async () => {
      if (!invoice) throw new Error("Invoice belum dibuat");
      return confirmPaymentWebhook({
        orderId: invoice.transaction.orderId,
        status: "paid",
        signature: invoice.confirmSignature,
        paymentMethod,
        externalReference: `SIM-QRIS-${invoice.transaction.orderId}`,
      });
    },
    onSuccess: (res) => {
      setPaidResult(res);
      void queryClient.invalidateQueries({ queryKey: ["entitlements"] });
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
      void queryClient.invalidateQueries({ queryKey: ["tryout-packages"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
      toast.success("Pembayaran terkonfirmasi & akses aktif!", {
        description: res.entitlement.hasAllAccess
          ? "Paket Lengkap All-Access kini aktif permanen."
          : `Kuota Try Out Anda sekarang: ${res.entitlement.tryoutQuota} paket.`,
      });
      onActivated?.(res);
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Verifikasi pembayaran gagal"
      );
    },
  });

  const handleCopyOrderId = async () => {
    const value = invoice?.transaction.orderId;
    if (!value) return;
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    try {
      await navigator.clipboard.writeText(value);
      setCopyState("copied");
    } catch {
      const ok = legacyCopyText(value);
      setCopyState(ok ? "copied" : "failed");
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopyState("idle");
    }, 2200);
  };

  if (!spec) return null;

  const waMessage = encodeURIComponent(
    `Halo Admin Sahabat CPNS, saya ingin konfirmasi pembayaran ${spec.name} (${spec.priceDisplay})${
      invoice ? ` dengan Order ID ${invoice.transaction.orderId}` : ""
    }.`
  );
  const waHref = `https://wa.me/6281200002026?text=${waMessage}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] w-full flex-col gap-0 overflow-hidden rounded-2xl border-border/80 bg-card p-0 text-card-foreground shadow-xl sm:max-w-xl [&>[data-slot=dialog-close]]:top-3.5 [&>[data-slot=dialog-close]]:right-3.5">
        <DialogHeader className="shrink-0 border-b border-border/70 bg-primary/5 px-5 py-4 text-left dark:bg-primary/10 sm:px-6">
          <div className="flex flex-wrap items-center gap-2 pr-8">
            <Badge className="rounded-full">
              {spec.grantAllAccess ? (
                <>
                  <Sparkles data-icon="inline-start" />
                  Rekomendasi Utama
                </>
              ) : (
                <>
                  <Wallet data-icon="inline-start" />
                  Checkout Paket Belajar
                </>
              )}
            </Badge>
            <Badge
              variant="outline"
              className="bg-background/90 font-mono text-xs font-bold tabular-nums"
            >
              {spec.priceDisplay}
            </Badge>
          </div>
          <DialogTitle className="mt-1.5 font-heading text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
            {spec.name}
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
            {spec.description}
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6 sm:py-5">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="rounded-xl border border-border/80 bg-muted/40 px-3.5 py-3">
              <span className="text-[11px] font-medium text-muted-foreground">
                Hak Akses Try Out
              </span>
              <div className="mt-1 text-sm font-bold leading-snug text-foreground">
                {spec.packageCountLabel}
              </div>
            </div>
            <div className="rounded-xl border border-border/80 bg-muted/40 px-3.5 py-3">
              <span className="text-[11px] font-medium text-muted-foreground">
                Bonus Drilling
              </span>
              <div className="mt-1 text-sm font-bold leading-snug text-foreground">
                {spec.drillingLabel}
              </div>
            </div>
          </div>

          {paidResult ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-success/40 bg-success/10 p-5 text-center">
              <div className="flex size-12 items-center justify-center rounded-full bg-success text-success-foreground">
                <CheckCircle2 className="size-6" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="font-heading text-base font-bold text-foreground">
                  Pembayaran Berhasil Dikonfirmasi
                </h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Pesanan{" "}
                  <span className="font-mono font-semibold text-foreground">
                    {paidResult.transaction.orderId}
                  </span>{" "}
                  telah lunas. Hak akses paket belajar Anda langsung aktif
                  otomatis.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <Badge variant="secondary" className="tabular-nums">
                  {paidResult.entitlement.hasAllAccess
                    ? "All-Access Aktif"
                    : `Kuota TO: ${paidResult.entitlement.tryoutQuota}`}
                </Badge>
                <Badge variant="secondary" className="tabular-nums">
                  {paidResult.entitlement.hasAllAccess ||
                  paidResult.entitlement.hasUnlimitedDrilling
                    ? "Drilling Sepuasnya"
                    : `Kuota Drilling: ${paidResult.entitlement.drillingQuota}`}
                </Badge>
              </div>
            </div>
          ) : !invoice ? (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Pilih Metode Pembayaran
                </span>
                <span className="text-xs font-semibold text-foreground tabular-nums">
                  Total: {spec.priceDisplay}
                </span>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod("qris_static_sim")}
                  aria-pressed={paymentMethod === "qris_static_sim"}
                  className={`flex min-h-24 flex-col justify-between gap-2 rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    paymentMethod === "qris_static_sim"
                      ? "border-primary bg-primary/[0.06] ring-1 ring-inset ring-primary"
                      : "border-border/80 bg-card hover:bg-muted/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-bold text-foreground">
                      <QrCode className="size-4 shrink-0 text-primary" aria-hidden="true" />
                      QRIS Instan
                    </span>
                    {paymentMethod === "qris_static_sim" && (
                      <Badge className="h-5 px-2 text-[10px]">Dipilih</Badge>
                    )}
                  </div>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    Scan lewat GoPay, OVO, DANA, ShopeePay, atau Mobile Banking.
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod("manual_qris_wa")}
                  aria-pressed={paymentMethod === "manual_qris_wa"}
                  className={`flex min-h-24 flex-col justify-between gap-2 rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    paymentMethod === "manual_qris_wa"
                      ? "border-primary bg-primary/[0.06] ring-1 ring-inset ring-primary"
                      : "border-border/80 bg-card hover:bg-muted/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-bold text-foreground">
                      <MessageCircle
                        className="size-4 shrink-0 text-success"
                        aria-hidden="true"
                      />
                      QRIS + WA Admin
                    </span>
                    {paymentMethod === "manual_qris_wa" && (
                      <Badge className="h-5 px-2 text-[10px]">Dipilih</Badge>
                    )}
                  </div>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    Tanpa biaya tambahan &amp; konfirmasi bukti transfer via
                    WhatsApp admin.
                  </span>
                </button>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-border/70 bg-muted/25 px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">
                <ShieldCheck
                  className="mt-0.5 size-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>
                  Akses paket belajar langsung aktif otomatis setelah pembayaran
                  berhasil diverifikasi.
                </span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4 rounded-2xl border border-border/80 bg-muted/25 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Nomor Pesanan (Order ID)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span
                      id="checkout-order-id"
                      className="font-mono text-sm font-bold text-foreground"
                    >
                      {invoice.transaction.orderId}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Salin Order ID"
                      onClick={handleCopyOrderId}
                    >
                      {copyState === "copied" ? <Check /> : <Copy />}
                    </Button>
                    <span
                      role="status"
                      aria-live="polite"
                      className={`text-xs font-medium text-primary transition-opacity duration-150 ${
                        copyState === "idle" ? "opacity-0" : "opacity-100"
                      }`}
                    >
                      {copyState === "copied"
                        ? "Tersalin"
                        : copyState === "failed"
                          ? "Gagal salin"
                          : ""}
                    </span>
                  </div>
                </div>
                <Badge variant="outline" className="font-mono uppercase">
                  {invoice.transaction.status}
                </Badge>
              </div>

              <Separator />

              <div className="flex flex-col items-center gap-2.5">
                <div className="rounded-2xl border bg-white p-3 shadow-xs">
                  <img
                    src={invoice.qrCodeDataUrl}
                    alt={`Kode QRIS untuk pesanan ${invoice.transaction.orderId}`}
                    className="size-48 object-contain"
                  />
                </div>
                <p className="text-center text-xs text-muted-foreground">
                  Nominal tagihan:{" "}
                  <strong className="font-mono text-foreground tabular-nums">
                    {spec.priceDisplay}
                  </strong>{" "}
                  · Pindai QRIS atau selesaikan verifikasi pembayaran di bawah.
                </p>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="mx-0 mb-0 shrink-0 flex-wrap gap-3 rounded-b-2xl border-t border-border/70 bg-muted/35 p-5 sm:px-6 sm:py-5">
          {paidResult ? (
            <Button
              type="button"
              size="lg"
              className="w-full rounded-xl px-6 font-bold sm:ml-auto sm:w-auto"
              onClick={() => onOpenChange(false)}
            >
              Selesai &amp; Mulai Belajar
            </Button>
          ) : !invoice ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="w-full rounded-xl bg-card px-5 font-semibold sm:w-auto"
                onClick={() => onOpenChange(false)}
              >
                Batal
              </Button>
              <Button
                type="button"
                size="lg"
                disabled={createMutation.isPending}
                className="w-full rounded-xl px-5 font-bold sm:w-auto"
                onClick={() => createMutation.mutate()}
              >
                {createMutation.isPending ? (
                  <>
                    <Spinner data-icon="inline-start" />
                    Membuat Invoice...
                  </>
                ) : (
                  <>
                    <QrCode data-icon="inline-start" />
                    Lanjut ke Pembayaran QRIS
                  </>
                )}
              </Button>
            </>
          ) : (
            <div className="flex w-full flex-col-reverse flex-wrap gap-3 sm:flex-row sm:items-center sm:justify-between">
              <Button
                asChild
                type="button"
                variant="outline"
                size="lg"
                className="w-full rounded-xl bg-card px-5 font-semibold sm:w-auto"
              >
                <a href={waHref} target="_blank" rel="noopener noreferrer">
                  <MessageCircle data-icon="inline-start" />
                  Konfirmasi WA
                </a>
              </Button>
              <Button
                type="button"
                size="lg"
                disabled={confirmMutation.isPending}
                className="w-full rounded-xl px-5 font-bold sm:w-auto"
                onClick={() => confirmMutation.mutate()}
              >
                {confirmMutation.isPending ? (
                  <>
                    <Spinner data-icon="inline-start" />
                    Memverifikasi...
                  </>
                ) : (
                  <>
                    <CheckCircle2 data-icon="inline-start" />
                    Konfirmasi Lunas (QRIS)
                  </>
                )}
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
