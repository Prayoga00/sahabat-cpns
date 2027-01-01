export interface CuratedTwkModule {
  title: string;
  summary: string;
  estimatedReadMinutes: number;
  contentMarkdown: string;
  cheatsheetMarkdown: string;
}

/**
 * Kurasi 8 Modul Materi TWK SKD 2026 bersumber dari berkas Google Drive TWK
 * yang telah dikonversi ke Markdown lokal (`gdrive-pdf-to-markdown`).
 */
export const TWK_CURRICULUM_MATERIALS: Record<string, CuratedTwkModule> = {
  "twk-nasionalisme": {
    title: "Nasionalisme, Patriotisme & Cinta Tanah Air (TWK 2026)",
    summary:
      "Kesadaran memiliki bangsa, 7 pemikiran tokoh, bentuk nasionalisme, cita-cita & tujuan nasional, serta pembeda dengan patriotisme.",
    estimatedReadMinutes: 9,
    contentMarkdown: `## Fokus Nasionalisme di TWK (KepmenPAN-RB No. 674 Tahun 2026)

Materi nasionalisme mengukur kemampuan **memahami, menghayati, dan mengaktualisasikan** nilai nasionalisme melalui **cinta tanah air**, **kesadaran berbangsa dan bernegara**, **penghargaan terhadap keberagaman**, serta **komitmen menjaga persatuan dan kesatuan bangsa** untuk mewujudkan cita-cita dan tujuan nasional dengan tetap mempertahankan identitas nasional.

## Pengertian & Kata Kunci

Nasionalisme adalah **kesadaran yang menumbuhkan rasa memiliki** terhadap bangsa dan negara. Wujud utamanya: setia dan bangga pada negara, menghormati simbol kenegaraan, serta menjaga keutuhan wilayah.

## Tokoh dan Pemikirannya

| Tokoh | Inti Pemikiran | Kata Kunci |
|---|---|---|
| **Ernest Renan** | Bangsa lahir dari **kemauan untuk hidup bersama** dengan kenangan masa lalu dan tekad masa depan bersama | Kemauan bersama (_kehendak hidup bersama_) |
| **Benedict Anderson** | Bangsa adalah **komunitas yang dibayangkan**: tidak saling kenal semua, tetapi merasa senasib | Saudara sebangsa |
| **Hans Kohn** | Kesadaran memberi **kesetiaan tertinggi** kepada negara dan bangsa | Kesetiaan tertinggi |
| **Soekarno** | Perasaan satu sebagai satu bangsa dengan tanah air, bahasa, dan tujuan kemerdekaan yang sama | Bergerak bersama |
| **Ki Hajar Dewantara** | Cinta tanah air yang diwujudkan melalui **pendidikan, kebudayaan, dan pengabdian** (Taman Siswa 1922) | Pendidikan & budaya |
| **Otto Bauer** | Persatuan karakter yang tumbuh karena **persamaan nasib** dalam sejarah perjuangan | Susah bersama |
| **Ernest Gellner** | Gejala politik agar **batas budaya** suatu bangsa selaras dengan batas negaranya | Rumah budaya |

## Cita-Cita & Tujuan Nasional (Pembukaan UUD 1945)

- **Cita-cita nasional (Alinea ke-2):** Negara Indonesia yang **merdeka, bersatu, berdaulat, adil, dan makmur**.
- **Tujuan nasional (Alinea ke-4):** (1) Melindungi segenap bangsa dan seluruh tumpah darah Indonesia; (2) Memajukan kesejahteraan umum; (3) Mencerdaskan kehidupan bangsa; (4) Ikut melaksanakan ketertiban dunia.

## Tonggak Sejarah & Prinsip Nasionalisme

| Tonggak / Prinsip | Makna Penting |
|---|---|
| **20 Mei 1908 · Boedi Oetomo** | Gagasan dr. Wahidin Soedirohoesodo, didirikan dr. Soetomo & pelajar STOVIA (**Hari Kebangkitan Nasional**) |
| **28 Okt 1928 · Sumpah Pemuda** | Ikrar satu tanah air, satu bangsa, dan menjunjung bahasa persatuan Indonesia |
| **17 Agu 1945 · Proklamasi** | Puncak kemerdekaan dan berdirinya kedaulatan RI |
| **5 Prinsip Nasionalisme** | **Kesatuan** (keutuhan wilayah), **Kebebasan** (bebas beragama/berpendapat), **Kesetaraan** (setara di hukum), **Kepribadian & Jati Diri**, serta **Capaian Prestasi** |

## Enam Bentuk Nasionalisme

- **Kewarganegaraan (Sipil):** Berbasis partisipasi aktif warga negara tanpa memandang keturunan (terkait gagasan *Kontrak Sosial* Rousseau).
- **Etnis (Etnonasionalisme):** Berbasis asal-usul dan garis keturunan leluhur.
- **Romantik (Organik/Identitas):** Negara tumbuh dari jiwa bangsa; berisiko memicu klaim ras unggul jika berlebihan.
- **Budaya:** Diikat persamaan adat dan kebudayaan, bukan ras.
- **Kenegaraan:** Negara diletakkan di atas segalanya (rawan otoritarianisme/fasisme jika mematikan demokrasi).
- **Agama:** Diikat identitas keagamaan bersama.

## Perbandingan Nasionalisme, Cinta Tanah Air & Patriotisme

| Pembeda | Nasionalisme | Cinta Tanah Air | Patriotisme |
|---|---|---|---|
| **Inti** | Kesadaran menumbuhkan rasa memiliki terhadap bangsa | Perasaan alamiah karena lahir dan hidup di Indonesia | Kesediaan mengorbankan jiwa, raga, waktu, dan harta |
| **Sifat** | Pemikiran tentang jati diri & identitas | Emosional dan kultural; sukarela & ekspresif | Tindakan nyata di luar kewajiban |
| **Kalimat Penanda** | *"Saya cinta Indonesia."* | *"Saya bangga dengan identitas budaya Indonesia."* | *"Saya maju mempertahankan Indonesia."* |`,
    cheatsheetMarkdown: `### Cheatsheet Cepat Soal Nasionalisme

- **4 Pertanyaan Kunci Soal Kasus:** (1) Sejalan cita-cita nasional? (2) Identitas nasional terjaga? (3) Menghargai keberagaman & persatuan? (4) Tindakan nyata yang sah sesuai hukum?
- **Jebakan Tokoh:** **Renan** = kemauan hidup bersama; **Otto Bauer** = persamaan nasib; **Benedict Anderson** = *komunitas terbayang*; **Hans Kohn** = kesetiaan tertinggi kepada negara.
- **Politik Luar Negeri Bebas Aktif:** Non-blok, aktif mendukung perdamaian dan HAM (contoh: KAA 1955), namun tetap kritis menghadapi tantangan globalisasi (hoaks, polarisasi, pudarnya identitas).
- **Bedakan cepat:** Ide/kesadaran bangga = **Nasionalisme**; menjaga budaya/lingkungan/produk lokal = **Cinta Tanah Air**; rela berkorban saat negara terancam = **Patriotisme**.`,
  },

  "twk-integritas": {
    title: "Integritas, Nilai KPK, BerAKHLAK & Antikorupsi (TWK 2026)",
    summary:
      "Keselarasan pikiran-ucapan-tindakan, 9 nilai integritas KPK, 7 asas penyelenggaraan negara, BerAKHLAK, netralitas ASN, dan KKN.",
    estimatedReadMinutes: 8,
    contentMarkdown: `## Fokus Integritas di TWK (KepmenPAN-RB No. 674 Tahun 2026)

Materi integritas menilai kemampuan **memahami dan menerapkan keselarasan pikiran, perkataan, sikap, dan tindakan** berlandaskan **kejujuran, tanggung jawab, konsistensi, keteguhan moral, dan komitmen** terhadap kepentingan bangsa.

> **Inti Integritas:** Satu kata satu perbuatan — tetap memegang aturan yang benar bahkan ketika tidak ada orang yang mengawasi.

## Sembilan Nilai Integritas KPK (UU No. 30 Tahun 2002)

| Kelompok | Nilai | Makna Praktis |
|---|---|---|
| **Nilai Inti** | **Jujur, Tanggung Jawab, Disiplin** | Tidak curang/bohong, berani menanggung akibat & amanah, taat aturan dan waktu |
| **Etos Kerja** | **Mandiri, Kerja Keras, Sederhana** | Berinisiatif tanpa disuruh, gigih menuntaskan target, hidup sesuai kebutuhan bukan gengsi |
| **Nilai Sikap** | **Berani, Peduli, Adil** | Berani menolak penyimpangan walau sendirian, berempati membantu, tidak pilih kasih |

## Teladan Integritas Tokoh Bangsa

- **Soekarno:** Berani & peduli memperjuangkan kemerdekaan meski diasingkan; kerja keras membangkitkan persatuan.
- **Mohammad Hatta:** Kerja keras merumuskan naskah Proklamasi dan menjaga konsistensi prinsip demokrasi ekonomi.
- **Agus Salim:** Teladan **sederhana** dan **mandiri** (hidup berpindah kontrakan dan mengenakan jas sederhana bertambal jahitan).
- **Baharuddin Lopa:** Teladan **jujur, disiplin, adil**, menolak segala bentuk gratifikasi dan tidak memihak kawan atau kerabat dalam penegakan hukum.

## 7 Asas Penyelenggaraan Negara (UU No. 28 Tahun 1999)

| Asas | Penjelasan |
|---|---|
| **Kepastian Hukum** | Mengutamakan landasan peraturan perundang-undangan dan kesamaan di mata hukum |
| **Tertib Penyelenggaraan** | Menjadi landasan keteraturan, keserasian, dan keseimbangan |
| **Kepentingan Umum** | Mendahulukan kesejahteraan masyarakat banyak secara aspiratif |
| **Keterbukaan** | Membuka hak publik memperoleh informasi yang benar, jujur, dan tidak diskriminatif |
| **Proporsionalitas** | Keseimbangan antara hak dan kewajiban penyelenggara negara |
| **Profesionalitas** | Mengutamakan keahlian berlandaskan kode etik dan peraturan |
| **Akuntabilitas** | Setiap hasil kegiatan harus dapat dipertanggungjawabkan kepada rakyat |

## Nilai Dasar ASN: BerAKHLAK & Netralitas

- **Berorientasi Pelayanan:** Ramah, cekatan, solutif, memperbaiki mutu layanan.
- **Akuntabel:** Jujur, cermat, bertanggung jawab, **menolak gratifikasi dan KKN**.
- **Kompeten:** Terus belajar dan membantu rekan menyelesaikan tugas tuntas.
- **Harmonis · Loyal · Adaptif · Kolaboratif:** Toleran menjaga kerukunan, menjaga rahasia negara/instansi, adaptif digital, serta terbuka bersinergi lintas unit.
- **Netralitas ASN:** Menjaga jarak dari politik praktis, melayani publik secara adil, dan mengambil keputusan objektif berbasis **sistem merit** tanpa intervensi partai penguasa maupun oposisi.

## Korupsi, Kolusi, dan Nepotisme (KKN)

- **Korupsi (UU No. 31 Tahun 1999):** Perbuatan menguntungkan diri sendiri/orang lain dengan **menyalahgunakan wewenang** yang merugikan keuangan negara — mencakup 7 kelompok: *kerugian keuangan negara, suap, penggelapan dalam jabatan, pemerasan, perbuatan curang, benturan kepentingan, dan gratifikasi*.
- **Kolusi (UU No. 28 Tahun 1999):** Persekongkolan/kerja sama rahasia melawan hukum demi keuntungan pribadi yang merugikan negara.
- **Nepotisme:** Mengutamakan keluarga, teman kampus (fanatisme sempit almamater), teman organisasi/partai (fanatisme sempit organisasi), atau satu instansi (fanatisme sempit instansi) di atas kepentingan publik.`,
    cheatsheetMarkdown: `### Cheatsheet Cepat Soal Integritas

- **4 Langkah Analisis Kasus Integritas:**
  1. Apakah pikiran, ucapan, dan tindakan tokohnya selaras?
  2. Nilai inti/etos/sikap KPK atau nilai **BerAKHLAK** mana yang sedang diuji?
  3. Adakah konflik kepentingan, gratifikasi, atau fanatisme kelompok/kroni yang wajib ditolak?
  4. Pilih opsi yang **tetap sesuai aturan** dan **mendahulukan kepentingan umum**.
- **Jebakan Soal BerAKHLAK:** Memberi atau menerima "uang terima kasih" setelah layanan selesai = pelanggaran nilai **Akuntabel** & **gratifikasi**, harus ditolak sopan; menyebar dokumen kantor ke grup keluarga = melanggar nilai **Loyal**.`,
  },

  "twk-bela-negara": {
    title: "Bela Negara, Astagatra & Wawasan Nusantara (TWK 2026)",
    summary:
      "Sejarah Hari Bela Negara 19 Desember 1948, 5 nilai dasar bela negara, Pasal 27(3) & 30, UU No. 23/2019, dan Ketahanan Nasional.",
    estimatedReadMinutes: 8,
    contentMarkdown: `## Fokus Bela Negara di TWK (KepmenPAN-RB No. 674 Tahun 2026)

Mengukur kemampuan memahami dan mengaktualisasikan **lima nilai dasar bela negara** sesuai peran, tanggung jawab, dan peraturan perundang-undangan demi menjaga **kedaulatan negara, keutuhan wilayah, dan keselamatan bangsa**.

> **Gampangnya:** Bela negara **tidak harus angkat senjata** — bekerja jujur, taat hukum, menjaga lingkungan, dan melawan hoaks sesuai profesi juga wujud bela negara.

## Sejarah Hari Bela Negara (19 Desember 1948)

Pada **Agresi Militer Belanda II** (19 Desember 1948), ibu kota Yogyakarta diduduki dan pemimpin negara ditawan. Agar pemerintahan tidak kosong dan dunia internasional tahu RI masih berdaulat, dibentuk **Pemerintah Darurat Republik Indonesia (PDRI)** di Bukittinggi (diumumkan di Halaban, 22 Desember 1948) yang dipimpin **Syafruddin Prawiranegara**. Tanggal 19 Desember ditetapkan sebagai Hari Bela Negara lewat **Keppres No. 28 Tahun 2006**.

## Lima Nilai Dasar Bela Negara (UU No. 23 Tahun 2019)

| Nilai Dasar | Kata Kunci & Aktualisasi |
|---|---|
| **1. Cinta Tanah Air** | Melestarikan lingkungan hidup, mencintai/memakai **produk karya anak bangsa**, memahami ruang wilayah, menjaga nama baik bangsa |
| **2. Sadar Berbangsa & Bernegara** | Disiplin, bertanggung jawab, menghormati keanekaragaman, mendahulukan **kepentingan umum**, gotong royong |
| **3. Setia pada Pancasila** | Menjalankan kewajiban agama, mengamalkan dan meyakini Pancasila sebagai perekat, bermusyawarah, menjunjung HAM |
| **4. Rela Berkorban** | Menyumbangkan waktu, tenaga, pikiran, bertindak aktif sesuai profesi tanpa pamrih saat masyarakat/negara membutuhkan |
| **5. Kemampuan Awal Bela Negara** | Menjaga kesehatan fisik-mental (EQ & IQ), kepekaan **deteksi dini** ancaman, serta pemberdayaan sumber daya alam |

## Dasar Hukum & Bentuk Keikutsertaan

- **Pasal 27 ayat (3) UUD 1945:** *"Setiap warga negara berhak dan wajib ikut serta dalam upaya pembelaan negara."*
- **Pasal 30 ayat (1)–(2) UUD 1945:** Usaha pertahanan dan keamanan dijalankan melalui sistem **Sishankamrata** (TNI & Polri sebagai kekuatan utama, rakyat sebagai kekuatan pendukung).
- **4 Cara Keikutsertaan (Pasal 6 ayat 2 UU No. 23 Tahun 2019):** (1) Pendidikan kewarganegaraan; (2) Pelatihan dasar kemiliteran wajib; (3) Pengabdian sebagai prajurit TNI; (4) **Pengabdian sesuai profesi**.
- **Bentuk:** **Fisik** (menghadapi ancaman militer), **Nonfisik** (taat hukum, profesional, bayar pajak), serta **Era Digital** (berpikir kritis, literasi digital, menolak hoaks dan serangan siber).

## Ketahanan Nasional (Astagatra) & Wawasan Nusantara

- **Ketahanan Nasional:** Kondisi dinamis bangsa berisi **keuletan** dan **ketangguhan** menghadapi ancaman. Dibentuk oleh **Astagatra (8 unsur)**:
  - **Trigatra (3 alamiah):** Letak geografis, kekayaan sumber daya alam, dan sumber daya manusia (demografi).
  - **Pancagatra (5 sosial):** **Ipoleksosbudhankam** (Ideologi, Politik, Ekonomi, Sosial Budaya, Pertahanan & Keamanan).
- **Wawasan Nusantara:** Cara pandang dan sikap bangsa Indonesia bahwa seluruh kepulauan Nusantara adalah **satu kesatuan wilayah**, menjadi rambu-rambu pemerataan ekonomi, pemilu *luber jurdil*, serta pelestarian budaya.`,
    cheatsheetMarkdown: `### Cheatsheet Cepat Soal Bela Negara

- **Pasal 27 ayat (3) vs Pasal 30 ayat (1):** Kata kunci Pasal 27(3) = **pembelaan negara**; Pasal 30(1) = **pertahanan dan keamanan (Sishankamrata)**.
- **Astagatra:** **Tri** = Geografi + SDA + Demografi; **Panca** = **Ipoleksosbudhankam**.
- **Pembeda konsep:** **Wawasan Nusantara** = *cara pandang* persatuan wilayah; **Ketahanan Nasional** = *kondisi kuat/daya tahan* bangsa.
- **Pelengkap (bukan 5 nilai dasar):** *Semangat mewujudkan negara berdaulat, adil, dan makmur* (*tata kelola pemerintahan yang bersih dan baik*, kedaulatan rakyat, nilai juang 1945) adalah konteks pelengkap, jangan tertukar saat soal menanyakan 5 nilai dasar UU No. 23/2019.`,
  },

  "twk-empat-konsensus": {
    title: "Empat Konsensus Kebangsaan (Pancasila, UUD, Bhinneka, NKRI)",
    summary:
      "Landasan nilai Sila 1–5, kausalitas & tingkat nilai Pancasila, kesepakatan dasar UUD, prinsip Bhinneka Tunggal Ika, hingga Deklarasi Djuanda & AGHT.",
    estimatedReadMinutes: 11,
    contentMarkdown: `## Fokus Empat Konsensus Kebangsaan di TWK

Empat konsensus merupakan kesepakatan luhur bangsa Indonesia: **Pancasila** (dasar & ideologi negara), **UUD NRI Tahun 1945** (hukum dasar tertulis), **Bhinneka Tunggal Ika** (semboyan persatuan dalam keberagaman), dan **NKRI** (bentuk negara kesatuan).

## 1. Pancasila: Kedudukan, Asal Mula & Pengamalan

- **Piagam Jakarta (22 Juni 1945):** Perubahan 7 kata pada sila pertama demi menjaga **persatuan** dan kepentingan seluruh bangsa di atas golongan.
- **Kedudukan & Fungsi:** Pandangan hidup (etika moral), Dasar negara (*sumber dari segala sumber hukum*), dan Ideologi terbuka (dimensi **realitas, idealitas, fleksibilitas**).
- **Kausalitas (Notonagoro):** **Materialis** (nilai budaya bangsa sendiri), **Formalis** (rumusan sidang BPUPKI & Pembukaan), **Efisien** (pengesahan PPKI), **Finalis** (tujuan kesepakatan pendiri bangsa).
- **Tiga Tingkat Nilai:** **Dasar** (Sila 1–5 hakiki), **Instrumental** (UUD, Tap MPR, UU, PP, Perpres, Perda), **Praksis** (pelaksanaan sehari-hari).
- **Makna Garuda Pancasila:** **17** bulu sayap, **8** bulu ekor, **19** bulu pangkal ekor, **45** bulu leher (\`17-8-1945\`).

| Sila | Hubungan Utama | Indikator Kasus TWK |
|---|---|---|
| **Sila 1** | Individu ↔ Tuhan | Toleransi beragama, bebas beribadah, tidak memaksakan agama |
| **Sila 2** | Individu ↔ Sesama | Persamaan derajat, kemanusiaan, membela keadilan, anti semena-mena |
| **Sila 3** | Individu ↔ Negara | Persatuan di atas golongan, cinta tanah air, menjaga keutuhan bangsa |
| **Sila 4** | Individu ↔ Pemerintahan | Musyawarah mufakat, pemilu, tidak memaksakan kehendak, tanggung jawab |
| **Sila 5** | Individu ↔ Masyarakat | Keseimbangan hak & kewajiban, adil, bekerja keras, hemat, anti pemerasan |

## 2. UUD 1945: Struktur, Amandemen & Pasal Strategis

- **Susunan Pasca-Amandemen I–IV (1999–2002):** 16 Bab, 37 Pasal resmi (21 Bab dan 73 Pasal bila menghitung pasal sisipan), 3 Pasal Aturan Peralihan, 2 Pasal Aturan Tambahan.
- **5 Kesepakatan Dasar Amandemen:** (1) Tidak mengubah Pembukaan; (2) Mempertahankan NKRI; (3) Mempertegas sistem presidensial; (4) Meniadakan Penjelasan (substansi normatif masuk ke pasal); (5) Dilakukan secara **adendum**.
- **Pasal 33, BUMN & Danantara:** Bumi, air, dan cabang produksi vital dikuasai negara; pengelolaan strategis termasuk BUMN dan investasi dividen melalui **Danantara** (Daya Anagata Nusantara) diarahkan untuk kemakmuran rakyat.

## 3. Bhinneka Tunggal Ika & Integrasi Nasional

Semboyan dari **Kitab Sutasoma** karya Mpu Tantular berprinsip **titik temu bersama** (mencari persamaan), **inklusif**, **universal**, dan **konvergen**.

| Tantangan Keberagaman | Makna |
|---|---|
| **Stereotip** | Pemberian cap/prasangka subjektif pada kelompok tertentu |
| **Etnosentrisme** | Menilai budaya lain dengan standar budayanya lalu merendahkan |
| **Primordialisme** | Mendahulukan suku/kelompok asal di atas kepentingan bangsa |
| **Xenofobia** | Ketakutan/ketidaksukaan berlebihan terhadap orang atau hal asing |
| **Radikalisme** | Upaya mengubah tata negara secara drastis/anarkis (dicegah lewat *kesiapsiagaan nasional, kontra-radikalisasi, dan deradikalisasi*) |

## 4. NKRI, Deklarasi Djuanda & Kewarganegaraan

- **Karakteristik NKRI:** **Unitarisme** (wewenang daerah berasal dari pusat via otonomi), **Negara Hukum (*Rechtsstaat*)**, dan **Wawasan Nusantara**.
- **Deklarasi Djuanda (1957) → UNCLOS 1982:** Laut antarpulau adalah wilayah kedaulatan Indonesia (**negara kepulauan**), bukan perairan bebas internasional — landasan TNI AL & Bakamla menjaga kedaulatan laut.
- **AGHT:** **Ancaman** (terorisme, separatisme), **Gangguan** (kejahatan siber, perang asimetris), **Hambatan** (korupsi, SDM lemah), **Tantangan** (globalisasi, kecerdasan buatan).
- **Kewarganegaraan:** *Ius sanguinis* (keturunan), *Ius soli* (tempat lahir), *Apatride* (tanpa kewarganegaraan), *Bipatride* (ganda), *Stelsel aktif* (mengajukan diri), *Stelsel pasif* (otomatis), dan hak *Repudiasi* (menolak).`,
    cheatsheetMarkdown: `### Cheatsheet Cepat Empat Konsensus

- **Trik Sila 1–5 Cepat:** Lihat siapa berinteraksi dengan siapa: ibadah = **1**; tolong/martabat manusia = **2**; cinta tanah air/persatuan = **3**; rapat/voting/musyawarah = **4**; pemerataan/keseimbangan hak-kewajiban/tidak boros = **5**.
- **Jadwal Amandemen I–IV:** **I** (19 Okt 1999: maks 2 periode), **II** (18 Agu 2000: HAM & Pemda), **III** (9 Nov 2001: Struktur lembaga & MK/DPD), **IV** (10 Agu 2002: DPA dihapus, pendidikan 20%, ekonomi).
- **Jangan Tertukar:** Menguji **UU vs UUD** = **MK** (Pasal 24C); Menguji **Perda/PP/Perpres vs UU** = **MA** (Pasal 24A).`,
  },

  "twk-bahasa-indonesia": {
    title: "Bahasa Indonesia, Kalimat Efektif, EYD V & Literasi Teks",
    summary:
      "Kedudukan Bahasa Nasional vs Negara, 5 syarat kalimat efektif, 150 kata baku EYD V, huruf kapital/miring/tanda baca, serta ide pokok & kesimpulan.",
    estimatedReadMinutes: 12,
    contentMarkdown: `## Fokus Bahasa Indonesia (KepmenPAN-RB No. 674 Tahun 2026)

Menilai dua aspek utama: **kebahasaan** (aturan baku EYD V & KBBI) dan **berbahasa** (memahami, menggunakan, mengevaluasi, serta merefleksikan isi teks) dalam posisi bahasa Indonesia sebagai **bahasa nasional** dan **bahasa negara**.

## Bagian 1 · Kedudukan dan Fungsi Bahasa Indonesia

| Kedudukan | Dasar & Tanggal | Fungsi Utama |
|---|---|---|
| **Bahasa Nasional** | **Sumpah Pemuda** (28 Okt 1928) | (1) Lambang kebanggaan nasional; (2) Lambang identitas nasional; (3) Alat pemersatu; (4) Alat perhubungan antarbudaya & antardaerah |
| **Bahasa Negara** | **Pasal 36 UUD 1945** (18 Agu 1945), UU No. 24/2009, Perpres 63/2019 | (1) Bahasa resmi kenegaraan; (2) Bahasa pengantar pendidikan; (3) Bahasa perhubungan tingkat nasional (pemerintahan & pembangunan); (4) Pengembangan budaya & iptek |
| **Bahasa Daerah** | **Pasal 32 ayat (2) UUD 1945** | Lambang kebanggaan/identitas daerah, komunikasi keluarga, dan penyumbang kosakata bahasa nasional |

## Bagian 2 · Lima Ciri Kalimat Efektif

| Ciri | Aturan & Jebakan Umum | Contoh Perbaikan |
|---|---|---|
| **1. Kesepadanan** | Wajib memiliki Subjek (S) + Predikat (P); hindari kata depan (*bagi, untuk, menurut, dalam*) di depan subjek dan *yang* di depan predikat | ~~Bagi warga mendapat bantuan~~ → **Warga mendapat bantuan** |
| **2. Kehematan** | Hindari **jamak ganda** (*para petani-petani*) dan **sinonim ganda** (*agar supaya, demi untuk, sejak dari, adalah merupakan, membahas tentang*) | ~~Sejumlah daerah-daerah~~ → **Sejumlah daerah** |
| **3. Kesejajaran** | Bentuk kata dalam perincian harus seragam (\`me-\` dengan \`me-\`, \`di-\` dengan \`di-\`) | **mengawasi, menindak, dan mencegah** (bukan *penindakan*) |
| **4. Ketegasan** | Menonjolkan inti dengan posisi awal, partikel \`-lah/-kah\`, atau *bukan ..., melainkan ...* | *Bukan hanya faktor cuaca, melainkan juga kerusakan hutan.* |
| **5. Kelogisan** | Makna masuk akal dan tidak ambigu | ~~Waktu dan tempat kami persilakan~~ → **Bapak Ketua kami persilakan** |

## Bagian 3 · Kaidah EYD Edisi V & Kata Baku Pilihan

- **Pola Kata Baku:** \`aktif\` (*bukan aktip*), \`napas\` (*nafas*), \`risiko\` (*resiko*), \`praktik\` (*praktek*), \`ekstrem\` (*ekstrim*), \`kualitas\` (*kwalitas*), \`kuitansi\` (*kwitansi*), \`imbau\` (*himbau*), \`analisis\` (*analisa*), \`hipotesis\` (*hipotesa*), \`amendemen\` (*amandemen*), \`antre\` (*antri*), \`apotek\` (*apotik*), \`autentik\` (*otentik*), \`cedera\` (*cidera*), \`efektif\` (*efektip*), \`hakikat\` (*hakekat*), \`hierarki\` (*hirarki*), \`izin\` (*ijin*), \`jadwal\` (*jadual*), \`karier\` (*karir*), \`kedaluwarsa\` (*kadaluarsa*), \`konkret\` (*konkrit*), \`lembap\` (*lembab*), \`memengaruhi\` (*mempengaruhi*), \`mengonsumsi\` (*mengkonsumsi*), \`nasihat\` (*nasehat*), \`objek\` (*obyek*), \`provinsi\` (*propinsi*), \`respons\` (*respon*), \`saksama\` (*seksama*), \`sekadar\` (*sekedar*), \`standar\` (*standart*), \`survei\` (*survey*), \`tolok ukur\` (*tolak ukur*), \`utang\` (*hutang*), \`wali kota\` (*walikota*).
- **Huruf Kapital:** Dipakai pada jabatan/gelar yang diikuti **nama orang/daerah/instansi** (*Gubernur Aceh*, *Menteri Pertanian*), sapaan langsung (*Pak Menteri*, *Ibu*), nama geografi spesifik (*Sungai Batang Anai*), serta kata **Anda**. **Tidak** kapital untuk jabatan berdiri sendiri (*ia ingin menjadi gubernur*), arah mata angin tanpa nama wilayah (*barat Sumatra*), nama jenis (*jeruk bali, 220 volt*), dan kata tugas judul (*dan, di, ke, dari, tentang*).
- **Imbuhan & Gabungan Kata:** Bentuk terikat serangkai (\`pascabencana, antarprovinsi, nonaktif\`), memakai tanda hubung sebelum kapital/asing (\`non-ASEAN, pasca-karantina\`); gabungan dengan **awalan + akhiran sekaligus** ditulis serangkai (**ditindaklanjuti, pertanggungjawaban**), sedangkan satu imbuhan saja dipisah (**tindak lanjuti, bertanggung jawab**).
- **Kata Depan vs Awalan:** **di** tempat dipisah (\`di gudang, di atas\`), awalan pasif **di-** dirangkai (\`disalurkan\`). Partikel \`pun\` dipisah (*apa pun, satu kali pun*) kecuali 12 konjungsi padu (*adapun, meskipun, walaupun, sekalipun* bermakna meskipun).
- **Singkatan, Angka & Tanda Baca:** Lembaga tanpa titik (\`DPR, KPU, BUMN\`), singkatan umum >2 huruf satu titik (\`dkk., dst.\`), 2 huruf titik per huruf (\`a.n., s.d.\`), akronim bukan nama diri huruf kecil (\`pemilu, puskesmas\`); angka awal kalimat diubah/didahului *sebanyak*; koma dipakai sebelum pertentangan (*tetapi, melainkan, sedangkan*), setelah anak kalimat di awal, serta mengapit aposisi.

## Bagian 4 & 5 · Ide Pokok dan Kesimpulan Teks

- **Ide Pokok:** Inti satu paragraf (*Deduktif* di awal, *Induktif* di akhir berpenanda *jadi/oleh karena itu/dengan demikian*, *Campuran* di awal dan ditegaskan kembali di akhir). Gunakan teknik *skimming*: cek judul, kata yang diulang, kalimat pertama & terakhir.
- **Kesimpulan:** Inti **seluruh bacaan** lewat metode **Deduksi** (masalah → data → solusi), **Analogi** (perbandingan), atau **Korelasi** (sebab → akibat). Hindari jawaban yang **terlalu sempit** (hanya satu rincian), **terlalu luas**, atau mengandung **informasi baru di luar teks**.`,
    cheatsheetMarkdown: `### Cheatsheet Cepat Bahasa Indonesia (EYD V)

- **Kalimat Efektif 5 Detik:** (1) Ada **S + P** (buang *bagi/menurut/yang* salah posisi)? (2) Coret **kata ganda** (*agar supaya, para ...-para*)! (3) Cek **kesetaraan imbuhan** (\`me-\`/\`di-\`)!
- **Trik Kata Baku HOTS:** Ingat luluh KPTS (\`memengaruhi, mengonsumsi, menerjemahkan\`), akhiran \`-is/-sis\` (\`analisis, hipotesis\`), serta \`-ek/-ef\` (\`praktik, apotek, konkret, efektif\`).
- **Trik \`di\` & Gabungan:** Bisa diubah jadi \`me-\`? Berarti disambung (\`diserap\`). Gabungan punya **awalan + akhiran sekaligus**? Serangkai (\`ditindaklanjuti\`); cuma satu? Pisah (\`tindak lanjuti\`).
- **Trik Kesimpulan:** Coret opsi yang menyebut angka tunggal sempit atau menambah asumsi baru di luar bacaan!`,
  },

  "twk-checks-and-balances": {
    title: "Saling Mengawasi dan Mengimbangi Antarlembaga Negara (TWK 2026)",
    summary:
      "Trias Politika Locke vs Montesquieu, praja kekuasaan, perubahan pra/pasca-amandemen UUD 1945, hak DPR, uji materi MA/MK, Pasal 7A–7B, dan kontrol publik.",
    estimatedReadMinutes: 10,
    contentMarkdown: `## Konsep Saling Mengawasi dan Mengimbangi Antarlembaga

Prinsip **saling mengawasi dan mengimbangi** adalah mekanisme konstitusional antarlembaga negara untuk mencegah pemusatan kekuasaan (*"Kekuasaan cenderung korup, kekuasaan mutlak pasti korup secara mutlak"* — Lord Acton) dan mencegah penyalahgunaan wewenang maupun pemakaian kewenangan sah untuk tujuan menyimpang. Prinsip ini bukan tujuan negara, melainkan **instrumen demokrasi konstitusional**.

## Trias Politika & Model Pembagian Kekuasaan

- **John Locke (*Dua Risalah Pemerintahan*):** Legislatif, Eksekutif (termasuk yudikatif), Federatif (hubungan luar negeri).
- **Montesquieu (*Jiwa Hukum*):** Legislatif (pembuat aturan), Eksekutif (pelaksana aturan), **Yudikatif berdiri sendiri** (pengadil perkara).
- **Praja Kekuasaan:** *Eka* (1 badan/otokrasi) · *Dwi* (2 badan, Frank J. Goodnow: politik & administrasi) · *Tri* (3 badan) · *Catur* (4 badan, Van Vollenhoven: perundang-undangan, pemerintahan, kepolisian, peradilan) · *Panca* (5 badan, Le Maire menambah kesejahteraan umum).
- **Vertikal vs Horizontal:** Pembagian kekuasaan (*distribution of power*) bersifat **vertikal** dari lembaga tertinggi ke bawah (pra-amandemen), sedangkan pemisahan kekuasaan (*separation of power*) bersifat **horizontal** sejajar dan saling mengimbangi (pasca-amandemen).

## Transformasi Pra vs Pasca-Amandemen UUD 1945

| Aspek | Sebelum Amandemen | Sesudah Amandemen |
|---|---|---|
| **Supremasi** | Supremasi MPR (lembaga tertinggi) | **Supremasi Konstitusi**; semua lembaga negara sederajat |
| **Presiden** | Dipilih MPR & mandataris MPR (dominasi eksekutif) | **Dipilih langsung rakyat** (Pasal 6A), maksimal 2 periode |
| **Pembentukan UU** | Dipegang Presiden | **Dipegang DPR** (Pasal 20 ayat 1), dibahas & disetujui bersama Presiden |
| **Struktur Lembaga** | MPR tertinggi; ada DPA | Lahir **DPD, MK, KY**; DPA dihapus |

## Peta Lembaga Utama & Mekanisme Saling Mengawasi

- **Lembaga Utama (Primer):** Presiden, DPR, DPD, MPR, MA, MK, BPK.
- **Lembaga Penunjang:** KY (penegak etika kehakiman, bukan pengadil perkara), TNI, Polri, kementerian, Wantimpres; plus pers sebagai **pilar keempat demokrasi**.

| Mekanisme | Interaksi Saling Mengimbangi Antarlembaga |
|---|---|
| **Pembentukan UU & Perppu** | RUU dibahas bersama DPR & Presiden; jika disetujui bersama dan **> 30 hari** tak disahkan Presiden tetap sah menjadi UU (Pasal 20 ayat 5). Perppu wajib disetujui DPR atau harus dicabut (Pasal 22). Presiden tidak dapat membubarkan DPR (**Pasal 7C**) |
| **Hak DPR vs Anggota DPR** | **Hak Lembaga (Pasal 20A):** Interpelasi (bertanya), Angket (menyelidiki), Menyatakan Pendapat. **Hak Anggota:** mengajukan usul RUU, bertanya, imunitas, protokoler, dll. |
| **Pengampunan (Pasal 14)** | **Grasi & Rehabilitasi** dengan pertimbangan **MA**; **Amnesti & Abolisi** dengan pertimbangan **DPR** |
| **Uji Materi Peraturan** | **MA** (Pasal 24A) menguji aturan di bawah UU vs UU; **MK** (Pasal 24C) menguji UU vs UUD |
| **Pengisian Jabatan** | Hakim Agung diusul **KY** → disetujui **DPR** → ditetapkan **Presiden**; 9 Hakim MK = 3 MA + 3 DPR + 3 Presiden; BPK dipilih DPR dengan pertimbangan DPD |
| **Pemberhentian Presiden (Pasal 7A–7B)** | Kombinasi **Pemakzulan + Pengadilan Khusus**: Usulan **DPR** (kuorum 2/3, setuju 2/3) → pembuktian hukum di **MK** (maks 90 hari) → usul DPR ke **MPR** → sidang MPR (kuorum 3/4, setuju 2/3) dalam 30 hari |

## Kontrol Publik & Saling Mengawasi ala Pancasila

Rakyat mengawasi kekuasaan melalui **Pemilu (Luber Jurdil)**, media massa, partai politik (komunikasi, sosialisasi, rekrutmen, pengatur konflik), dan penyampaian aspirasi secara sah — dijiwai norma fundamental **Pancasila**, musyawarah mufakat, serta gotong royong.`,
    cheatsheetMarkdown: `### Cheatsheet Cepat Soal Saling Mengawasi & Mengimbangi

- **Jebakan Paling Sering (Benar vs Salah):**
  - *MPR masih lembaga tertinggi?* **SALAH** (kini sederajat).
  - *KY pelaku kekuasaan kehakiman?* **SALAH** (pelaku = **MA & MK**; KY = pengawas etika & pengusul hakim agung).
  - *DPD ikut memutuskan semua UU?* **SALAH** (dua kamar terbatas: hanya membahas & mengawasi UU otonomi daerah, tidak memutuskan).
  - *Grasi ke DPR?* **SALAH** (**Grasi & Rehabilitasi → MA**; **Amnesti & Abolisi → DPR**).
- **Alur Pemberhentian Presiden (Pasal 7B):** **DPR (2/3) → MK (maks 90 hari) → DPR → MPR (hadir 3/4, setuju 2/3 dalam 30 hari)** — gabungan keputusan politik + hukum.`,
  },

  "twk-tata-negara-hubungan-internasional": {
    title: "Tata Negara & Hubungan Internasional RI (TWK 2026)",
    summary:
      "Kewenangan Presiden, KY, MA, MK, Jaksa, politik luar negeri Bebas Aktif, ASEAN (11 negara & MEA), Pasukan Garuda, UNHCR, OPEC, dan APEC.",
    estimatedReadMinutes: 9,
    contentMarkdown: `## Bagian 1 · Tata Negara & Kekuasaan Lembaga

Tata negara memetakan pembagian wewenang antar-lembaga agar tidak saling melampaui batas konstitusi.

### Presiden (Kepala Pemerintahan & Kepala Negara)

- **Sebagai Kepala Pemerintahan:** Memegang pemerintahan (Pasal 4), mengajukan RUU/APBN, menetapkan PP dan Perppu, mengangkat/memberhentikan menteri.
- **Sebagai Kepala Negara:** Menyatakan perang/damai/perjanjian (persetujuan DPR), mengangkat duta/konsul (pertimbangan DPR), grasi/rehabilitasi (MA), amnesti/abolisi (DPR), pemegang kekuasaan tertinggi AD/AL/AU.
- **Bila Presiden & Wapres Berhalangan Bersamaan (Pasal 8):** Tugas dijalankan kolektif oleh **Mendagri, Menlu, dan Menhan** hingga MPR memilih pengganti.

### Kekuasaan Yudikatif & Penegak Hukum

| Lembaga | Peran & Kewenangan Utama |
|---|---|
| **Komisi Yudisial (KY · Pasal 24B)** | Mengusulkan **hakim agung & hakim ad hoc** ke DPR, menjaga kode etik/martabat hakim bersama MA, memeriksa laporan pelanggaran. **Batas:** tidak berwenang mengubah/membatalkan isi putusan hakim |
| **Mahkamah Agung (MA · Pasal 24A)** | Peradilan tertinggi 4 lingkungan (**Umum, Agama, Militer, TUN**); memeriksa **kasasi** (penerapan hukum) dan **PK**, pengawasan internal, serta menguji peraturan di bawah UU vs UU *(Perkara pidana tertentu seperti putusan bebas tidak dapat dikasasi sesuai KUHAP baru)* |
| **Mahkamah Konstitusi (MK · Pasal 24C)** | Putusan **final**: (1) Uji **UU vs UUD**; (2) Sengketa kewenangan lembaga; (3) Pembubaran **partai politik** (bukan ormas); (4) Perselisihan hasil pemilu; + wajib memutus pendapat DPR soal pelanggaran Presiden |
| **Kejaksaan (Jaksa)** | Di luar MA (eksekutif penuntutan): melimpahkan berkas, membuat surat dakwaan & menuntut di sidang, serta mengeksekusi putusan berkekuatan hukum tetap |

## Bagian 2 · Hubungan Internasional & Politik Bebas Aktif

Berlandaskan **Pancasila** (Sila 2–3), **Pembukaan UUD 1945 Alinea 1 & 4**, dan **UU No. 37 Tahun 1999**:

- **Bebas Aktif (*Mendayung antara Dua Karang*, Moh. Hatta, 2 Sept 1948):** **Bebas** tidak memihak blok militer/kekuatan dunia; **Aktif** ikut menciptakan perdamaian abadi (**bukan pasif/netral**).

| Organisasi / Misi | Peran & Fakta Kunci untuk TWK |
|---|---|
| **ASEAN (8 Agu 1967)** | Deklarasi Bangkok (5 pendiri: ID, MY, TH, SG, PH), Piagam ASEAN 2007; kini **11 anggota** (Timor-Leste bergabung 2025). Berpilar **Politik-Keamanan, MEA, Sosial-Budaya** dengan prinsip **musyawarah** |
| **MEA (Masyarakat Ekonomi ASEAN)** | Pasar & basis produksi tunggal sejak **31 Des 2015** (mengurangi hambatan tarif & non-tarif, perkuat daya saing UMKM) |
| **Pasukan Garuda (KONGA)** | Pasukan penjaga perdamaian PBB dari TNI sejak **1957**; netral menjaga mandat PBB dan warga sipil |
| **UNHCR (Pengungsi PBB)** | Didirikan 1950; melindungi pengungsi & pencari suaka (larangan pengembalian paksa pengungsi ke wilayah berbahaya). RI bukan pihak Konvensi 1951, namun memberi penampungan kemanusiaan sementara (**Perpres No. 125/2016**) |
| **OPEC** | Penyekspor minyak bumi (Baghdad 1960). RI gabung **1962**, nonaktif 2008/2009, aktif Jan 2016, lalu **membekukan keanggotaan Nov 2016** akibat kuota pemangkasan produksi ~5% |
| **APEC** | Forum kerja sama ekonomi Asia-Pasifik beranggotakan **21 ekonomi** berprinsip **konsensus, sukarela, dan tidak mengikat** |`,
    cheatsheetMarkdown: `### Cheatsheet Cepat Tata Negara & Hubungan Internasional

- **Trias Pelaksana Tugas Saat Presiden & Wapres Kosong:** **Mendagri + Menlu + Menhan**.
- **Alur Peradilan Umum:** Pengadilan Negeri (PN, tingkat I) → Pengadilan Tinggi (PT, **banding** fakta) → Mahkamah Agung (MA, **kasasi** penerapan hukum & PK).
- **Pembubaran Organisasi:** Partai politik dibubarkan lewat putusan **MK** (bukan ormas!).
- **Ciri Prinsip Bebas Aktif:** Jika ada konflik 2 negara besar atau perselisihan perbatasan ASEAN → pilih solusi **tidak memihak blok, diplomasi aktif, dan dialog musyawarah ASEAN/PBB**.`,
  },

  "twk-uud-1945-amandemen": {
    title: "UUD NRI Tahun 1945 Setelah Amandemen (Pasal 1–37)",
    summary:
      "Referensi lengkap Pembukaan (4 Alinea), struktur Bab I–XVI, pasal perubahan I–IV, rumpun HAM 28A–28J, ekonomi/kesra, dan Aturan Perubahan.",
    estimatedReadMinutes: 10,
    contentMarkdown: `## Pembukaan UUD NRI Tahun 1945 (4 Alinea Tetap & Tidak Diubah)

- **Alinea 1:** Kemerdekaan ialah hak segala bangsa; penjajahan harus dihapuskan karena bertentangan dengan perikemanusiaan dan perikeadilan.
- **Alinea 2:** Mengantarkan Indonesia merdeka, **bersatu, berdaulat, adil, dan makmur** (cita-cita nasional).
- **Alinea 3:** Pernyataan kemerdekaan atas berkat rahmat Allah Yang Maha Kuasa dan keinginan luhur bangsa.
- **Alinea 4:** Empat tujuan negara, bentuk negara **Republik berkedaulatan rakyat**, dan lima dasar negara **Pancasila**.

## Peta Lengkap Bab & Pasal Strategis Setelah Amandemen I–IV

| Bab & Pasal | Substansi Konstitusional Kunci | Perubahan |
|---|---|---|
| **Bab I · Pasal 1** | (1) Negara Kesatuan berbentuk Republik; (2) Kedaulatan di tangan rakyat menurut UUD; (3) **Negara hukum** | III |
| **Bab II · Pasal 2–3** | MPR terdiri atas DPR + DPD; berwenang mengubah/menetapkan UUD, melantik & memberhentikan Presiden/Wapres menurut UUD | III & IV |
| **Bab III · Pasal 4–16** | Presiden memegang pemerintahan (maks 2 periode Pasal 7), dipilih langsung rakyat (Pasal 6A), proses pemberhentian lewat MK/MPR (Pasal 7A–7B), **Pasal 7C** Presiden tak dapat membubarkan DPR, Pasal 14 Grasi/Rehabilitasi (MA) & Amnesti/Abolisi (DPR) | I, II, III, IV |
| **Bab VI · Pasal 18–18B** | Pemerintahan daerah otonomi seluas-luasnya dalam NKRI; gubernur/bupati/wali kota dipilih demokratis; pengakuan masyarakat adat | II |
| **Bab VII–VIIA · Pasal 19–22D** | **DPR** berwenang membentuk UU (Pasal 20) dengan hak interpelasi, angket, menyatakan pendapat (Pasal 20A) + **DPD** (Pasal 22C–22D) mengawasi UU daerah | I, II, III |
| **Bab VIIB · Pasal 22E** | Pemilu 5 tahun sekali berasaskan **Luber & Jurdil** diselenggarakan KPU yang nasional, tetap, dan mandiri | III |
| **Bab VIII–VIIIA · Pasal 23–23G** | APBN untuk sebesar-besarnya kemakmuran rakyat; pajak & macam mata uang diatur UU; **BPK** bebas dan mandiri memeriksa keuangan negara | III & IV |
| **Bab IX · Pasal 24–25** | Kekuasaan kehakiman merdeka dilakukan oleh **MA** dan **MK**, serta komisi pengawas etika **KY** (Pasal 24B) | III |
| **Bab X–XA · Pasal 26–28J** | Kewarganegaraan (Pasal 26), kesamaan di hukum & bela negara (Pasal 27), **Rumpun HAM (Pasal 28A–28J)**: hak hidup s.d. batas penghormatan hak orang lain & hak asasi yang tak dapat dikurangi (Pasal 28I) | II |
| **Bab XI–XII · Pasal 29–30** | Kebebasan beragama (Pasal 29) & pertahanan keamanan rakyat semesta **Sishankamrata** (Pasal 30: TNI pertahanan, Polri keamanan/hukum) | II |
| **Bab XIII–XIV · Pasal 31–34** | Wajib belajar & anggaran pendidikan min **20% APBN/APBD** (Pasal 31), pemajuan kebudayaan & bahasa daerah (Pasal 32), perekonomian kekeluargaan & BUMN/SDA (Pasal 33), fakir miskin & jaminan sosial (Pasal 34) | IV |
| **Bab XV · Pasal 35–36C** | Bendera **Sang Merah Putih** (35), Bahasa Indonesia (36), Lambang **Garuda Pancasila — Bhinneka Tunggal Ika** (36A), Lagu **Indonesia Raya** (36B) | II |
| **Bab XVI · Pasal 37** | Usul perubahan diajukan **≥ 1/3** anggota MPR tertulis; sidang dihadiri **≥ 2/3**; disetujui **50% + 1** seluruh anggota MPR; **Bentuk NKRI tidak dapat diubah** | IV |

## Aturan Peralihan & Aturan Tambahan

- **Aturan Peralihan (Pasal I–III):** Peraturan dan lembaga yang ada tetap berlaku sampai diganti menurut UUD; mandat pembentukan **Mahkamah Konstitusi** selambatnya **17 Agustus 2003**.
- **Aturan Tambahan (Pasal I–II):** MPR meninjau status Tap MPRS/MPR; UUD NRI 1945 secara sah terdiri atas **Pembukaan dan Pasal-Pasal** (menghapus bagian Penjelasan).`,
    cheatsheetMarkdown: `### Cheatsheet Cepat Hafalan Kuorum & Pasal Kunci UUD 1945

- **Rumus Kuorum Pasal 37 (Ubah UUD):** Usul **≥ 1/3** → Hadir **≥ 2/3** → Setuju **> 50% + 1 dari seluruh anggota MPR** *(Pasal 37 ayat 5: **NKRI final, tidak dapat diubah**)*.
- **Rumus Kuorum Pasal 7B (Pemberhentian Presiden):** Usul **DPR** (hadir **2/3**, setuju **2/3**) → Putusan **MK ≤ 90 hari** → Sidang **MPR ≤ 30 hari** (hadir **3/4**, setuju **2/3**).
- **Pasal Sering Tertukar di TWK:**
  - Anggaran pendidikan min **20%** = **Pasal 31 ayat (4)**
  - Negara hukum = **Pasal 1 ayat (3)** · Bela negara = **Pasal 27 ayat (3)** · Sishankamrata = **Pasal 30**
  - Perekonomian & penguasaan SDA = **Pasal 33** · Jaminan sosial & faskes = **Pasal 34** · Bahasa Negara = **Pasal 36**
  - Hak asasi mutlak yang tidak dapat dikurangi dalam keadaan apa pun = **Pasal 28I ayat (1)**.`,
  },
};
