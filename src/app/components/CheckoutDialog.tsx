import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  MessageCircle,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wallet,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  BILLING_BY_CODE,
  confirmPaymentWebhook,
  createTransaction,
  fetchEntitlements,
  GOPAY_MERCHANT_QRIS_META,
  GOPAY_MERCHANT_STATIC_QRIS,
} from "@/app/lib/api-client";
import { getActiveScopeUser } from "@/app/lib/auth-scope";
import { getClientRuntimeEnv } from "@/app/lib/exam-helpers";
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

const SUPPORTED_QRIS_APPS = [
  "GoPay",
  "DANA",
  "OVO",
  "ShopeePay",
  "BCA",
  "Mandiri",
  "BNI",
  "BRI",
] as const;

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
  const [qrMode, setQrMode] = useState<"dynamic" | "static">("dynamic");
  const [staticQrDataUrl, setStaticQrDataUrl] = useState<string>("");
  const [invoice, setInvoice] = useState<CreateTransactionResponse | null>(null);
  const [paidResult, setPaidResult] = useState<PaymentWebhookResponse | null>(
    null
  );
  const [liveStatusNotice, setLiveStatusNotice] = useState<string>("");
  const [copiedKey, setCopiedKey] = useState<"orderId" | "amount" | null>(null);
  const [isDownloadingPoster, setIsDownloadingPoster] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      setInvoice(null);
      setPaidResult(null);
      setLiveStatusNotice("");
      setCopiedKey(null);
      setQrMode("dynamic");
    }
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, [open, packageCode]);

  useEffect(() => {
    if (!invoice) {
      setStaticQrDataUrl("");
      return;
    }
    let cancelled = false;
    const payload =
      invoice.staticQrisPayload?.trim() || GOPAY_MERCHANT_STATIC_QRIS;
    void import("qrcode")
      .then((mod) =>
        mod.default.toDataURL(payload, {
          width: 320,
          margin: 2,
          color: { dark: "#0F172A", light: "#FFFFFF" },
        })
      )
      .then((url) => {
        if (!cancelled) setStaticQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setStaticQrDataUrl("");
      });
    return () => {
      cancelled = true;
    };
  }, [invoice]);

  const invalidateUnlockedQueries = () => {
    void queryClient.invalidateQueries({ queryKey: ["entitlements"] });
    void queryClient.invalidateQueries({ queryKey: ["materials"] });
    void queryClient.invalidateQueries({ queryKey: ["tryout-packages"] });
    void queryClient.invalidateQueries({ queryKey: ["analytics"] });
  };

  const createMutation = useMutation({
    mutationFn: () =>
      createTransaction({
        packageCode,
        paymentMethod,
        targetPackageId,
      }),
    onSuccess: (res) => {
      setInvoice(res);
      toast.info("Kode QRIS GoPay Merchant siap", {
        description: `Order ID ${res.transaction.orderId}`,
      });
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Gagal membuat invoice transaksi"
      );
    },
  });

  const checkStatusMutation = useMutation({
    mutationFn: async () => {
      if (!invoice) throw new Error("Invoice belum dibuat");
      return fetchEntitlements();
    },
    onSuccess: (res) => {
      if (!invoice) return;
      const matchedTx = res.transactions.find(
        (t) => t.orderId === invoice.transaction.orderId
      );
      if (matchedTx?.status === "paid") {
        const result: PaymentWebhookResponse = {
          transaction: matchedTx,
          entitlement: res.entitlement,
          newlyPaid: false,
        };
        setPaidResult(result);
        invalidateUnlockedQueries();
        toast.success("Pembayaran sudah terverifikasi!", {
          description: res.entitlement.hasAllAccess
            ? "Paket Lengkap All-Access kini aktif."
            : `Kuota Try Out Anda sekarang: ${res.entitlement.tryoutQuota} paket.`,
        });
        onActivated?.(result);
        return;
      }
      setLiveStatusNotice(
        `Status pesanan ${invoice.transaction.orderId} masih menunggu konfirmasi admin.`
      );
      toast.info("Pembayaran masih menunggu verifikasi", {
        description:
          "Kirim bukti transfer ke WhatsApp Admin dengan Order ID agar paket segera diaktifkan.",
      });
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Gagal memeriksa status pesanan"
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
      invalidateUnlockedQueries();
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

  const copyValue = async (
    value: string,
    key: "orderId" | "amount",
    announcement: string
  ) => {
    if (!value) return;
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setLiveStatusNotice(announcement);
    } catch {
      const ok = legacyCopyText(value);
      setCopiedKey(ok ? key : null);
      setLiveStatusNotice(ok ? announcement : "Gagal menyalin ke papan klip.");
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedKey(null);
    }, 2200);
  };

  if (!spec) return null;

  const merchantName =
    invoice?.merchantName ?? GOPAY_MERCHANT_QRIS_META.merchantName;
  const merchantNmid = invoice?.merchantNmid ?? GOPAY_MERCHANT_QRIS_META.nmid;
  const activeQrPayload =
    qrMode === "static"
      ? (invoice?.staticQrisPayload ?? GOPAY_MERCHANT_STATIC_QRIS)
      : (invoice?.qrisPayload ?? GOPAY_MERCHANT_STATIC_QRIS);
  const activeQrSrc =
    qrMode === "static" && staticQrDataUrl
      ? staticQrDataUrl
      : (invoice?.qrCodeDataUrl ?? "");

  const handleDownloadPoster = async () => {
    if (!invoice || isDownloadingPoster) return;
    setIsDownloadingPoster(true);
    try {
      const QRCodeMod = await import("qrcode");
      const hiResQr = await QRCodeMod.default.toDataURL(activeQrPayload, {
        width: 560,
        margin: 2,
        color: { dark: "#0F172A", light: "#FFFFFF" },
      });

      const img = new Image();
      img.src = hiResQr;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Gagal memuat gambar QR"));
      });

      const canvas = document.createElement("canvas");
      canvas.width = 760;
      canvas.height = 980;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas tidak tersedia");

      // Background kartu putih bersih dengan aksen GoPay cyan di bagian atas
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = "#00AED6";
      ctx.fillRect(0, 0, canvas.width, 132);

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 34px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("GoPay Merchant · QRIS Resmi", canvas.width / 2, 62);
      ctx.font = "500 20px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        `${spec.name} (${spec.priceDisplay})`,
        canvas.width / 2,
        102
      );

      // Judul Merchant & NMID
      ctx.fillStyle = "#0F172A";
      ctx.font = "bold 32px system-ui, -apple-system, sans-serif";
      ctx.fillText(merchantName.toUpperCase(), canvas.width / 2, 194);

      ctx.fillStyle = "#475569";
      ctx.font = "600 20px monospace";
      ctx.fillText(
        `NMID: ${merchantNmid} · ${GOPAY_MERCHANT_QRIS_META.merchantCity}`,
        canvas.width / 2,
        230
      );

      // Gambar QR Code
      const qrSize = 500;
      const qrX = (canvas.width - qrSize) / 2;
      const qrY = 264;
      ctx.strokeStyle = "#E2E8F0";
      ctx.lineWidth = 4;
      ctx.strokeRect(qrX - 16, qrY - 16, qrSize + 32, qrSize + 32);
      ctx.drawImage(img, qrX, qrY, qrSize, qrSize);

      // Ringkasan Tagihan & Order ID
      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(60, 810, canvas.width - 120, 108);
      ctx.strokeStyle = "#CBD5E1";
      ctx.lineWidth = 2;
      ctx.strokeRect(60, 810, canvas.width - 120, 108);

      ctx.fillStyle = "#0F172A";
      ctx.font = "bold 28px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        `Total Pembayaran: ${spec.priceDisplay}`,
        canvas.width / 2,
        854
      );
      ctx.fillStyle = "#475569";
      ctx.font = "600 20px monospace";
      ctx.fillText(
        `Order ID: ${invoice.transaction.orderId}`,
        canvas.width / 2,
        894
      );

      ctx.fillStyle = "#64748B";
      ctx.font = "500 18px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        "Scan atau unggah ke GoPay, DANA, OVO, ShopeePay, BCA, Mandiri, BNI, BRI",
        canvas.width / 2,
        952
      );

      const pngUrl = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.href = pngUrl;
      link.download = `qris-sahabat-cpns-${invoice.transaction.orderId}.png`;
      link.click();
      setLiveStatusNotice("Poster QRIS GoPay Merchant berhasil diunduh.");
      toast.success("Gambar QRIS berhasil diunduh", {
        description:
          "Unggah dari galeri lewat aplikasi GoPay, DANA, atau mobile banking.",
      });
    } catch {
      toast.error("Gagal mengunduh poster QRIS");
    } finally {
      setIsDownloadingPoster(false);
    }
  };

  const runtimeEnv = getClientRuntimeEnv();
  const allowSimulation = Boolean(
    invoice?.confirmSignature &&
      invoice?.simulatedGateway &&
      (!runtimeEnv.PROD ||
        runtimeEnv.VITE_ALLOW_PAYMENT_SIMULATION === "true")
  );

  const actorEmail = getActiveScopeUser()?.email;
  const adminWhatsapp =
    runtimeEnv.VITE_ADMIN_WHATSAPP?.replace(/[^\d]/g, "") ||
    "6281200002026";
  const waMessage = encodeURIComponent(
    `Halo Admin Sahabat CPNS, saya sudah melakukan pembayaran QRIS GoPay Merchant (${merchantName} · ${merchantNmid}):\n` +
      `• Paket: ${spec.name}\n` +
      `• Nominal: ${spec.priceDisplay}\n` +
      (invoice ? `• Order ID: ${invoice.transaction.orderId}\n` : "") +
      (actorEmail ? `• Email Akun: ${actorEmail}\n` : "") +
      `Mohon bantu aktivasi akses paket saya. Terima kasih.`
  );
  const waHref = `https://wa.me/${adminWhatsapp}?text=${waMessage}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] w-full flex-col gap-0 overflow-hidden rounded-2xl border-border/80 bg-card p-0 text-card-foreground shadow-xl sm:max-w-xl [&>[data-slot=dialog-close]]:top-3.5 [&>[data-slot=dialog-close]]:right-3.5">
        <DialogHeader className="shrink-0 border-b border-border/70 bg-primary/5 px-5 py-4 text-left dark:bg-primary/10 sm:px-6">
          <div className="flex flex-wrap items-center gap-2 pr-8">
            <Badge className="rounded-full">
              {spec.grantAllAccess ? (
                <>
                  <Sparkles data-icon="inline-start" aria-hidden="true" />
                  Rekomendasi Utama
                </>
              ) : (
                <>
                  <Wallet data-icon="inline-start" aria-hidden="true" />
                  Checkout QRIS GoPay
                </>
              )}
            </Badge>
            <Badge
              variant="outline"
              className="bg-background/90 font-mono text-xs font-bold tabular-nums"
            >
              {spec.priceDisplay}
            </Badge>
            <Badge
              variant="secondary"
              className="hidden font-mono text-[11px] sm:inline-flex"
            >
              NMID {merchantNmid}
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
          {/* Ringkasan Hak Akses Paket */}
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
                  telah lunas. Hak akses paket belajar Anda langsung aktif.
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
            <div className="flex flex-col gap-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Pilih Jalur Pembayaran QRIS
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
                  className={`flex min-h-24 cursor-pointer flex-col justify-between gap-2 rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    paymentMethod === "qris_static_sim"
                      ? "border-primary bg-primary/[0.06] ring-1 ring-inset ring-primary"
                      : "border-border/80 bg-card hover:bg-muted/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-bold text-foreground">
                      <QrCode
                        className="size-4 shrink-0 text-sky-600 dark:text-sky-400"
                        aria-hidden="true"
                      />
                      QRIS GoPay Merchant
                    </span>
                    {paymentMethod === "qris_static_sim" && (
                      <Badge className="h-5 px-2 text-[10px]">Dipilih</Badge>
                    )}
                  </div>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    Pindai langsung lewat GoPay, DANA, OVO, ShopeePay, BCA,
                    Mandiri, BNI, atau BRI.
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod("manual_qris_wa")}
                  aria-pressed={paymentMethod === "manual_qris_wa"}
                  className={`flex min-h-24 cursor-pointer flex-col justify-between gap-2 rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    paymentMethod === "manual_qris_wa"
                      ? "border-primary bg-primary/[0.06] ring-1 ring-inset ring-primary"
                      : "border-border/80 bg-card hover:bg-muted/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-bold text-foreground">
                      <MessageCircle
                        className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                      QRIS + Verifikasi WA
                    </span>
                    {paymentMethod === "manual_qris_wa" && (
                      <Badge className="h-5 px-2 text-[10px]">Dipilih</Badge>
                    )}
                  </div>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    Bebas biaya admin &amp; langsung lampirkan bukti bayar ke
                    WhatsApp Admin.
                  </span>
                </button>
              </div>

              {/* Trust Strip Merchant */}
              <div className="flex flex-col gap-2 rounded-xl border border-sky-500/25 bg-sky-50/70 px-3.5 py-3 text-xs dark:border-sky-500/20 dark:bg-sky-950/30">
                <div className="flex items-center gap-2 font-semibold text-sky-900 dark:text-sky-200">
                  <ShieldCheck className="size-4 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                  <span>
                    Merchant Resmi: {merchantName} · NMID {merchantNmid}
                  </span>
                </div>
                <p className="leading-relaxed text-sky-900/80 dark:text-sky-200/80">
                  Tanpa biaya admin tambahan. Setelah transfer selesai, kirim
                  Order ID melalui WhatsApp untuk aktivasi akun Anda.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {/* GoPay Merchant × QRIS Authentic Showcase Card */}
              <div className="overflow-hidden rounded-2xl border border-sky-500/35 bg-white text-slate-900 shadow-sm dark:border-sky-400/30">
                {/* Merchant Header Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-[#00AED6] to-[#008BB9] px-4 py-3 text-white">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-1 text-xs font-extrabold tracking-wide backdrop-blur-xs">
                      <Wallet className="size-3.5" aria-hidden="true" />
                      gopay merchant
                    </span>
                    <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-black tracking-wider text-slate-900">
                      QRIS
                    </span>
                  </div>
                  <div className="text-right text-[11px] leading-tight">
                    <div className="font-bold tracking-wide uppercase">
                      {merchantName}
                    </div>
                    <div className="font-mono text-white/90 tabular-nums">
                      NMID: {merchantNmid}
                    </div>
                  </div>
                </div>

                {/* QR Body (always light white surface for optimal mobile camera contrast) */}
                <div className="flex flex-col items-center gap-3.5 p-4 sm:p-5">
                  {/* Switcher Mode QRIS: Nominal Otomatis vs QRIS Statis Asli */}
                  <div
                    role="group"
                    aria-label="Pilih mode tampilan kode QRIS"
                    className="inline-flex w-full max-w-sm flex-wrap items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1"
                  >
                    <button
                      type="button"
                      onClick={() => setQrMode("dynamic")}
                      aria-pressed={qrMode === "dynamic"}
                      className={`min-h-8 flex-1 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
                        qrMode === "dynamic"
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Nominal Otomatis
                    </button>
                    <button
                      type="button"
                      onClick={() => setQrMode("static")}
                      aria-pressed={qrMode === "static"}
                      className={`min-h-8 flex-1 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
                        qrMode === "static"
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      QRIS Statis Asli
                    </button>
                  </div>

                  {/* Crisp Framed QR Code */}
                  <div className="relative rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1.5 left-1.5 size-3.5 rounded-tl-md border-t-2 border-l-2 border-[#00AED6]"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1.5 right-1.5 size-3.5 rounded-tr-md border-t-2 border-r-2 border-[#00AED6]"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-1.5 left-1.5 size-3.5 rounded-bl-md border-b-2 border-l-2 border-[#00AED6]"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute right-1.5 bottom-1.5 size-3.5 rounded-br-md border-r-2 border-b-2 border-[#00AED6]"
                    />
                    {activeQrSrc ? (
                      <img
                        src={activeQrSrc}
                        alt={`Kode QRIS GoPay Merchant ${merchantName} untuk pesanan ${invoice.transaction.orderId}`}
                        width={208}
                        height={208}
                        className="size-48 object-contain sm:size-52"
                      />
                    ) : (
                      <div className="flex size-48 items-center justify-center sm:size-52">
                        <Spinner />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isDownloadingPoster}
                      onClick={handleDownloadPoster}
                      className="min-h-9 cursor-pointer rounded-lg border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <Download data-icon="inline-start" aria-hidden="true" />
                      {isDownloadingPoster ? "Menyiapkan PNG..." : "Unduh Poster QRIS"}
                    </Button>
                    <span className="text-[11px] font-medium text-slate-500">
                      {qrMode === "dynamic"
                        ? `Nominal ${spec.priceDisplay} terisi otomatis`
                        : "Masukkan nominal manual saat scan"}
                    </span>
                  </div>

                  {/* Supported Wallets & Banks */}
                  <div className="flex w-full flex-col items-center gap-1.5 border-t border-slate-200 pt-3">
                    <span className="text-[11px] font-medium text-slate-500">
                      Mendukung pembayaran dari seluruh aplikasi QRIS
                    </span>
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      {SUPPORTED_QRIS_APPS.map((app) => (
                        <span
                          key={app}
                          className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold text-slate-700"
                        >
                          {app}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Detail Tagihan & Order ID (Salin Cepat) */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-border/80 bg-muted/30 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <span className="block text-[11px] font-medium text-muted-foreground">
                      Total Tagihan
                    </span>
                    <span className="font-heading text-base font-extrabold text-foreground tabular-nums">
                      {spec.priceDisplay}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      copyValue(
                        String(spec.amount),
                        "amount",
                        `Nominal ${spec.amount} disalin.`
                      )
                    }
                    aria-label={`Salin nominal ${spec.amount}`}
                    className="h-8 shrink-0 cursor-pointer gap-1 rounded-lg bg-card px-2.5 text-xs font-semibold"
                  >
                    {copiedKey === "amount" ? (
                      <Check className="size-3.5 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="size-3.5" aria-hidden="true" />
                    )}
                    Salin
                  </Button>
                </div>

                <div className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-border/80 bg-muted/30 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-medium text-muted-foreground">
                        Order ID
                      </span>
                      <Badge
                        variant="outline"
                        className="h-4 px-1.5 font-mono text-[9px] uppercase"
                      >
                        {invoice.transaction.status}
                      </Badge>
                    </div>
                    <span
                      id="checkout-order-id"
                      className="block truncate font-mono text-xs font-bold text-foreground sm:text-sm"
                    >
                      {invoice.transaction.orderId}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      copyValue(
                        invoice.transaction.orderId,
                        "orderId",
                        `Order ID ${invoice.transaction.orderId} disalin.`
                      )
                    }
                    aria-label="Salin Order ID"
                    className="h-8 shrink-0 cursor-pointer gap-1 rounded-lg bg-card px-2.5 text-xs font-semibold"
                  >
                    {copiedKey === "orderId" ? (
                      <Check className="size-3.5 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="size-3.5" aria-hidden="true" />
                    )}
                    Salin
                  </Button>
                </div>
              </div>

              {/* Single Accessible Live Region for Copy / Status Check */}
              <div
                role="status"
                aria-live="polite"
                aria-atomic="true"
                className={
                  liveStatusNotice
                    ? "rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-xs font-medium text-foreground"
                    : "sr-only"
                }
              >
                {liveStatusNotice}
              </div>

              <Separator />

              {/* Panduan Pembayaran Singkat */}
              <div className="flex items-start gap-2.5 rounded-xl border border-border/70 bg-muted/20 px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">
                <Smartphone
                  className="mt-0.5 size-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <ol className="list-decimal space-y-1 pl-4">
                  <li>
                    Buka aplikasi <strong className="text-foreground">GoPay</strong>,{" "}
                    e-wallet, atau m-banking Anda lalu pindai QRIS{" "}
                    <strong className="text-foreground">{merchantName}</strong>.
                  </li>
                  <li>
                    Pastikan nominal tepat{" "}
                    <strong className="font-mono text-foreground tabular-nums">
                      {spec.priceDisplay}
                    </strong>{" "}
                    (bila scan ditolak, alihkan ke tab <em>QRIS Statis Asli</em>{" "}
                    atau unduh gambar QRIS lalu unggah dari galeri).
                  </li>
                  <li>
                    Setelah bayar, kirim bukti transfer lewat tombol{" "}
                    <strong className="text-foreground">Konfirmasi WA</strong> lalu
                    klik <strong className="text-foreground">Cek Status</strong>.
                  </li>
                </ol>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="mx-0 mb-0 shrink-0 flex-wrap gap-3 rounded-b-2xl border-t border-border/70 bg-muted/35 p-5 sm:px-6 sm:py-5">
          {paidResult ? (
            <Button
              type="button"
              size="lg"
              className="min-h-11 w-full cursor-pointer rounded-xl px-6 font-bold sm:ml-auto sm:w-auto"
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
                className="min-h-11 w-full cursor-pointer rounded-xl bg-card px-5 font-semibold sm:w-auto"
                onClick={() => onOpenChange(false)}
              >
                Batal
              </Button>
              <Button
                type="button"
                size="lg"
                disabled={createMutation.isPending}
                className="min-h-11 w-full cursor-pointer rounded-xl px-5 font-bold sm:w-auto"
                onClick={() => createMutation.mutate()}
              >
                {createMutation.isPending ? (
                  <>
                    <Spinner data-icon="inline-start" />
                    Menyiapkan QRIS...
                  </>
                ) : (
                  <>
                    <QrCode data-icon="inline-start" aria-hidden="true" />
                    Lanjut ke Pembayaran QRIS
                  </>
                )}
              </Button>
            </>
          ) : (
            <div className="flex w-full flex-col gap-2.5">
              <div className="flex w-full flex-col-reverse flex-wrap gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  disabled={checkStatusMutation.isPending}
                  onClick={() => checkStatusMutation.mutate()}
                  className="min-h-11 w-full cursor-pointer rounded-xl bg-card px-4 font-semibold sm:w-auto"
                >
                  {checkStatusMutation.isPending ? (
                    <>
                      <Spinner data-icon="inline-start" />
                      Mengecek...
                    </>
                  ) : (
                    <>
                      <RefreshCw data-icon="inline-start" aria-hidden="true" />
                      Cek Status Bayar
                    </>
                  )}
                </Button>
                <Button
                  asChild
                  type="button"
                  size="lg"
                  className="min-h-11 w-full cursor-pointer rounded-xl px-5 font-bold sm:w-auto"
                >
                  <a href={waHref} target="_blank" rel="noopener noreferrer">
                    <MessageCircle data-icon="inline-start" aria-hidden="true" />
                    Konfirmasi WA Admin
                    <ExternalLink data-icon="inline-end" aria-hidden="true" />
                  </a>
                </Button>
              </div>
              {allowSimulation && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={confirmMutation.isPending}
                  onClick={() => confirmMutation.mutate()}
                  className="w-full cursor-pointer rounded-lg text-xs font-semibold"
                >
                  {confirmMutation.isPending
                    ? "Memverifikasi Simulasi..."
                    : "Simulasi Bayar Lunas (Dev / Sandbox)"}
                </Button>
              )}
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
