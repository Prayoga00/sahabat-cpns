import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  FLEXIBLE_TRYOUT_TIERS,
  PricingSection,
} from "../src/app/components/PricingSection.js";

describe("PricingSection", () => {
  it("merender header, 3 kartu paket, CTA, dan catatan bawah sesuai spesifikasi", () => {
    const html = renderToStaticMarkup(createElement(PricingSection));

    expect(html).toContain("Pilih Paket Belajar Sesuai Target Lolos CPNS");
    expect(html).toContain(
      "Mulai dari simulasi gratis hingga akses penuh seluruh paket Try Out, pembahasan lengkap, dan drilling soal TIU."
    );

    // Kartu 1: Paket Gratis
    expect(html).toContain("Coba Gratis");
    expect(html).toContain("Rp 0");
    expect(html).toContain("Gratis selamanya");
    expect(html).toContain("1 Paket Try Out khusus Paket Nomor 1");
    expect(html).toContain("Mulai TO Gratis");

    // Kartu 2: Paket Try Out Fleksibel
    expect(html).toContain("Paket Try Out");
    expect(html).toContain("Satuan 1 Paket");
    expect(html).toContain("Bundling 3 Paket");
    expect(html).toContain("Bundling 6 Paket");
    expect(html).toContain("Bundling 12 Paket");
    expect(html).toContain("Rp 15.000");
    expect(html).toContain("Rp 15.000 per paket");
    expect(html).toContain("Pilih Paket TO");

    // Kartu 3: Paket Lengkap All-Access
    expect(html).toContain("Rekomendasi Utama");
    expect(html).toContain("Paket Lengkap All-Access");
    expect(html).toContain("Rp 99.000");
    expect(html).toContain("Sekali bayar, akses penuh");
    expect(html).toContain("Drilling semua jenis soal TIU");
    expect(html).toContain("Materi pembelajaran TIU");
    expect(html).toContain("Ambil Paket Lengkap");

    // Catatan bawah section
    expect(html).toContain(
      "Akses paket aktif secara otomatis setelah pembayaran terkonfirmasi."
    );
  });

  it("mengubah nominal harga dan keterangan jumlah paket saat opsi selector dipilih", () => {
    expect(FLEXIBLE_TRYOUT_TIERS.map((t) => [t.label, t.priceDisplay])).toEqual([
      ["Satuan 1 Paket", "Rp 15.000"],
      ["Bundling 3 Paket", "Rp 15.000"],
      ["Bundling 6 Paket", "Rp 30.000"],
      ["Bundling 12 Paket", "Rp 55.000"],
    ]);

    const html6 = renderToStaticMarkup(
      createElement(PricingSection, { initialTierId: "bundling-6" })
    );
    expect(html6).toContain("Rp 30.000");
    expect(html6).toContain("6 Paket Try Out pilihan (Part 4–9)");

    const html12 = renderToStaticMarkup(
      createElement(PricingSection, { initialTierId: "bundling-12", headingLevel: "h1" })
    );
    expect(html12).toContain("<h1");
    expect(html12).toContain("Rp 55.000");
    expect(html12).toContain("12 Paket Try Out pilihan (Part 10–21)");
  });
});
