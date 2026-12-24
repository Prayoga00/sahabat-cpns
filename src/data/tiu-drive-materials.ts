export interface CuratedTiuModule {
  title: string;
  summary: string;
  estimatedReadMinutes: number;
  contentMarkdown: string;
  cheatsheetMarkdown: string;
}

/**
 * Kurasi 12 Modul Materi TIU SKD 2026 bersumber langsung dari bagian Materi Singkat
 * seluruh berkas Google Drive TIU (515 Verbal, 1.145 Numerikal, 192 Figural)
 * yang telah dikonversi ke Markdown lokal (`gdrive-pdf-to-markdown`).
 */
export const TIU_CURRICULUM_MATERIALS: Record<string, CuratedTiuModule> = {
  "tiu-verbal-analitis": {
    title: "Verbal: Penalaran Analitis — Urutan, Meja, Rute, Atribut & Uji Ketentuan",
    summary:
      "7 paket metode coretan cepat: urutan/jadwal, kursi berjajar & bertingkat, meja bundar/persegi, peta rute 1-2 arah, tabel silang atribut, uji opsi M6, dan seleksi data aturan.",
    estimatedReadMinutes: 10,
    contentMarkdown: `## Cakupan Penalaran Analitis TIU (7 Tipe Soal Utama)

Soal penalaran analitis menguji ketelitian memodelkan aturan terbatas ke bentuk coretan cepat (kotak, kerangka lingkaran, peta garis, atau tabel silang). Target tempo ideal: **±45 detik (mudah)** hingga **±90 detik (sedang)**.

## Kamus Petunjuk ke Simbol Coretan

| Kalimat di Soal | Ditulis di Coretan |
|---|---|
| \`A\` tepat sebelum \`B\` / tepat setelah \`A\` | \`[A B]\` (ikat menjadi satu blok) |
| \`A\` lebih awal / lebih tinggi daripada \`B\` | \`A < B\` (rantai terurut) |
| Di antara \`A\` dan \`B\` ada tepat $k$ orang | Selisih nomor posisi $= k + 1$ |
| \`A\` tepat di antara \`B\` dan \`C\` | \`[B A C]\` atau \`[C A B]\` |
| \`A\` di ujung antrean | \`A = 1\` atau \`A = terakhir\` |

## Peta Teknik Pengerjaan 7 Sub-Tipe

### 1. Urutan, Jadwal & Peringkat
- Tulis kotak posisi \`1, 2, 3, ...\` terlebih dahulu, lalu masukkan posisi yang sudah **pasti** sebelum menggeser blok berurutan (\`[A B]\`).
- Untuk jadwal dua arah (hari & shift), bangun matriks kecil *hari × shift* dan tandai syarat yang saling mengunci.

### 2. Berjajar, Dua Baris Berhadapan & Bertingkat
- Gambarkan nomor kursi berjajar dari kecil ke besar; untuk dua baris berhadapan, sejajarkan nomor kursi baris depan dan belakang.
- Geser blok terpanjang lebih dahulu ke sisa kotak kosong yang valid; bila ada kursi kosong/berselang-seling, tandai dengan simbol \`×\`.

### 3. Meja Bundar & Meja Persegi
- Gambar lingkaran lalu tarik garis melintang melewati pusat (6 kursi = 3 garis; 8 kursi = 4 garis) sehingga kursi yang **berhadapan** langsung sejajar.
- **Aturan Kiri & Kanan:** Dudukkan tokoh utama di kursi paling atas (menghadap ke pusat/bawah). Secara umum: **kiri** = geser **searah jarum jam ($\\circlearrowright$)**, sedangkan **kanan** = geser **berlawanan jarum jam ($\\circlearrowleft$)**.

### 4. Rute dan Jalur
- Gambar titik awal di kiri dan tujuan di kanan; jalan satu arah diberi panah, jalan dua arah garis biasa.
- **Hitung rute satu arah (DAG):** beri angka \`1\` pada titik awal; angka tiap titik berikutnya = jumlah angka semua titik sebelumnya yang panahnya masuk ke titik tersebut.

### 5. Atribut & Pengelompokan
- Buat **tabel silang** (nama di baris, atribut di kolom). Isi \`✓\` untuk kepastian dan langsung coret \`✗\` sisa baris dan kolom terkait.
- Baris/kolom yang tersisa satu sel kosong wajib bernilai \`✓\`.

### 6. Memenuhi Seluruh Ketentuan (Teknik Uji Opsi)
- Bila pilihan jawaban berupa susunan lengkap, **jangan menyusun dari nol**: pilih satu aturan yang paling mudah dicek (posisi pasti/ujung/berdampingan), lalu coret opsi yang melanggar.
- **Aturan Jika–Maka:** \`Jika P, maka Q\` hanya **MELANGGAR** bila $P$ terjadi dan $Q$ tidak terjadi. Bila $P$ tidak terjadi di sebuah opsi, ketentuan tersebut **otomatis lolos**! Gunakan juga kontraposisinya ($\\neg Q \\rightarrow \\neg P$).

### 7. Tabel, Data & Hitungan dari Aturan
- Cek ambang batas per komponen secara berurutan (satu komponen gagal = gugur langsung).
- Gunakan rumus cepat: $\\text{jumlah} = \\text{rata-rata} \\times n$, serta dua diskon bertingkat $20\\% + 10\\% \\Rightarrow \\text{bayar } 0{,}8 \\times 0{,}9 = 72\\%$ (diskon total $28\\%$).`,
    cheatsheetMarkdown: `### Cheatsheet Cepat Penalaran Analitis

- **Prioritas Urutan Kerja:** Posisi pasti $\\rightarrow$ Blok panjang (\`[A B C]\`) $\\rightarrow$ Jarak ($k+1$) $\\rightarrow$ Larangan/ujung.
- **Meja Bundar Anti-Keliru:** Kiri orang = putar **searah jarum jam** ($\\circlearrowright$); kanan orang = **berlawanan jarum jam** ($\\circlearrowleft$).
- **Soal "Manakah susunan yang benar?":** Pakai tabel eliminasi opsi dari syarat paling ketat, jauh lebih cepat daripada mendaftar semua permutasi.
- **Ketentuan Jika $P$ maka $Q$:** Kalau syarat $P$ tidak terjadi di opsi, langsung centang aman dan pindah ke aturan berikutnya!`,
  },

  "tiu-verbal-induktif": {
    title: "Verbal: Penalaran Induktif — Memperkuat, Memperlemah, Kesesuaian & Grafik",
    summary:
      "4 paket metode bedah argumen: tes kata sambung TAPI/BUKTINYA, gagasan + batasan, 4 jebakan pengecoh klasik, generalisasi data, dan analisis wacana grafik.",
    estimatedReadMinutes: 9,
    contentMarkdown: `## Fokus Penalaran Induktif (Kisi-Kisi TIU 2026)

Soal penalaran induktif mengukur kemampuan menilai ketepatan argumen, merumuskan generalisasi dari data empiris/grafik, serta menguji informasi tambahan yang **memperkuat** atau **memperlemah** kesimpulan penulis.

## 1. Memperkuat & Memperlemah (Tes Kata Sambung)

1. Ubah pendapat penulis menjadi panah kausalitas: **$A \\rightarrow B$**.
2. Tanyakan: *"Pendapat ini bisa salah kalau apa?"* (identifikasi celahnya).
3. Uji tiap opsi dengan kata sambung:
   - **MEMPERLEMAH $\\rightarrow$** pakai kata **"TAPI..."** (opsi memberi alasan alternatif/celah yang menggugurkan $A \\rightarrow B$).
   - **MEMPERKUAT $\\rightarrow$** pakai kata **"BUKTINYA..."** (opsi menyingkirkan penyebab lain atau memberi wilayah pembanding terkontrol).
   - Bila terasa **"TERUS KENAPA?"**, opsi itu hanya latar netral dan pasti **pengecoh**.

| Pola Celah Argumen | Contoh Serangan (Memperlemah) |
|---|---|
| **Pola 1 · Ada penyebab lain** | Di waktu yang sama terjadi faktor lain yang juga memicu hasil |
| **Pola 2 · Sebab-akibat terbalik** | Bukan $A$ menyebabkan $B$, melainkan yang sudah $B$ memang cenderung melakukan $A$ |
| **Pola 3 · Biaya > hasil** | Efek samping atau biaya implementasi melampaui manfaat rencana |
| **Pola 4 · Syarat tak terpenuhi** | Prasyarat agar rencana berjalan gagal tercapai di lapangan |
| **Pola 5 · Sampel bias / tidak mewakili** | Responden hanya kelompok tertentu yang berkepentingan |
| **Pola 6 · Dua hal tidak setara** | Data sebelum vs sesudah diukur dengan metode atau cakupan berbeda |

## 2. Kesesuaian Pernyataan (PALING TEPAT / TIDAK TEPAT)

- Tangkap **gagasan utama + batasan syarat** (perhatikan kata *namun, akan tetapi, apabila, asalkan, terutama*).
- **Pernyataan PALING TEPAT:** memuat gagasan beserta batasannya secara utuh tanpa menambah klaim di luar teks.
- **Pernyataan TIDAK TEPAT / PASTI SALAH:** membalik arah fakta teks atau menghapus batasan syaratnya (misalnya *"puluhan tahun"* diubah *"beberapa tahun"*).

## 3. Generalisasi, Perkiraan & Wacana Grafik

Prinsip utama simpulan induktif: **tidak pernah 100% mutlak**. Jawaban tepat memakai kata hati-hati seperti *cenderung, berpeluang, kemungkinan,* atau *berkaitan*.

| 4 Ciri Pengecoh Utama | Contoh Jebakan |
|---|---|
| **1. Kata mutlak** | *pasti, selalu, semua, satu-satunya, terbukti mutlak* |
| **2. Berlawanan** | Arah perbandingan terbalik dengan isi bacaan/grafik |
| **3. Tidak dibahas** | Membawa isu baru (harga, motif, aturan luar teks) |
| **4. Melebihi cakupan data** | Sampel 3 desa digeneralisasi menjadi *"seluruh Indonesia"* |`,
    cheatsheetMarkdown: `### Cheatsheet Cepat Penalaran Induktif

- **Jurus 10 Detik Argumen:** Pasangkan setiap opsi dengan **"TAPI..."** (melemahkan) atau **"BUKTINYA..."** (menguatkan). Opsi yang membahas topik sama tetapi **arahnya berbalik** adalah pengecoh nomor satu!
- **Jebakan Sebab-Akibat Terbalik:** *"Mahasiswa sering ke perpustakaan $\\rightarrow$ IPK tinggi"* paling dilemahkan oleh fakta *"Mahasiswa yang sejak awal ber-IPK tinggi memang lebih betah di perpustakaan."*
- **Aturan Kesimpulan Data & Grafik:** Hindari kata mutlak (*pasti/semua/satu-satunya*) dan cek sumbu angka grafik sebelum memilih opsi proyeksi!`,
  },

  "tiu-verbal-silogisme": {
    title: "Verbal: Silogisme Kategorik, Kondisional, Disjungtif & Paragraf 3 Premis",
    summary:
      "Notasi rantai panah cepat, modus ponens/tollens, ekuivalensi kontraposisi, larangan konvers-invers, penarikan sebagian, dan teknik bedah paragraf 3 premis.",
    estimatedReadMinutes: 9,
    contentMarkdown: `## Aturan Dasar Silogisme TIU

1. Anggap **seluruh pernyataan pada soal benar**; tarik kesimpulan **hanya** dari premis, jangan memakai asumsi di luar teks.
2. Kata **"sebagian"** berarti **minimal satu** dan **tidak menutup kemungkinan semua**. Kata **"atau"** berarti salah satu atau keduanya.

## Kamus Penulisan Coretan Simbol Panah

| Kalimat di Soal | Simbol Coretan | Catatan Penting |
|---|---|---|
| Semua $p$ adalah $q$ / Setiap $p$ ... $q$ / Jika $p$, $q$ | $p \\rightarrow q$ | Setara **kontraposisi**: $\\neg q \\rightarrow \\neg p$ |
| $q$ apabila $p$ / $q$ setiap kali $p$ | $p \\rightarrow q$ | Hati-hati urutan syarat di belakang |
| $p$ hanya jika $q$ / Hanya $q$ yang $p$ | $p \\rightarrow q$ | Kata *hanya* berada di ujung panah |
| $p$, kecuali jika $q$ | $\\neg q \\rightarrow p$ | Jika bukan $q$, maka $p$ terjadi |
| Tidak ada $p$ yang $q$ | $p \\rightarrow \\neg q$ | Setara $q \\rightarrow \\neg p$ (simetris) |
| Tidak ada $p$ yang tidak $q$ | $p \\rightarrow q$ | Negasi ganda kembali ke semua $p$ adalah $q$ |
| Sebagian $p$ adalah $q$ | $\\text{Sebagian } p \\rightarrow q$ | Boleh dibalik: $\\text{Sebagian } q \\rightarrow p$ |
| Sebagian $p$ bukan $q$ / Tidak semua $p$ adalah $q$ | $\\text{Sebagian } p \\rightarrow \\neg q$ | Tidak boleh dibalik menjadi $\\neg q \\rightarrow p$ |
| $x$ adalah $p$ (fakta tokoh) | $x \\rightarrow p$ | Mulai rantai dari fakta tokoh ini |

## Rumus Rantai & Penarikan Kesimpulan Sah

| Pola Premis | Kesimpulan Sah | Keterangan / Kaidah |
|---|---|---|
| $p \\rightarrow q$, $q \\rightarrow r$ | $p \\rightarrow r$ | Silogisme hipotetis (coret huruf tengah $q$) |
| $p \\rightarrow q$, fakta $p$ | $q$ | **Modus Ponens** (pangkal terjadi $\\Rightarrow$ ujung terjadi) |
| $p \\rightarrow q$, fakta $\\neg q$ | $\\neg p$ | **Modus Tollens** (ujung gagal $\\Rightarrow$ pangkal gagal) |
| $p \\lor q$, fakta $\\neg p$ | $q$ | **Silogisme Disjungtif** (satu gugur, ambil sisanya) |
| $\\text{Sebagian } p \\rightarrow q$, $q \\rightarrow r$ | $\\text{Sebagian } p \\rightarrow r$ | Mulailah rantai dari premis *sebagian* |
| $p \\rightarrow q$, $\\text{Sebagian } r \\rightarrow \\neg q$ | $\\text{Sebagian } r \\rightarrow \\neg p$ | Gunakan kontraposisi $\\neg q \\rightarrow \\neg p$ |

## Jebakan Kesalahan Logika yang Sering Keluar

- **Konvers ($p \\rightarrow q$, $q \\Rightarrow p$?)** dan **Invers ($\\neg p \\rightarrow \\neg q$?)** adalah **SALAH / TIDAK SAH**.
- **Dua premis "sebagian"**, **dua premis negatif**, atau **dua premis berujung panah sama** ($p \\rightarrow q$ dan $r \\rightarrow q$) menghasilkan **Tidak dapat ditarik kesimpulan** (kecuali ada premis tambahan yang mengikatnya).
- **Bedah Paragraf 3 Premis:** Buang kalimat konteks/pembuka, beri label $P_1, P_2, P_3$, lalu sambungkan dari kalimat fakta tokoh di akhir paragraf.`,
    cheatsheetMarkdown: `### Cheatsheet Cepat Silogisme

- **3 Hukum Wajib Hafal:**
  1. **Ponens:** $p \\rightarrow q,\; p \\Rightarrow q$
  2. **Tollens:** $p \\rightarrow q,\; \\neg q \\Rightarrow \\neg p$
  3. **Kontraposisi:** $p \\rightarrow q \\equiv \\neg q \\rightarrow \\neg p$ (arah dibalik + dua-duanya dinegasikan!)
- **Trik "Kecuali" & "Hanya":** \`p, kecuali q\` $\\equiv \\neg q \\rightarrow p$; \`hanya q yang p\` $\\equiv p \\rightarrow q$.
- **Pengecoh Tokoh:** Bila suatu tokoh terkena \`Sebagian p → q\` dan rantai tidak menyambung ke pangkal fakta tokoh tersebut, jangan memaksa kesimpulan pada tokoh itu!`,
  },

  "tiu-numerik-berhitung-deret": {
    title: "Numerik: Deret Angka — Tabel Suku ke-n, Bertingkat & Matriks Angka",
    summary:
      "Metode cek beda b antar-baris acak, lompatan baris terdekat tanpa rumus panjang, deret bertingkat, referensi pangkat n^2/n^3/2^n, dan 9 pola matriks angka.",
    estimatedReadMinutes: 9,
    contentMarkdown: `## 1. Deret Tabel Dua Kolom & Suku ke-$n$

Soal deret model baru sering menyajikan tabel dua kolom (misalnya *Suku ke-$n$* dan *Nilai*, atau *$X$* dan *$Y$*) dengan nomor urutan yang **melompat-lompat**.

### Langkah 1: Cek Beda ($b$) dari Dua Pasang Baris
$$b = \\frac{\\text{selisih nilai}}{\\text{selisih urutan}}$$
- Bila hasil $b$ **sama** untuk dua pasang baris berbeda $\\Rightarrow$ **Aritmatika tingkat satu**.
- Bila $b$ **berbeda**, cek apakah urutannya naik teratur (coba **selisih bertingkat**) atau cocokkan dengan **pola bilangan pangkat**.

### Langkah 2: Trik Lompat dari Baris Terdekat (Tanpa Cari $U_1$)
- **Mencari nilai pada urutan jauh:** $\\text{nilai} = \\text{nilai terdekat} + (\\Delta\\text{urutan} \\times b)$
- **Mencari urutan:** $\\text{urutan} = \\text{urutan terdekat} + \\frac{\\Delta\\text{nilai}}{b}$
- **Selisih dua suku** (misal $U_{33} - U_{28}$): cukup hitung $(33 - 28) \\times b = 5b$.
- **Jumlah suku berurutan:** $\\text{Jumlah} = \\frac{\\text{banyak suku}}{2} \\times (\\text{awal} + \\text{akhir})$.

### Tabel Referensi Bilangan Pangkat (Non-Aritmatika)

| $n$ | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| $n^2$ | 1 | 4 | 9 | 16 | 25 | 36 | 49 | 64 | 81 | 100 |
| $n^3$ | 1 | 8 | 27 | 64 | 125 | 216 | 343 | 512 | 729 | 1000 |
| $2^n$ | 2 | 4 | 8 | 16 | 32 | 64 | 128 | 256 | 512 | 1024 |

Pola populer: $n^2 \\pm c$, $n^3 \\pm c$, $2^n \\pm c$, $n(n + k)$, bilangan segitiga $\\frac{n(n+1)}{2}$, atau kolom kiri berupa kuadrat sempurna yang dipakai akarnya ($\\sqrt{x}$).

## 2. Sembilan Pola Matriks Angka (Tabel Beberapa Kolom)

Temukan satu aturan yang konsisten berlaku di setiap baris (atau kolom), lalu terapkan ke baris yang bertanda \`?\`:

1. **Tambah:** Angka hasil hanya sedikit lebih besar dari dua angka lainnya ($A + C = B$).
2. **Kali:** Angka hasil jauh lebih besar ($A \\times B = C$).
3. **Ada Konstanta:** Tambah/kali hampir cocok tetapi meleset selisih tetap ($A \\times B \\pm c = C$).
4. **Pangkat & Akar:** Melibatkan kuadrat/kubik ($A^2 + B = C$).
5. **Gabungan:** Jumlah/selisih dua kolom lalu dikali pengali tetap.
6. **Bagi / Rata-Rata:** Angka tengah merupakan rata-rata $\\frac{B + C}{2}$.
7. **Banding Dua Baris:** Saat satu kolom bernilai sama pada dua baris, kenaikan hasil dibagi kenaikan kolom lain menghasilkan pengali kolom tersebut.
8. **Deret Mengular:** Angka berlanjut baris demi baris seperti deret Fibonacci atau selisih naik.
9. **Jumlah Tetap:** Total seluruh angka setiap baris atau kolom selalu sama.`,
    cheatsheetMarkdown: `### Cheatsheet Cepat Deret Tabel & Matriks

- **Tabel Aritmatika Acak:** Hitung $b = \\frac{\\Delta\\text{nilai}}{\\Delta\\text{urutan}}$ di 2 pasang baris dulu! Jangan membuang waktu mencari suku ke-1 ($a$) — langsung lompat dari baris terdekat.
- **Angka Hasil di Matriks:** Cek ukuran hasil vs komponennya: *sedikit lebih besar* $\\rightarrow$ tambah; *jauh lebih besar* $\\rightarrow$ kali/kuadrat; *berada di tengah dua angka lain* $\\rightarrow$ rata-rata!
- **Jebakan Urutan Turun:** Kalau urutan yang ditanya lebih kecil dari baris patokan, $\\Delta\\text{urutan}$ bertanda **minus**!`,
  },

  "tiu-numerik-hitung-cepat": {
    title: "Numerik: Hitung Cepat — Operasi Pecahan & Kesetaraan Bilangan",
    summary:
      "Tabel pecahan istimewa wajib hafal, aturan kurung-kali-bagi kiri ke kanan, coret silang, pembagian desimal, serta 5 jurus kesetaraan bilangan di pilihan ganda.",
    estimatedReadMinutes: 9,
    contentMarkdown: `## Bagian 1 · Operasi Campuran Pecahan, Desimal & Persen

Urutan pengerjaan mutlak: **1) Kurung $\\rightarrow$ 2) Pangkat/Akar $\\rightarrow$ 3) Kali dan Bagi (setara, dari kiri ke kanan) $\\rightarrow$ 4) Tambah dan Kurang (dari kiri ke kanan)**.

### Tabel Pecahan Istimewa Wajib Hafal

| Pecahan | Desimal | Persen | Pecahan | Desimal | Persen |
|---|---|---|---|---|---|
| $\\frac{1}{2}$ | $0{,}5$ | $50\\%$ | $\\frac{5}{6}$ | $0{,}8333$ | $83{,}33\\%$ |
| $\\frac{1}{3}$ | $0{,}3333$ | $33{,}33\\%$ | $\\frac{1}{8}$ | $0{,}125$ | $12{,}5\\%$ |
| $\\frac{2}{3}$ | $0{,}6667$ | $66{,}67\\%$ | $\\frac{3}{8}$ | $0{,}375$ | $37{,}5\\%$ |
| $\\frac{1}{4}$ | $0{,}25$ | $25\\%$ | $\\frac{5}{8}$ | $0{,}625$ | $62{,}5\\%$ |
| $\\frac{3}{4}$ | $0{,}75$ | $75\\%$ | $\\frac{7}{8}$ | $0{,}875$ | $87{,}5\\%$ |
| $\\frac{1}{5}, \\frac{2}{5}, \\frac{3}{5}, \\frac{4}{5}$ | $0{,}2; 0{,}4; 0{,}6; 0{,}8$ | $20\\%–80\\%$ | $\\frac{1}{20}, \\frac{1}{25}$ | $0{,}05; 0{,}04$ | $5\\%, 4\\%$ |

### Trik Eksekusi Cepat
- **Sifat Distributif:** Keluarkan faktor pengali yang sama: $36 \\times \\frac{5}{9} + 36 \\times \\frac{7}{12} - 36 \\times \\frac{1}{3} = 36 \\times (\\dots)$.
- **Pecahan Campuran:** Ubah ke pecahan biasa terlebih dahulu sebelum dikali/dibagi! Waspada perbedaan $1\\frac{2}{5} = 1{,}4$ vs $\\frac{12}{5} = 2{,}4$.
- **Pembagian Pecahan:** Tanda \`:\` berubah jadi \`×\` dan **pecahan tepat sesudahnya dibalik**. Coret pembilang–penyebut terlebih dulu sebelum mengalikan.
- **Trik Persen Simetris:** $x\\%$ dari $y$ **selalu sama dengan** $y\\%$ dari $x$ (contoh: $48\\% \\times 25 = 25\\% \\times 48 = 12$).

## Bagian 2 · Kesetaraan Bilangan (Lima Langkah Berpikir)

Tugas utama soal kesetaraan bukan menghitung habis kelima opsi, melainkan **mengeliminasi pasangan yang tidak seimbang** dalam $\\le 45$ detik:

1. **Pindah Pembagi & Cek Angka Satuan:** Tanda \`=\` seperti timbangan. Untuk $\\frac{a}{b} = \\frac{c}{d}$, cek perkalian silang $a \\times d = c \\times b$; untuk $a \\times b = \\frac{c}{d}$, cek $a \\times b \\times d = c$. Cukup kalikan **angka paling belakang** kiri vs kanan — jika beda, **langsung coret**!
2. **Coret Nol Berpasangan:** Di perkalian, hitung jumlah nol ekor kiri vs kanan; di pembagian, coret 1 nol atas bersama 1 nol bawah.
3. **Angka Jodoh & Kelipatan Seimbang:** $25 \\times 4 = 100$, $125 \\times 8 = 1000$. Bila satu faktor dikali $k$, pasangannya harus dibagi $k$ (di pembagian: pembilang dan penyebut dikali/dibagi angka sama).
4. **Bagi Langsung** bila angka pembagian bulat kecil.
5. **Hitung penuh** hanya pada 1–2 opsi yang lolos penyaringan.`,
    cheatsheetMarkdown: `### Cheatsheet Cepat Hitung Cepat

- **Jangan Pernah Kalikan Semua Opsi!** Coret nol berpasangan $\\rightarrow$ cek **digit satuan** $\\rightarrow$ cari kelipatan jodoh ($25 \\leftrightarrow 4$, $125 \\leftrightarrow 8$, atau pola $\\times 2$ dan $\\div 2$).
- **Urutan Operasi Campuran:** \`:\` dan \`×\` sama kuat (kerjakan **kiri ke kanan**, bukan kali dulu baru bagi!).
- **Trik Pecah Perkalian:** $36 \\times 29 = 36 \\times 30 - 36 = 1.044$; membagi desimal cukup geser koma penyebut dan pembilang dengan jumlah digit yang sama.`,
  },

  "tiu-numerik-kecukupan-data": {
    title: "Numerik: Kecukupan Data — Evaluasi Pernyataan (1) & (2) Ala TIU 2026",
    summary:
      "Aturan baku pilihan A–E, syarat cukup pada pertanyaan nilai tunggal vs Ya/Tidak, 11 pola cepat memutuskan cukup tanpa menghitung sampai tuntas, dan daftar rumus terapan.",
    estimatedReadMinutes: 9,
    contentMarkdown: `## Format Soal Kecukupan Data (TIU Prioritas)

Anda **tidak** diminta mencari hasil akhir hitungan, melainkan menguji apakah data pada Pernyataan \`(1)\` dan \`(2)\` sudah **cukup** untuk menjawab pertanyaan secara pasti.

## Arti Baku Pilihan A–E

| Opsi | Arti | Kapan Dipilih |
|---|---|---|
| **A** | \`(1)\` saja cukup | \`(1)\` memberi jawaban pasti, \`(2)\` tidak |
| **B** | \`(2)\` saja cukup | \`(2)\` memberi jawaban pasti, \`(1)\` tidak |
| **C** | Harus digabung | Masing-masing tidak cukup, namun bersama \`(1) + (2)\` cukup |
| **D** | Masing-masing cukup | \`(1)\` saja cukup **dan** \`(2)\` saja juga cukup |
| **E** | Tetap tidak cukup | Digabung pun masih menyisakan lebih dari satu kemungkinan |

## Urutan Kerja 4 Langkah

1. Pahami **tepat apa yang ditanya** dan variabel apa saja yang dibutuhkan.
2. Uji \`(1)\` **saja** (tutup pernyataan \`(2)\`).
3. Uji \`(2)\` **saja** (**lupakan** isi pernyataan \`(1)\`!).
4. Hanya jika keduanya belum cukup, gabungkan \`(1) + (2)\` untuk menentukan **C** atau **E**.

## 11 Pola Cepat Menentukan Cukup / Tidak Cukup

1. Soal *"Berapa ...?"* wajib menghasilkan **satu angka tunggal**; soal *"Apakah ...?"* cukup jika jawabannya **pasti Ya** atau **pasti Tidak**.
2. **Satu persamaan dengan 2 variabel** umumnya tidak cukup, **kecuali** yang ditanya merupakan **kelipatan langsung** persamaan tersebut (misal ditanya $3x - 2y$ saat diketahui $6x - 4y = 18 \\Rightarrow$ cukup $= 9$).
3. Dua persamaan yang satu merupakan kelipatan lainnya sebenarnya hanya **satu persamaan**!
4. Persamaan kuadrat ($x^2 = 9$) punya dua akar ($+3$ dan $-3$) $\\Rightarrow$ tidak cukup kecuali ada syarat bilangan positif/negatif.
5. **Pertidaksamaan** ($x > 5$) tidak pernah cukup untuk pertanyaan *"Berapa?"*, tetapi **bisa cukup** untuk pertanyaan *"Apakah?"*.
6. Jika seluruh data hanya berupa **persen/rasio** dan yang ditanya juga **persen/rasio**, biasanya cukup; tetapi bila ditanya **nominal nyata** (rupiah, kg, km, umur), **pasti butuh minimal satu nilai nyata**.
7. Jika pernyataan \`(2)\` ekuivalen dengan \`(1)\` dalam kalimat berbeda, keduanya sama nasibnya (**D** atau **E**).
8. Membuktikan **tidak cukup** cukup temukan **2 contoh angka** yang memenuhi syarat tetapi memberi jawaban berbeda.
9. Ingat rumus dasar: **Bruto = Neto + Tara**, **Diskon bertingkat dikalikan berurutan**, **Kecepatan rata-rata $= \\frac{\\text{total jarak}}{\\text{total waktu}}$**, dan **Kerja bersama** $\\frac{1}{T} = \\frac{1}{t_A} + \\frac{1}{t_B}$.`,
    cheatsheetMarkdown: `### Cheatsheet Cepat Kecukupan Data

- **Kesalahan Terbesar Peserta:** Lupa menutup/melupakan pernyataan \`(1)\` saat menguji pernyataan \`(2)\`! Selalu uji independen dulu.
- **Trik Kelipatan Persamaan:** Sebelum bilang *tidak cukup* pada 1 persamaan 2 variabel, cek apakah bentuk target ($3x - 2y$) adalah kelipatan dari persamaan ($6x - 4y = 18$).
- **Trik Persen vs Nominal:** Ditanya rupiah/kg/orang tapi semua pernyataan cuma persen/rasio? Langsung simpulkan **tidak cukup** tanpa perlu menghitung!
- **Jebakan Kuadrat ($x^2 - y^2$):** Ubah jadi $(x - y)(x + y)$ dan cek syarat *bilangan bulat positif* atau *bilangan real*.`,
  },

  "tiu-numerik-soal-cerita": {
    title: "Numerik: Optimasi Biaya, Kombinasi Kapasitas & Skema Hemat",
    summary:
      "7 pola soal cerita optimasi biaya: saring syarat kapasitas sebelum cek harga, anggaran tetap vs kapasitas maksimal, diskon bertingkat vs maksimum potongan, ongkir, dan biaya tetap + variabel.",
    estimatedReadMinutes: 8,
    contentMarkdown: `## Karakteristik Soal Optimasi Biaya TIU

Soal optimasi biaya memadukan pemahaman **syarat logika** (minimal, maksimal, atau pas tanpa sisa) dengan **perhitungan komparasi biaya terendah / manfaat terbanyak**.

## Peta 7 Pola Soal Optimasi Biaya

| Pola Soal | Strategi Berpikir Cepat |
|---|---|
| **1. Kapasitas Armada / Ruang / Tenda** | **Saring dulu** semua opsi berdasarkan syarat kapasitas ($\\ge N$, pas $= N$, atau rentang $< M$). Pilihan termurah yang kapasitasnya kurang adalah **jebakan utama**! |
| **2. Anggaran Tetap, Barang Sebanyak Mungkin** | Pastikan total harga $\\le$ anggaran, lalu pilih kombinasi dengan **jumlah unit terbanyak** (bukan harga termurah). |
| **3. Diskon Persen & Diskon Bertingkat** | Potongan dihitung dari harga setelah diskon sebelumnya: diskon $20\\%$ lalu $10\\%$ berarti bayar $0{,}8 \\times 0{,}9 = 72\\%$ (bukan $30\\%$!). |
| **4. Voucher dengan Batas Potongan Maksimum** | Hitung diskon persen normal, lalu ambil nilai **minimum** antara hasil persen dan batas maksimum rupiah voucher. |
| **5. Biaya Tambahan (Ongkir, Admin, Kawal)** | Biaya tetap per unit (misal pengawalan Rp300.000 per kendaraan) atau admin ikut mengubah urutan termurah secara drastis. |
| **6. Harga per Satuan** | Bandingkan kemasan berbeda ukuran menggunakan rasio $\\frac{\\text{Harga}}{\\text{Isi (gram/liter/kursi)}}$. |
| **7. Biaya Tetap + Biaya Pemakaian** | $\\text{Total} = \\text{Biaya Tetap} + (\\text{Tarif} \\times \\text{Pemakaian})$. Paket tanpa biaya tetap sering lebih mahal bila pemakaian besar! |

## Strategi Eliminasi Cepat (< 60 Detik)

1. **Ubah kalimat syarat menjadi pertidaksamaan:** *"kursi kosong diperbolehkan"* $\\Rightarrow \\ge \\text{peserta}$; *"setiap tempat tidur harus terisi"* $\\Rightarrow = \\text{peserta}$; *"muatan kurang dari 120"* $\\Rightarrow < 120$.
2. Untuk membandingkan 2 paket yang dekat (misal B dan D), bandingkan saja **selisih biaya tetap vs penghematan variabel** ($\\Delta \\text{tarif} \\times \\text{pemakaian}$).`,
    cheatsheetMarkdown: `### Cheatsheet Cepat Optimasi Biaya

- **Aturan Emas #1:** Jangan langsung pilih harga terendah! Cek apakah opsi itu **lolos syarat kapasitas/kuota** (kurang 1 kursi = langsung gugur).
- **Aturan Emas #2:** Perhatikan frasa **per kendaraan**, **bebas ongkir minimal belanja**, dan **maksimal cashback**.
- **Cashback vs Diskon:** Keduanya sama-sama mengurangi pengeluaran bersih; bandingkan potongan persen total **setelah dikurangi biaya admin**!`,
  },

  "tiu-numerik-perbandingan": {
    title: "Numerik: Perbandingan Kuantitatif — Coret Sama, Uji Angka, Senilai/Berbalik & Kecepatan",
    summary:
      "8 pola perbandingan kuantitatif X, Y, Z: hitung langsung, substitusi persamaan, coret suku/faktor sama, uji angka 0/negatif/pecahan, orang-hari, kecepatan rata-rata, rasio, dan bangun.",
    estimatedReadMinutes: 9,
    contentMarkdown: `## Alur Baku Perbandingan Kuantitatif ($X, Y, Z$)

$$\\text{Hitung } X \\longrightarrow \\text{Hitung } Y\\text{ (dan } Z\\text{)} \\longrightarrow \\text{Samakan satuan} \\longrightarrow \\text{Uji tiap opsi}$$

### Cara Mengecek Bentuk Pilihan Hubungan
- $X - Y = 5$ berarti $X$ lebih besar $5$ daripada $Y$; $Y - X = 5$ berarti $Y$ yang lebih besar.
- Untuk opsi kelipatan seperti $3X = 2Y$, cukup **substitusi angka** $X$ dan $Y$ ke kedua ruas (misal $X=8, Y=12 \\Rightarrow 3(8)=24$ dan $2(12)=24 \\checkmark$).
- Opsi **"Tidak dapat ditentukan"** hanya benar bila hubungan bisa berubah-ubah untuk nilai variabel yang sah.

## Delapan Pola Inti Perbandingan Kuantitatif

| Pola | Strategi Cepat |
|---|---|
| **Pola 1 · Hitung Langsung** | Ubah persen ke pecahan istimewa ($12{,}5\\% = \\frac{1}{8}$, $25\\% = \\frac{1}{4}$); kata *"dari"* = kali. |
| **Pola 2 · Substitusi** | Masukkan nilai negatif dalam kurung ($-2 \\times (-3) = +6$); eliminasi/substitusi pada 2 persamaan. |
| **Pola 3 · Coret yang Sama** | Coret **suku sama** pada penjumlahan ($4b + 3p$ vs $3b + 4p$), atau **faktor sama** pada perkalian. Ingat $a\\% \\text{ dari } b = b\\% \\text{ dari } a$. |
| **Pola 4 · Uji Angka** | Bila nilai variabel tak diketahui (hanya syarat $a > b$ atau bilangan real), uji angka **$0$, negatif, pecahan ($\\frac{1}{2}$), dan bilangan bulat $\\ge 2$**. Jika tanda berbalik $\\Rightarrow$ **tidak dapat ditentukan**. |
| **Pola 5 · Senilai & Berbalik Nilai** | **Senilai:** cari nilai 1 satuan lalu kali. **Berbalik nilai / Pekerja:** $\\text{pekerja} \\times \\text{hari}$ tetap konstan! |
| **Pola 6 · Jarak, Kecepatan, Waktu** | Samakan jam vs menit ($1\\text{ jam} = 60\\text{ menit}$). **Kecepatan rata-rata $= \\frac{\\text{total jarak}}{\\text{total waktu}}$**, BUKAN $\\frac{v_1 + v_2}{2}$. |
| **Pola 7 · Diskon, Untung & Bunga** | Persen untung/rugi selalu dihitung dari **harga BELI ($100\\%$)**. Bunga tunggal $= \\text{modal} \\times \\% \\times \\text{tahun}$. |
| **Pola 8 · Tiga Kuantitas, Rasio & Bangun** | Rasio $a : b : c$: cari **1 bagian** $= \\frac{\\text{total}}{a+b+c}$; jika uang berpindah tangan antar tokoh, totalnya tetap; samakan satuan panjang/luas ($1\\text{ m} = 100\\text{ cm}$). |`,
    cheatsheetMarkdown: `### Cheatsheet Cepat Perbandingan Kuantitatif

- **Coret Sebelum Menghitung:** Pada soal pecahan berantai atau bilangan besar ($999 \\times 38$ vs $1000 \\times 38 - 45$), pisahkan bagian identik lalu bandingkan **sisanya saja**!
- **Jebakan Kecepatan Rata-Rata:** Pergi 15 km/jam, pulang 10 km/jam untuk jarak 60 km $\\Rightarrow v_{\\text{rata}} = \\frac{120}{4 + 6} = 12\\text{ km/jam}$ (bukan $12{,}5$!).
- **Jebakan Uji Angka ($X = p^2$ vs $Y = p$):** Selalu uji $p = \\frac{1}{2}$, $p = 0$, $p = -2$, dan $p = 2$!`,
  },

  "tiu-numerik-taksiran": {
    title: "Numerik: Taksiran — Aturan Pembulatan, Arah Kesalahan & Akar Kuadrat",
    summary:
      "Empat langkah taksiran cepat bulat, pecahan, desimal, persen, dan bilangan di bawah tanda akar tanpa menghitung eksak yang menyita waktu.",
    estimatedReadMinutes: 8,
    contentMarkdown: `## Prinsip Utama Soal Taksiran

Soal taksiran **tidak meminta hasil pas** — tugasmu mengganti angka sulit menjadi "teman" pembulatan terdekat yang saling **habis dibagi / dicoret**, lalu memilih opsi dengan selisih terkecil.

## Empat Langkah Baku Soal Taksiran

1. Bulatkan tiap bilangan sesuai jenisnya (lihat tabel di bawah).
2. Coret angka pembilang dan penyebut pecahan yang saling habis membagi.
3. Hitung hasil taksiran dalam satu baris sederhana.
4. Letakkan hasil taksiran di antara opsi A–E, periksa letak **koma dan nol**, lalu cek **arah pembulatan**.

## Aturan Pembulatan Cerdas

| Jenis Bilangan | Bulatkan ke | Contoh |
|---|---|---|
| Perkalian/pembagian 2–3 digit | Puluhan terdekat | $519 \\rightarrow 520$; $41 \\rightarrow 40$ |
| Ribuan / tambah-kurang | Ratusan terdekat | $4.020 \\rightarrow 4.000$; $2.514 \\rightarrow 2.500$ |
| Penyebut pecahan kecil | Kelipatan pembilang terdekat | $\\frac{7}{13} \\rightarrow \\frac{7}{14} = \\frac{1}{2}$ |
| Persen | Bilangan bulat / pecahan istimewa terdekat | $24{,}8\\% \\rightarrow 25\\% = \\frac{1}{4}$; $33{,}1\\% \\rightarrow \\frac{1}{3}$ |
| Desimal | 2 angka di belakang koma atau pecahan | $0{,}0198 \\rightarrow 0{,}02$; $0{,}248 \\rightarrow \\frac{1}{4}$ |
| Di bawah tanda akar | Kuadrat sempurna terdekat | $\\sqrt{4.930} \\rightarrow \\sqrt{4.900} = 70$ |

## Memutuskan Dua Opsi yang Sama-Sama Dekat (Arah Pembulatan)

- Bila **pembilang / pengali dibulatkan NAIK**, maka hasil taksiran **sedikit lebih besar** daripada nilai sebenarnya (pilih yang sedikit di bawahnya jika ragu).
- Bila **penyebut / pembagi dibulatkan NAIK**, hasil taksiran **sedikit lebih kecil** daripada nilai sebenarnya (sebaliknya bila penyebut diturunkan, hasil taksiran jadi sedikit lebih besar).`,
    cheatsheetMarkdown: `### Cheatsheet Cepat Taksiran

- **Bulatkan Berpasangan!** Jangan membulatkan semua angka secara kasar ke satu angka penting saja; bulatkan agar muncul pasangan yang **bisa dicoret** (misal $398 \\rightarrow 400$ untuk dicoret dengan $40$).
- **Penyebut Kecil ($7/13$, $11/34$):** Cari kelipatan pembilang terdekat ($7/14 = 1/2$, $11/33 = 1/3$).
- **Hati-Hati Nol & Koma:** Pada taksiran desimal ($0{,}048 \\times 250$), selalu cocokkan jumlah angka di belakang koma antara hitungan dan pilihan!`,
  },

  "tiu-figural-serial-analogi": {
    title: "Figural: Analogi Gambar — Metode 4P & 10 Pola Transformasi",
    summary:
      "Metode 4P (Patokan, Perubahan, Penerapan, Pilih), teknik mengerjakan mundur saat gambar (3) ditanya, serta pembeda putar 180 derajat vs pencerminan.",
    estimatedReadMinutes: 8,
    contentMarkdown: `## Format & Metode 4P Figural Analogi

Soal berbentuk **$(1) : (2) = (3) : (4)$**. Temukan transformasi dari Gambar $(1)$ ke Gambar $(2)$, lalu terapkan transformasi identik dari Gambar $(3)$ ke Gambar $(4)$ (atau **kerja mundur** dari $(4)$ ke $(3)$ bila yang ditanya Gambar $(3)$ dengan membalik arah putaran/skala).

### Empat Langkah Metode 4P
1. **Patokan:** Pilih satu tanda kecil yang **tidak simetris** dan tunggal (titik hitam, siku, jarum, ujung panah) — hindari memulai dari bangun besar simetris.
2. **Perubahan:** Catat perubahan per elemen (putar, cermin, warna, ukuran, posisi, sisi, irisan). Elemen yang tidak berubah ditulis **"tetap"**.
3. **Penerapan:** Terapkan aturan tersebut tepat pada peran objek yang sama di Gambar $(3)$.
4. **Pilih:** Eliminasi opsi satu per satu berdasarkan **urutan cek tercepat** (satu aturan bisa langsung menggugurkan 3–4 opsi).

## 10 Pola Transformasi Utama (Paket #1–#7)

| Kode Pola | Perubahan yang Terjadi |
|---|---|
| **Putar vs Cermin** | Putar $\\frac{1}{4}$ ($90^\\circ$ $\\circlearrowright$ / $\\circlearrowleft$) vs Putar $\\frac{1}{2}$ ($180^\\circ$: atas $\\leftrightarrow$ bawah & kiri $\\leftrightarrow$ kanan) vs **Cermin kiri–kanan** (yang di atas **tetap di atas**, hanya kiri–kanan bertukar!) |
| **Warna, Jumlah & Ukuran** | Hitam $\\leftrightarrow$ putih, penggandaan ($\\times 2$), atau objek membesar/mengecil |
| **Dalam–Luar & Lapisan** | Pertukaran lapisan luar, tengah, dan dalam |
| **Sisi & Hitungan** | Jumlah sisi poligon bertambah/berkurang (misal segitiga $\\rightarrow$ segiempat) atau garis berubah jenis (utuh, putus-putus, titik) |
| **Pindah Posisi / Gerak Keliling** | Ikon melompat pojok demi pojok searah/berlawanan jarum jam **tanpa ikut berputar** (dibanding putar satu kesatuan di mana ikon ikut rebah) |
| **Tukar Posisi & Tukar Sifat** | Dua ikon bertukar letak atau bertukar ukuran/warna |
| **Irisan & Tumpukan** | Daerah irisan dua bangun menghitam/hilang, atau urutan depan–belakang berganti |
| **Jarum Jam** | Dua jarum berputar independen kelipatan $45^\\circ$ atau $90^\\circ$ |`,
    cheatsheetMarkdown: `### Cheatsheet Cepat Figural Analogi

- **Putar $180^\\circ$ vs Pencerminan:** Di cermin kiri–kanan, objek di sisi **atas tetap di atas**; di putar $\\frac{1}{2}$ ($180^\\circ$), objek atas pindah ke **bawah** sekaligus kiri ke **kanan**!
- **Tanya Gambar (3):** Kerjakan mundur dari Gambar $(4)$ dengan membalik arah rotasi ($\\circlearrowright \\leftrightarrow \\circlearrowleft$) dan ukuran, sementara pencerminan & tukar warna tetap sama.
- **Ikon Berputar vs Pindah Pojok:** Cek apakah orientasi ikon ikut miring/rebah atau tetap tegak!`,
  },

  "tiu-figural-matriks": {
    title: "Figural: Penalaran Matriks 3×3 (Serial 9 Kotak)",
    summary:
      "Pola baca baris kiri-kanan & kolom atas-bawah: keseimbangan jumlah unsur hitam-putih, operasi XOR & AND garis, rotasi bertahap 30/45/90 derajat, serta pergeseran multi-unsur.",
    estimatedReadMinutes: 7,
    contentMarkdown: `## Cara Membaca Soal Figural Matriks 3×3 (9 Kotak)

Di setiap soal Matriks 9 Kotak, satu aturan konsisten mengikat **baris (kiri $\\rightarrow$ kanan)**, **kolom (atas $\\rightarrow$ bawah)**, atau pola berkesinambungan dari baris 1 ke baris 3.

## Empat Tipe Aturan Paling Sering Muncul

1. **Konservasi / Keseimbangan Jumlah Unsur:**
   - Hitung jumlah titik hitam vs putih atau garis utuh vs putus-putus pada tiap baris & kolom — total tiap baris/kolom selalu tetap (misal $5$ titik hitam + $4$ titik putih, atau $6$ garis utuh + $6$ garis putus).
2. **Operasi Superposisi Baris (XOR & AND):**
   - **Penggabungan (XOR):** Garis pada kotak 1 dan kotak 2 digabung ke kotak 3, tetapi **garis yang posisinya sama saling menghilangkan**.
   - **Irisan (AND):** Hanya garis/simbol yang **muncul di kotak 1 DAN kotak 2** yang bertahan di kotak 3.
3. **Lengkapi Tiga Variasi Wajib per Baris:**
   - Tiap baris/kolom berisi 3 simbol berbeda tepat satu kali, dengan satu simbol berwarna hitam dan satu dalam posisi terbalik.
4. **Gerak & Rotasi Terhubung Antar-Unsur:**
   - Lacak **masing-masing unsur secara terpisah**: misalnya anak panah berputar $45^\\circ$ $\\circlearrowright$ tiap langkah sementara persegi bergeser mendatar/diagonal dengan arsiran bergantian hitam–putih.`,
    cheatsheetMarkdown: `### Cheatsheet Cepat Figural Matriks 3×3

- **Cek Tercepat dalam 15 Detik:**
  1. Hitung total bintik/simbol/garis hitam & putih tiap baris dan kolom — kalau seragam, tinggal kurangi kotak yang sudah ada!
  2. Cek kotak 1 + kotak 2 = kotak 3 (apakah garis yang menumpuk **hilang** [XOR] atau **hanya yang sama** yang tersisa [AND]?).
  3. Untuk soal panah/poligon bertahap, pisahkan rotasi sudut ($45^\\circ / 90^\\circ$) dari pergantian warna.`,
  },

  "tiu-figural-serial": {
    title: "Figural: Serial Gambar — 5 Urutan Cek & Pelacakan Multi-Unsur",
    summary:
      "Urutan pengecekan 5 tahap soal serial gambar berurut: hitung unsur, arah gerak, sudut putar bertingkat, arsiran menempel, serta pola selang-seling 1-3-5 dan 2-4.",
    estimatedReadMinutes: 7,
    contentMarkdown: `## Strategi Menaklukkan Soal Figural Serial

Setiap soal berisi deretan **5 gambar berurutan** dengan satu kotak diganti tanda tanya (\`?\`). Biasanya ada **2 hingga 3 unsur berbeda** yang berubah dengan aturannya masing-masing.

## Lima Urutan Cek yang Disarankan

1. **Hitung Unsur Dulu:** Hitung jumlah sisi, titik, garis, pin, atau sektor — paling cepat menggugurkan pengecoh. Cek juga apakah jumlahnya naik **tiap 2 gambar** (\`1, 1, 2, 2, 3\`).
2. **Lacak Posisi & Lintasan:** Pilih **1 simbol paling mudah** (misal bintang $\\star$) dan catat arah gerak ($\\circlearrowright$ vs $\\circlearrowleft$) serta besar lompatannya (tetap \`1, 1, 1\` atau bertambah \`1, 2, 3, 4\`).
3. **Cek Rotasi & Orientasi:** Tentukan sudut putaran ($45^\\circ, 90^\\circ, 180^\\circ$) dan apakah unsur ganjil vs genap berputar ke arah berlawanan.
4. **Cek Warna / Arsiran:** Apakah arsiran bergantian hitam–putih, menempel di sudut tertentu, atau **menandai dua simbol yang baru saja bertukar tempat**.
5. **Waspadai Pola Khusus:** Deret berselang-seling (**1–3–5** dan **2–4**), pola berpasangan ($1 \\rightarrow 2$ identik dengan $3 \\rightarrow 4$), atau siklus berulang tiap 4 langkah (Gambar 5 sama persis dengan Gambar 1).

> **Tips Anti-Keliru:** Selalu manfaatkan **gambar sesudah tanda tanya** untuk menguji hipotesis jawabanmu, dan gunakan cara kerja **mundur** bila \`?\` berada pada Gambar 1!`,
    cheatsheetMarkdown: `### Cheatsheet Cepat Figural Serial

- **Lacak 1 Unsur Sampai Tuntas:** Jangan melihat semua simbol sekaligus! Fokus ke 1 tanda/simbol $\\rightarrow$ coret semua opsi yang salah $\\rightarrow$ baru cek unsur ke-2.
- **Kalau \`?\` di Gambar 4 atau 5, tetap cek Gambar 5!** Gambar setelah \`?\` adalah kunci verifikasi instan untuk lompatan \`1, 2, 3, 4\`.
- **Gambar 5 = Gambar 1?** Artinya periode siklus = 4 langkah!`,
  },
};
