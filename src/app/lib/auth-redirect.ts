import { BILLING_BY_CODE } from "@api/_lib/billing-catalog";
import type { PackageBillingCode } from "@/types/domain";

export interface RedirectDestinationMeta {
  title: string;
  description: string;
  ctaHint: string;
}

/**
 * Memvalidasi path redirect internal portal agar bebas open-redirect dan loop auth.
 */
export function sanitizeRedirectTarget(rawTarget?: string | null): string {
  const raw = rawTarget?.trim() ?? "";
  if (
    !raw ||
    !raw.startsWith("/") ||
    raw.startsWith("//") ||
    raw.startsWith("/login") ||
    raw.startsWith("/register")
  ) {
    return "/dashboard";
  }
  return raw;
}

/**
 * Mengambil path tujuan aman dari query `?redirect=...` pada halaman auth.
 */
export function getSafeRedirectTarget(search: string): string {
  const params = new URLSearchParams(search);
  return sanitizeRedirectTarget(params.get("redirect"));
}

/**
 * Mengecek apakah query string membawa target `?redirect=` eksplisit yang valid.
 */
export function hasExplicitRedirectParam(search: string): boolean {
  const params = new URLSearchParams(search);
  const raw = params.get("redirect")?.trim() ?? "";
  if (!raw) return false;
  return (
    raw.startsWith("/") &&
    !raw.startsWith("//") &&
    !raw.startsWith("/login") &&
    !raw.startsWith("/register")
  );
}

/**
 * Menyusun URL `/login` atau `/register` sambil mempertahankan tujuan asli dan parameter paket.
 */
export function buildLoginRedirectUrl(
  targetPath: string,
  options?: {
    expired?: boolean;
    mode?: "login" | "register";
  }
): string {
  const safeTarget = sanitizeRedirectTarget(targetPath);
  const params = new URLSearchParams();
  if (safeTarget && safeTarget !== "/dashboard") {
    params.set("redirect", safeTarget);
  } else if (targetPath.startsWith("/dashboard")) {
    params.set("redirect", safeTarget);
  }
  if (options?.expired) {
    params.set("expired", "1");
  }
  const basePath = options?.mode === "register" ? "/register" : "/login";
  const qs = params.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

/**
 * Menyusun path tujuan `/paket` agar opsi tier dan checkout QRIS otomatis terbuka seusai login.
 */
export function buildPostLoginPaketUrl(options: {
  tierId?: string | null;
  checkoutCode?: PackageBillingCode | null;
}): string {
  const params = new URLSearchParams();
  if (options.tierId) {
    params.set("tier", options.tierId);
  }
  if (options.checkoutCode && BILLING_BY_CODE.has(options.checkoutCode)) {
    params.set("checkout", options.checkoutCode);
  }
  const qs = params.toString();
  return qs ? `/paket?${qs}` : "/paket";
}

/**
 * Menjelaskan tujuan pengguna secara ramah saat diarahkan ke login agar tidak terkesan error.
 */
export function describeRedirectDestination(
  search: string
): RedirectDestinationMeta | null {
  if (!hasExplicitRedirectParam(search)) {
    return null;
  }

  const target = getSafeRedirectTarget(search);
  const [rawPath, rawQuery = ""] = target.split("?");
  const pathname = rawPath ?? "/dashboard";
  const targetParams = new URLSearchParams(rawQuery);

  if (pathname.startsWith("/paket") || pathname.startsWith("/pricing")) {
    const checkoutParam = targetParams.get("checkout") as PackageBillingCode | null;
    const spec = checkoutParam ? BILLING_BY_CODE.get(checkoutParam) : undefined;
    if (spec) {
      return {
        title: `Lanjutkan Aktivasi: ${spec.name} (${spec.priceDisplay})`,
        description:
          "Masuk atau daftar akun gratis terlebih dahulu agar invoice QRIS dan kuota paket langsung tersimpan ke akun Anda. Setelah masuk, halaman pembayaran akan langsung terbuka.",
        ctaHint: "Masuk atau daftar gratis untuk membuka QRIS",
      };
    }

    return {
      title: "Masuk untuk Melanjutkan Pembelian Paket",
      description:
        "Masuk atau daftar gratis terlebih dahulu agar pilihan paket belajar dan kuota Try Out Anda tersimpan aman ke akun.",
      ctaHint: "Pilih akun untuk melanjutkan paket",
    };
  }

  if (pathname.startsWith("/tryout")) {
    const isFreePart1 = pathname.includes("019488a0-0005-7000-8000-000000000001");
    return {
      title: isFreePart1
        ? "Try Out Gratis SKD — Paket Nomor 1"
        : "Simulasi Tryout CAT SKD 2026",
      description:
        "Masuk atau daftar gratis terlebih dahulu agar waktu pengerjaan, jawaban per nomor, dan evaluasi passing grade tersimpan otomatis di akun Anda.",
      ctaHint: "Lanjutkan ke ruang Tryout CAT setelah login",
    };
  }

  if (pathname.startsWith("/drilling")) {
    return {
      title: "Drilling Soal HOTS (TWK, TIU & TKP)",
      description:
        "Masuk atau daftar gratis terlebih dahulu untuk memulai latihan bertarget dan melacak akurasi per sub-topik pada akun Anda.",
      ctaHint: "Lanjutkan ke Drilling Soal setelah login",
    };
  }

  if (pathname.startsWith("/materi")) {
    return {
      title: "Kurikulum 26 Modul Materi SKD",
      description:
        "Masuk atau daftar gratis untuk mengakses modul materi resmi, cheatsheet, bookmark, dan mini-quiz.",
      ctaHint: "Lanjutkan ke Ruang Belajar setelah login",
    };
  }

  if (pathname.startsWith("/analisa")) {
    return {
      title: "Analisis Hasil Belajar SKD",
      description:
        "Masuk ke akun Anda untuk melihat grafik perkembangan skor, akurasi subtes, dan riwayat tryout.",
      ctaHint: "Lanjutkan ke Analisis Hasil Belajar",
    };
  }

  if (pathname.startsWith("/formasi")) {
    return {
      title: "Direktori Formasi & Proyeksi 3× Kuota SKB",
      description:
        "Masuk ke akun Anda untuk menyematkan formasi target dan memantau rasio keketatan SKB.",
      ctaHint: "Lanjutkan ke Info Formasi 2026",
    };
  }

  if (pathname.startsWith("/onboarding")) {
    return {
      title: "Kalibrasi Jalur Seleksi CPNS",
      description:
        "Masuk terlebih dahulu untuk menyimpan jalur pendaftaran dan ambang batas passing grade akun Anda.",
      ctaHint: "Lanjutkan kalibrasi jalur",
    };
  }

  return {
    title: "Masuk untuk Melanjutkan ke Portal Belajar",
    description:
      "Silakan masuk dengan akun Gmail atau daftar gratis terlebih dahulu. Setelah berhasil, Anda akan langsung diarahkan ke halaman tujuan.",
    ctaHint: "Masuk atau daftar akun gratis",
  };
}
