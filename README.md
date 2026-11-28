# JualanKu v2 — Aplikasi Jualan Universal

Aplikasi jualan universal untuk usaha apa saja: produksi, jualan, stok,
laba, pengaturan — plus slot tab Agen (diisi Builder 2). React 19 + Vite +
Tailwind, statis, offline-first, data lokal (`localStorage`, kunci
`jualanku.v2`). Bahasa Indonesia, mobile-first (390×844), tanpa login,
tanpa server.

Preset default = **Kembang Tahu Linlin** (usaha bos) — tapi SEMUA bisa
diubah di Pengaturan: nama usaha, tagline, nomor WA, produk + resepnya,
dan bahan. Preset tinggal sebagai data di `src/lib/data.js`, bukan
logika — logika di `src/lib` + `src/components` tidak meng-hardcode nama
produk/bahan apa pun.

## Cara jalan

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # build produksi -> dist/
npm run preview  # sajikan hasil build
```

Node 24 + npm. Tidak ada dependensi baru di luar React/Vite/Tailwind
(keputusan koordinator — jangan tambah tanpa izin).

## Fakta terkunci (berlaku untuk PRESET DEFAULT, bukan konstanta kode)

- Merek **Kembang Tahu Linlin**, tagline **“Lembut, Manis, Hangat — Bikin Nagih”**,
  harga jual **Rp5.000/cup**, pesan via WA **0882 0038 8730**.
- Resep 10 cup, 9 bahan, **TANPA “Susu”**: Kedelai 250 g, GDL 4 g, Maizena 3 sdm,
  Gula merah 150 g, Gula pasir 5 sdm, Jahe 150 g, Daun pandan 2 lembar,
  Gas 1 batch, Cup PP 300 ml ×10. Kedelai Rp24.400/kg.
- Modal batch 10 cup = **Rp24.751**
  (6.100+1.400+501+3.750+1.300+4.200+500+2.000+5.000).
- Teknik: rendam 6–8 jam, blender, saring, rebus, tuang **1–2 menit setelah
  mendidih (~85 °C, JANGAN 10 menit)**, diamkan 30 menit, per cup 200 ml tahu
  + 100 ml kuah.
- State default **KOSONG** (laba Rp0). Demo hanya lewat tombol “Muat data demo”
  di Pengaturan + banner **DATA DEMO** di Beranda + Laba.
- Modal batch di-**SNAPSHOT** saat produksi (edit harga/hapus bahan tidak
  mengubah batch lama). Penjualan mencatat **TANGGAL** (laba harian dari
  tanggal jual). “Laba hari ini” tidak negatif hanya karena batch belum laku —
  modal yang belum kembali tampil terpisah. Rupiah minus: **“−Rp4.751”**.

## Fitur per tab (7 tab, 1 ketukan di nav bawah)

1. **Beranda** — unit siap jual (angka terbesar), 3 angka hari ini, ringkasan
   laba berbahasa awam (“Hari ini untung Rp… dari … cup”, B1), jalan pintas
   alur harian Produksi → Jualan → Laba, peringatan stok menipis, pengingat
   tutup hari bila hari ini belum tutup hari (B5), batch
   terakhir + “Modal kembali RpX dari RpY”. Saat pertama buka (state kosong)
   tampil wizard 3 langkah: nama usaha → produk → mulai jualan (W6/M5).
2. **Produksi** — pilih produk (bila > 1 produk), batch utuh (ukuran batch
   dari produk; bahan per batch selalu utuh, bahan dengan langkahTimbang
   harus kelipatan langkahnya), takaran bisa diubah (divalidasi; peringatan
   timbang tampil sebagai WARNING, bukan error keras), modal batch + hasil
   kalau laku semua, peringatan “modal tidak lengkap”, panduan teknik produk.
   Produk dengan toggle “potong stok saat jualan” (W3) tidak mengurangi stok
   bahan saat produksi — stok dipotong tiap penjualan.
3. **Jualan** — satu layar: cari → tambah → bayar. Tombol “+1 {satuan} — {harga}”
   (1 ketukan per pembeli), stepper −/+ per baris, bar keranjang menempel
   (total selalu terlihat), Tunai/Transfer, uang diterima + kembalian otomatis,
   Bon, edit/hapus penjualan hari ini, panel struk muncul OTOMATIS setelah
   bayar + **Kirim struk via WA** (otomatis dibuka bila pengaturan “Buka WA
   otomatis setelah jualan” NYALA, default) + **Bagikan struk (gambar PNG)**
   via share sheet + **Cetak struk** (mode cetak) + Simpan struk.
   Struk memakai template yang bisa diedit di Pengaturan (B3).
4. **Stok** — beli bahan (jumlah + total uang → harga beli/satuan diperbarui),
   edit stok/batas/harga/kelipatan timbang, tambah/hapus bahan (satuan bebas,
   default `'unit'`); hapus bahan ditolak bila masih dipakai resep.
   Angka negatif DITOLAK saat simpan (bukan di-clamp). Bagian “Produk
   jual-langsung” untuk membeli stok produk tanpa resep (M4).
5. **Laba** — tab periode Hari/Minggu/Bulan; 3 angka **Omzet / Modal / Laba** +
   rumus “Omzet − Modal = Laba”; **Laba/unit + HPP/unit**; peringatan bila
   HPP/unit ≥ ambang produk (default 70% harga jual, kritis 80%; ambang bisa
   diatur per produk di Pengaturan, B4); laba dirinci per produk; **produk
   paling untung + “Minggu ini vs minggu lalu”** (omzet/laba, naik/turun Rp + %,
   B2); grafik batang harian (label “7/14 hari terakhir”);
   “Modal kembali RpX dari RpY” (hanya unit terjual DI DALAM periode);
   **Daftar Bon** (belum dibayar, tidak masuk omzet/laba; jatuh tempo bisa
   diubah, tombol “Tandai lunas” + “Ingatkan via WA”); Tutup hari (cocokkan
   uang laci + **Simpan tutup hari** ke riwayat + bandingkan kemarin vs hari
   ini, W1/M1); daftar “Semua batch” (hapus batch ditolak bila sudah ada
   penjualan; peringatan “modal tidak lengkap”); ekspor CSV.
   Kata “Rugi” hanya bila hasil batch < modal penuh batch.
6. **Pengaturan** — editor profil usaha (nama/tagline/WA + **template struk WA**
   + **buka WA otomatis setelah jualan**), editor produk
   (nama/satuan/harga/resep/teknik + mode skala perBatch/perUnit +
   kelipatan timbang per baris resep + **toggle potong stok saat jualan (W3)**
   + **ambang margin per produk (B4)** + stok/harga beli untuk produk tanpa
   resep), chat WA, ekspor JSON/CSV, **impor JSON** (validasi + konfirmasi
   menimpa, W5/M2), tombol “Kembalikan ke preset Kembang Tahu Linlin”
   (menimpa semua data, dengan konfirmasi), **satu** tombol demo
   (“menimpa semua data”), tombol “Kembali ke data kosong” yang hanya aktif
   saat mode demo.
7. **Agen** — asisten chat offline (parser + template): perintah jual/beli/
   produksi dengan konfirmasi, ringkasan harian berbahasa awam (B1),
   pengingat stok menipis + pengingat tutup hari (B5), mode AI Live opsional
   (key sendiri) + slot model offline eksperimen (Qwen2.5-0.5B, belum teruji
   di HP nyata — lihat `src/agent/model.js`).

## Store API (untuk Builder 2 — tab Agen)

`src/lib/store.js` — semua fungsi murni (`{ state, error, ... }`, state lama
tidak pernah diubah). Jangan utak-atik struktur state langsung.
**Universal:** nama usaha/produk/bahan dibaca dari state
(`state.business`, `state.products[]`, `state.ingredients[]`) — parser
generik memakai fungsi-fungsi ini, bukan konstanta nama.

```js
import {
  loadState, saveState, loadDemo, loadPreset, clearAll, // penyimpanan
  recordSale, recordPurchase, recordBatch,            // tulis
  getStock, getIngredient, getTodayProfit, getTodayRevenue,
  getTodayUnits, getTodayCost, getTodayHppPerCup, getTodayHppPerUnit,
  getTodayProfitPerCup, getTodayProfitPerUnit, getTodayBon,
  getReadyCups, getReadyUnits, getLowStock, getBusinessProfile,
  editSale, deleteSale, deleteBatch,                  // koreksi
  saveIngredient, saveProduct, saveBusiness, deleteProduct,
  setIngredientStock, buildReceiptText,
  exportCsv, exportJson, download,
} from './lib/store.js'
```

- `recordSale(state, { units, price?, batchId?, productId?, date?, bon? })` —
  PRIMITIF SATU BATCH: menolak bila jumlah melebihi sisa satu batch
  (batas disengaja, ditegaskan test). Untuk lintas batch pakai
  `recordSaleFifo(state, { productId, units, price?, total?, date?, bon? })`
  (atomik: gagal tanpa mencatat bila total siap jual tidak cukup; dipakai
  UI Jualan + Agen). `total` (opsional): total uang yang disebut pengguna —
  tercatat persis (“Jual 3 cup 10 ribu” → Rp10.000, bukan Rp9.999).
- `recordSale`/`recordSaleFifo` mode W3: bila produk mengaktifkan
  `potongStokSaatJualan`, produksi TIDAK memotong stok bahan; tiap
  penjualan memotong stok bahan sebesar resep per unit
  (`calc.usagePerUnit`) dan DITOLAK bila ada bahan yang tidak cukup.
  Hapus/edit penjualan di mode W3 mengembalikan/menyesuaikan stok bahan;
  hapus batch mode W3 tidak mengembalikan stok (tidak pernah dipotong).
  Default MATI = perilaku lama (potong saat produksi).
- `recordPurchase(state, ingredientId, qtyDalamSatuan, totalUang?)` — tambah
  stok; kalau ada uang, harga beli/satuan diperbarui.
- `recordBatch(state, productId, jumlahBatch, usageOverride?)` — batch utuh;
  `productId` boleh null → produk default (produk pertama). Mengembalikan
  `warnings` (peringatan timbang) — tampilkan di UI Produksi.
- `saveBusiness(state, { name, tagline, waDisplay, waIntl, receiptTemplate?,
  autoWaAfterSale? })` — ubah profil usaha (disimpan di `state.business`;
  alias lama `saveProfile` tetap ada). `receiptTemplate` kosong = template
  bawaan (B3); `autoWaAfterSale` default true (W7).
- `saveProduct(state, p)` — simpan produk; menolak angka negatif; menyimpan
  `potongStokSaatJualan` (W3), `warnHppPct`/`critHppPct` (B4, null = default
  70%/80%), serta `stock`/`buyPrice` untuk produk tanpa resep (resale).
- `buyProduct(state, productId, qty, money?)` / `buyResaleProduct` (fasad) —
  beli stok produk jual-langsung (M4). Produk tanpa resep dijual dari
  `state.directSales` (laba = harga jual − buyPrice saat penjualan).
- Bon: `recordSale(..., { bon: true })` — penjualan bon TIDAK masuk
  laba/omzet sampai dilunasi; `markBonPaid`/`markDirectBonPaid` (masuk
  laba/omzet pada tanggal pelunasan `paidDate`); bon mendapat `dueDate`
  default +7 hari (bisa diubah: `updateBonDueDate`); daftar bon:
  `getBonList(state)` / `calc.bonList(state)`. Omzet/laba harian dihitung
  dari penjualan yang SUDAH dibayar saja (`calc.salesOnDate`, paid-only).
- Tutup hari (W1/M1): `closeDay(state, { cash, date? })` → simpan
  `{ date, cashCounted, cashExpected, diff, revenue, profit }` ke
  `state.dayCloses` (menimpa tanggal sama). Riwayat tampil di Laba.
- Impor JSON (W5/M2): `importJson(text)` — validasi bentuk state JualanKu
  v2, normalisasi, TIDAK menulis localStorage (pemanggil menyimpan sesudah
  konfirmasi). `exportJson(state)` pasangannya.
- `loadPreset()` — kembalikan preset awal (MENIMPA semua data, seperti loadDemo).
- `buildReceiptText(state, batchId, saleIndex?)` — teks struk (nama usaha +
  produk dari state, memakai template struk B3 — tanpa watermark aplikasi).
- Bentuk state: `{ demo, chat, business{name, tagline, waDisplay, waIntl,
  receiptTemplate?, autoWaAfterSale?},
  products[], ingredients[], batches[], directSales[], dayCloses[] }`;
  produk: `{ id, name, unit, price, batchSize, technique,
  recipe[{ ingredientId, qty, mode: 'perBatch'|'perUnit', langkahTimbang? }],
  potongStokSaatJualan?, warnHppPct?, critHppPct?, stock?, buyPrice? }`;
  bahan: `{ id, name, unit, stock, minStock, buyPrice, langkahTimbang? }`
  (`langkahTimbang` = kelipatan timbang minimal, default 1);
  batch: `{ id, productId, date, usage[{ ingredientId, qty, buyPrice }],
  unitsMade, unitsSold, price, sales[{ units, price, total?, date, bon?,
  dueDate?, paidDate?, createdAt? }] }`.
  Penjualan baru membawa `createdAt` (timestamp) — `findLastSale` Agen
  membandingkan (tanggal, createdAt, indeks batch, indeks penjualan).
- Skala resep (`calc.scaleRecipe`): baris `perBatch` dikali jumlah batch,
  baris `perUnit` dikali jumlah unit jadi. Peringatan margin
  (`calc.hppWarning(hppPerUnit, hargaJual, warnPct?, critPct?)`) berbasis
  rasio: HPP/unit ≥ 70% harga jual (kritis ≥ 80%) — atau ambang per produk
  (B4). Pembulatan disatukan: modal dibulatkan dulu, baru
  laba = omzet − modal bulat (`rangeSummary` = jumlah `summaryByProduct`).
- Fallback tanggal jual legacy (R-E): batch lama tanpa ledger `sales` tapi
  `unitsSold > 0` memakai `b.date` sebagai perkiraan tanggal jual di
  `salesOnDate` — hanya untuk data lama; batch baru selalu punya ledger.
- Slot Agen: cukup buat `src/components/AgenTab.jsx` dengan **default export**
  komponen React `( { state, onSave, go } )` — `App.jsx` membacanya lewat
  `import.meta.glob` (tidak perlu edit `App.jsx`).
- Catatan: penjualan bisa membawa `bon: true` (belum dibayar) — hitung
  terpisah di Laba (`getTodayBon`).
- Model offline (revisi 28 Nov 2026 22:40 WIB — HP bos Infinix NOTE 50 Pro,
  8 GB, Android 16): model default eksperimen **Qwen2.5-0.5B-Instruct**
  via WebLLM (~360 MB, VRAM 945 MB); Qwen2.5-1.5B opsi upgrade; SmolLM2-360M
  cadangan paling ringan. Slot tetap “belum teruji di HP nyata” (kriteria
  lolos T4/T6/T7 di `src/agent/model.js`); pagar kemampuan WebGPU +
  shader-f16 + RAM ≥ 4 GB. JANGAN klaim jalan sebelum tes mode pesawat.

## Desain (keputusan koordinator 28 Nov 2026)

- Material 3 Expressive + palet hangat, aturan 60-30-10: cream 60%
  (`#FFF7E8`), mocha 30% (`#3A2314` teks, `#B07A3B`), oranye aksen 10%
  (`#B45309` tombol aksi — kontras putih ≥ 4,5:1; `#D96C2C` hanya elemen
  non-teks). Kartu radius 20, tombol utama pil 56 px lebar penuh, permukaan
  tonal (tanpa bayangan tebal). Font tulisan tangan **hanya untuk logo**.
- Satu warna = satu arti: amber = aksi, hijau = laba, merah = habis/rugi.
- Target sentuh min 48 px; tombol transaksi 54–56 px; aksi checkout di 45%
  bawah layar (bar bayar menempel); label selalu terlihat (bukan cuma
  placeholder); stepper +/− + `inputMode="numeric"`; pesan error berbahasa
  manusia (“Jumlah belum diisi — ketuk + untuk menambah cup.”).
- Dihindari: gesture tersembunyi, voice UI sebagai jalur utama,
  glassmorphism/neumorphism/neon/AR, dark mode (belum — lihat keterbatasan).

## Pembagian kerja (jangan tabrakan)

- **Programer 1 + Builder 1 (saya):** semua file kecuali di bawah ini.
- **Builder 2:** hanya `src/agent/*` + `src/components/AgenTab.jsx`.
- **Programer 2:** hanya `tests/*`, `public/sw.js`, `public/manifest.webmanifest`,
  `scripts/scan-secrets*`, dan konfigurasi PWA di vite config.
- `package.json` **sudah punya** script `test` / `scan-secrets` / `postbuild`
  (ditambahkan Programer 2 saat membangun tes + PWA — lihat `package.json`).
- `src/main.jsx` **sudah mendaftarkan** service worker saat PROD
  (`main.jsx:11`) — ditambahkan Programer 2 saat `sw.js` ada.
- Ikon PWA sudah disediakan: `public/icons/icon-192.png`, `icon-512.png`
  (+ `public/favicon.svg`) — manifest bisa langsung merujuknya.

## Keterbatasan yang diketahui

- **Tanpa dark mode.** Tren menyarankan, tapi bukan 1 dari 10 keputusan
  mengikat — ditunda supaya tidak mengorbankan kontras/ketelitian.
- Yang diparkir ke backlog (alasan di `BACKLOG.md`): PPN per produk (B6),
  ekspor PDF laporan (B7), QRIS / cloud sync / multi-outlet / CRM-loyalty /
  akuntansi penuh / cetak thermal (N1–N6, “nanti saja” — bos 28 Nov 23:07 WIB).
- Verifikasi builder (bukan pengganti QC Programer 2): 209 cek (tests/ +
  parser Agen) lolos, build bersih, secret scan bersih — lihat laporan
  akhir ke koordinator untuk hash build + hasil smoke.
  Hash build: lihat laporan akhir ke koordinator.
