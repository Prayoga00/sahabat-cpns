import fs from "node:fs";
import path from "node:path";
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
    expect(html).toContain("1x drilling soal");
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

  it("mengubah nominal harga, keterangan jumlah paket, dan kuota drilling soal saat opsi selector dipilih", () => {
    expect(
      FLEXIBLE_TRYOUT_TIERS.map((t) => [t.label, t.priceDisplay, t.drillingBenefit])
    ).toEqual([
      ["Satuan 1 Paket", "Rp 15.000", "1x drilling soal"],
      ["Bundling 3 Paket", "Rp 15.000", "12x drilling soal"],
      ["Bundling 6 Paket", "Rp 30.000", "30x drilling soal"],
      ["Bundling 12 Paket", "Rp 55.000", "Drilling soal sepuasnya"],
    ]);

    const html3 = renderToStaticMarkup(
      createElement(PricingSection, { initialTierId: "bundling-3" })
    );
    expect(html3).toContain("Rp 15.000");
    expect(html3).toContain("3 Paket Try Out pilihan (Part 1–3)");
    expect(html3).toContain("12x drilling soal");

    const html6 = renderToStaticMarkup(
      createElement(PricingSection, { initialTierId: "bundling-6" })
    );
    expect(html6).toContain("Rp 30.000");
    expect(html6).toContain("6 Paket Try Out pilihan (Part 4–9)");
    expect(html6).toContain("30x drilling soal");

    const html12 = renderToStaticMarkup(
      createElement(PricingSection, { initialTierId: "bundling-12", headingLevel: "h1" })
    );
    expect(html12).toContain("<h1");
    expect(html12).toContain("Rp 55.000");
    expect(html12).toContain("12 Paket Try Out pilihan (Part 10–21)");
    expect(html12).toContain("Drilling soal sepuasnya");
  });

  it("homepage index.html memuat pricing dan bonus kuota drilling yang sama", () => {
    const homepage = fs.readFileSync(
      path.resolve(process.cwd(), "index.html"),
      "utf8"
    );

    expect(homepage).toContain("Pilih Paket Belajar Sesuai Target Lolos CPNS");
    expect(homepage).toContain("Coba Gratis");
    expect(homepage).toContain("Rp 0");
    expect(homepage).toContain("Paket Try Out");
    expect(homepage).toContain("Satuan 1 Paket");
    expect(homepage).toContain("Bundling 3 Paket");
    expect(homepage).toContain("Bundling 6 Paket");
    expect(homepage).toContain("Bundling 12 Paket");
    expect(homepage).toContain("Rp 15.000");
    expect(homepage).toContain("Rp 30.000");
    expect(homepage).toContain("Rp 55.000");
    expect(homepage).toContain("1x drilling soal");
    expect(homepage).toContain("12x drilling soal");
    expect(homepage).toContain("30x drilling soal");
    expect(homepage).toContain("Drilling soal sepuasnya");
    expect(homepage).toContain("Paket Lengkap All-Access");
    expect(homepage).toContain("Rekomendasi Utama");
    expect(homepage).toContain("Rp 99.000");
    expect(homepage).toContain(
      "Akses paket aktif secara otomatis setelah pembayaran terkonfirmasi."
    );
  });

  it("seluruh link navigasi pada landing, legal, login, dan konfigurasi Vercel bebas ekstensi .html", () => {
    const root = process.cwd();
    const indexHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");
    const privacyHtml = fs.readFileSync(path.join(root, "privacy.html"), "utf8");
    const termsHtml = fs.readFileSync(path.join(root, "terms.html"), "utf8");
    const loginPage = fs.readFileSync(
      path.join(root, "src/app/pages/LoginPage.tsx"),
      "utf8"
    );
    const trackApi = fs.readFileSync(
      path.join(root, "api/profile/track.ts"),
      "utf8"
    );
    const appTsx = fs.readFileSync(
      path.join(root, "src/app/App.tsx"),
      "utf8"
    );
    const vercelConfig = JSON.parse(
      fs.readFileSync(path.join(root, "vercel.json"), "utf8")
    ) as {
      cleanUrls?: boolean;
      rewrites?: Array<{ source?: string; destination?: string }>;
    };

    expect(vercelConfig.cleanUrls).toBe(true);
    expect(vercelConfig.rewrites).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: "/app/(.*)",
          destination: "/app",
        }),
      ])
    );
    for (const rule of vercelConfig.rewrites ?? []) {
      expect(rule.destination ?? "").not.toContain(".html");
    }
    expect(appTsx).toContain("BrowserRouter");
    expect(appTsx).not.toContain("HashRouter");
    expect(trackApi).not.toContain("/#/");
    for (const html of [indexHtml, privacyHtml, termsHtml]) {
      expect(html).not.toMatch(/href=["'][^"']*\.html(?:[#?"'])/i);
      expect(html).not.toMatch(/action=["'][^"']*\.html(?:[#?"'])/i);
      expect(html).not.toMatch(/location\.href\s*=\s*['"][^'"]*\.html/i);
      expect(html).not.toContain("#/");
    }
    expect(indexHtml).not.toMatch(/href=["']#(?:top|features|smarter-way|bundling|kurikulum|footer)["']/i);
    expect(indexHtml).not.toContain(`a[href^="#"]`);
    expect(loginPage).not.toContain('privacy.html');
    expect(loginPage).not.toContain('terms.html');
  });
});
