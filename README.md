# JualanKu

Aplikasi jualan universal untuk warung kecil — catat produksi, jualan, stok
bahan, dan laba harian. Produk default: kembang tahu. Statis, offline, data
tersimpan lokal di perangkat (localStorage), bisa di-install sebagai PWA.

**Live:** https://arif201501.github.io/jualanku/

## Fitur

- **Beranda** — ringkasan hari ini: produksi, terjual, laba
- **Produksi** — catat batch produksi (modal, hasil, tanggal) — per batch utuh
- **Jualan** — catat penjualan harian + edit/hapus penjualan per batch
- **Stok** — stok bahan baku dengan pengingat restock
- **Laba** — laporan laba per hari / 7 hari terakhir + daftar semua batch + ekspor JSON & CSV
- **Agen** — chat pencatatan: ketik "Jual 4 cup" / "Beli kedelai 1 kg 25 ribu" / "Laba hari ini berapa?" — parser deterministik offline, tanpa API key
- **Setelan** — ganti produk, Mode AI Live (opsional, key sendiri), muat data demo, hapus semua data
- **Offline / PWA** — service worker + manifest + screenshot Rich Install UI, bisa di-install di HP

## Produk default: Kembang Tahu (resep jualan 10 cup)

Satu batch = 250 g kedelai → ~2 L susu kedelai → **10 cup @300 ml**
(per cup = 200 ml tahu + 100 ml kuah jahe). Harga jual **Rp5.000/cup**.
Bos membeli **kedelai** dan membuat susu kedelai sendiri — tidak ada bahan
"Susu" di aplikasi ini.

### Harga beli per satuan (diturunkan dari tabel modal resep 10-cup)

| Bahan | Takaran/batch | Harga beli | Asal hitung |
|---|---|---|---|
| Kedelai | 250 g | Rp24,4/g | Rp6.100 / 250 g |
| GDL | 4 g | Rp350/g | 50 g Rp17.500 → Rp350/g |
| Maizena | 3 sdm | Rp167/sdm | ~Rp500 / 3 sdm (dibulatkan) |
| Gula merah | 150 g | Rp25/g | Rp3.700 / 150 g ≈ Rp24,7/g, dibulatkan |
| Gula pasir | 5 sdm | Rp260/sdm | Rp1.300 / 5 sdm |
| Jahe | 150 g | Rp28/g | Rp4.200 / 150 g |
| Daun pandan | 2 lembar | Rp250/lembar | bagian dari "pandan + gas Rp2.500" |
| Gas | 1 batch | Rp2.000/batch | sisa "pandan + gas Rp2.500" (Rp500 pandan + Rp2.000 gas) |
| Cup PP 300 ml | 10 cup | Rp500/cup | Rp5.000 / 10 cup |

Satuan mengikuti resep (sdm untuk maizena/gula pasir, gram untuk kedelai/GDL/
gula merah/jahe, lembar untuk pandan, cup untuk kemasan); gas dihitung per
batch karena bukan bahan yang ditimbang. Air tidak distok.

### Modal, hasil, laba per batch 10 cup (hitung tangan)

Modal = 6.100 + 1.400 + 501 + 3.750 + 1.300 + 4.200 + 500 + 2.000 + 5.000
= **Rp24.751**. Hasil = 10 × Rp5.000 = **Rp50.000**.
Laba = **Rp25.249/batch** (kalau laku semua). Stok awal bawaan cukup untuk
4 batch (40 cup).

### Teknik (ringkas — teks lengkap ada di aplikasi, tab Produksi)

Rendam kedelai 6–8 jam → blender 2 batch (125 g + 1.200 ml air) → saring →
rebus api kecil sambil diaduk sampai mendidih, buang buih → matikan api,
tunggu **1–2 menit** sampai tidak mendidih lagi (~85°C); **JANGAN tunggu
10 menit** (di bawah 70°C GDL tidak bekerja) → larutkan GDL + maizena dulu →
tuang larutan GDL ke dasar mangkok besar, tuang susu dari 30–40 cm →
**JANGAN diaduk/digoyang**, diamkan 30 menit → kuah direbus, disaring,
sajikan 200 ml tahu + 100 ml kuah per cup.

## Tampilan: simple tapi fitur lengkap

Satu layar = satu tugas. Kata-kata polos Bahasa Indonesia sehari-hari
(tanpa jargon; "batas beli lagi" bukan "stok minimum"). Angka uang satu-satu:
tiap kartu/baris menampilkan satu angka uang — modal di Produksi, hasil di
Jualan, laba di Beranda/Laba; baris batch hanya menampilkan laba (sisa uang).
Layar kosong selalu memberi tahu langkah berikutnya + tombol ke tempat
mencatat (mis. Beranda kosong: "Belum ada batch — mulai dari Produksi").
Pengaturan lanjutan (edit produk/resep, data demo, hapus data) hanya ada di
Pengaturan. Yang dilipat tapi tetap ada: daftar bahan di Produksi dan panduan
cara membuat (ketuk untuk membuka). Tidak ada fitur yang dibuang.

## Data awal & data demo

- **State awal KOSONG**: pertama dibuka, aplikasi tidak punya batch dan tidak
  punya penjualan — laba Rp0 di semua tempat sampai bos mencatat produksi dan
  penjualan beneran.
- **Data demo** hanya dimuat lewat tombol **"Muat data demo"** di Setelan
  (2 batch 10 cup: kemarin laku 10, 2 hari lalu laku 6; laba 7 hari Rp40.398,
  hasil Rp80.000, 16 unit). Selama data demo aktif, Beranda dan Laba
  menampilkan penanda **"DATA DEMO"** supaya tidak disangka penjualan beneran.
  "Hapus semua data (kembali kosong)" mengembalikan aplikasi ke state awal
  yang kosong (laba Rp0).
- Perangkat yang masih menyimpan state lama v1.0 (bahan "Susu", harga lama
  yang salah) otomatis dimigrasi ke state awal yang kosong saat dibuka.

## Snapshot modal & tanggal penjualan (perbaikan KRITIS review ronde 2, 28 Nov 2026)

- **Modal batch di-snapshot saat produksi.** Tiap baris bahan di batch
  menyimpan `buyPrice` saat batch itu dibuat (`Produce.jsx` →
  `snapshotUsage()` di `calc.js`; `batchCost()` memakai snapshot itu).
  Edit harga beli di Stok atau hapus bahan sesudahnya TIDAK mengubah modal
  atau laba batch yang sudah ada. Harga beli live hanya dipakai sebagai
  fallback untuk batch lama yang belum punya snapshot.
- **Setiap penjualan punya tanggal.** `Sell.jsx` mencatat
  `{units, price, date}` dengan tanggal hari pencatatan. Laba, hasil, dan
  unit terjual harian (Beranda, Laba, grafik 7 hari, rincian per hari)
  dihitung dari **tanggal penjualan**, bukan tanggal batch dibuat — batch
  dibuat kemarin yang laku hari ini masuk ke "hari ini". Modal harian =
  modal per unit terjual (modal batch snapshot ÷ unit dibuat) × unit terjual
  hari itu; batch yang dibuat tapi belum terjual tidak membebani laba hari
  itu. Laba per batch seumur hidup (`batchProfit` = hasil − modal penuh)
  tidak berubah.
- **Migrasi data lama** (`migrateState()` di `store.js`, jalan otomatis di
  `loadState()`, idempotent): batch lama tanpa snapshot diisi `buyPrice`
  dari harga beli bahan **saat migrasi**; penjualan lama tanpa `date`
  memakai tanggal batch-nya. Batas yang diketahui: kalau bahannya sudah
  dihapus dari Stok sebelum migrasi, harganya tidak bisa diketahui lagi
  sehingga snapshot komponen itu = Rp0 — batch yang dibuat sesudah
  perbaikan ini tidak kena batas ini karena snapshot ditulis saat produksi.

## Yang baru di v2.0.0 (28 Nov 2026)

- **Tab Agen (ke-7)** — chat pencatatan Bahasa Indonesia sehari-hari.
  Parser deterministik + offline (`src/lib/agent.js`): intent enum tertutup
  (jual, beli, produksi, stok, tanya, unknown) + skor confidence. Confidence
  < 0,7 → tanya klarifikasi sekali (tanpa mencatat apa pun), sesudah itu
  fallback "aku belum paham" + contoh. Tidak pernah menebak nama barang:
  "gula" saja → ditanya gula merah atau gula pasir. Kenali angka terbilang
  ("empat puluh dua ribu" = Rp42.000), "1,5 kg", "25 ribu". Perintah mencatat
  menulis ke store yang sama dengan tab lain; pertanyaan dijawab dari data
  nyata. Riwayat chat tersimpan lokal (di state yang sama, key `jualanku.v1`).
- **Mode AI Live (opsional, BYO-key)** — di Setelan, bos menempel key gratisnya
  sendiri (OpenRouter / Gemini). Key hanya di `localStorage` HP bos
  (`jualanku.llm`) — tidak pernah masuk repo/bundle/kode. Tanpa key, chat
  tetap jalan penuh offline. LLM hanya dipakai kalau parser tidak paham, dan
  hanya boleh menjawab dari ringkasan angka nyata. Pola meniru WarungKu AI
  (`parser.js` + `engine.js` + `llm.js`) — hanya polanya, tanpa data demo
  WarungKu. Ada tombol "Tes koneksi" + "Coba lagi" kalau gagal.
- **Produksi per batch utuh** — tidak ada lagi skala linear mentah (1 cup →
  GDL 0,4 g, gas 0,1 batch). Produksi dihitung per batch penuh (10 cup):
  gas 1 per batch, GDL 4 g per batch. "Produksi 5 cup" ditolak dengan pesan
  polos + saran batch terdekat. Takaran manual divalidasi: gas harus bilangan
  bulat, GDL minimal 1 g, tidak ada yang negatif.
- **Angka negatif ditolak di semua input** (`nonNeg()` di `calc.js` + clamp
  di komponen `Num`): stok/harga/takaran tidak pernah minus.
- **Edit/hapus penjualan + hapus batch** — riwayat penjualan per batch di
  Jualan (edit jumlah/harga, hapus dengan konfirmasi); hapus batch di Laba
  (hanya kalau belum ada yang terjual — bahannya dikembalikan ke stok).
- **Tombol demo jujur** — "Reset data demo" yang menyesatkan (isinya sama
  dengan "Muat data demo") dihapus; tersisa "Muat data demo" (ganti data
  dengan contoh) dan "Hapus semua data (kembali kosong)".
- **Service worker v2 (non-atomik)** — shell kritis tetap `addAll`; screenshot
  PWA di-cache satu per satu dengan `.catch` + log, jadi satu aset gagal
  tidak mematikan offline. `CACHE_VERSION` naik ke `jualanku-v2`.
- **CSV jujur** — bagian batch hanya berisi total (hasil/modal/laba), tanpa
  kolom harga per unit yang menyesatkan; harga per penjualan ada di bagian
  tersendiri, satu baris per penjualan.
- **Manifest Rich Install UI** — 3 screenshot asli aplikasi (2 narrow
  780×1688 + 1 wide 1280×720) + `description`.
- **Desain (standar riset Keenable Q5)** — tombol min 48×48 px (aksi utama
  56 px), angka uang kontras target WCAG AAA 7:1 (warna `primary-deep` /
  `money-good` / `money-bad`), body tidak di bawah 12 px, loading skeleton
  saat AI Live menjawab, error spesifik + tombol "Coba lagi", empty state
  menjelaskan langkah berikutnya + satu CTA. Label tab ke-7 "Setelan"
  (judul halaman tetap "Pengaturan") supaya 7 tab muat di layar HP 390 px.
- **Pengujian** — 59 unit test (`npm test`, termasuk 29 test parser agen)
  + 64 cek E2E di viewport HP 390×844 (Chromium headless): chat, produksi,
  jualan, stok, laba, setelan, reload offline, PWA — semua lolos.

Catatan riset (tidak mengubah angka terkunci): Panel Harga Bapanas terbaru
masih Rp12.073/kg untuk kedelai (28 Nov 2026) — aplikasi TETAP memakai
Rp24.400/kg dari tabel resep bos sampai bos mengonfirmasi. Standar GDL umum
2,5–3,5 g/L; resep bos 2 g/L adalah varian lembut untuk kembang tahu —
catatan ini ditambahkan di panduan teknik.

## Teknologi

React 19 + Vite + Tailwind CSS 4. Tanpa backend, tanpa akun.

## Menjalankan

```bash
npm install
npm run dev        # dev server
npm test           # 59 test (node --test)
npm run build      # build produksi ke dist/ (+ isi precache SW)
npm run preview    # pratinjau build produksi
npm run scan-secrets  # pindai pola kredensial di source + bundle dist/
```

## Deploy

GitHub Pages (project site). `vite.config.js` memakai `base: '/jualanku/'`
dan manifest / service worker memakai path `/jualanku/...` — jangan diubah
ke path absolut root (`/`) karena akan rusak di sub-path Pages.

Deploy: build lalu push isi `dist/` ke branch `gh-pages`
(sama seperti repo WarungKu AI).

## Lisensi

MIT — lihat [LICENSE](LICENSE).
