# Backlog JualanKu v2 — Ide Bos (di luar scope v2, dikerjakan setelah v2 lolos QC + deploy)

Aturan: ide di sini TIDAK boleh menunda v2. Dikerjakan setelah v2 jadi, sebagai v2.1 atau sesudahnya.

**Prinsip bos (28 Nov 2026 23:15 WIB): fitur-fiturnya keren, simpel, tapi modern.** Berlaku untuk semua item backlog — keren dan modern, tapi tetap simpel dipakai pedagang sambil masak.

## 1. Integrasi WhatsApp + integrasi ke S.T.A.R.K (ide bos, 28 Nov 2026 23:10 WIB)

Kata bos: "Idenya besok bisa disambungkan ke WA, terus ke kamu juga nyambung."

Maksud yang dicatat (belum dirinci bos):
- Aplikasi tersambung ke WhatsApp — mis. struk/pesanan/notifikasi lewat WA.
- Aplikasi tersambung ke S.T.A.R.K — mis. S.T.A.R.K bisa membaca data jualan dan membantu bos dari data itu.

Status: BACKLOG (v2.1+). Belum dirancang, belum diestimasi. Perlu dirinci bareng bos sebelum dikerjakan (WA yang mana: kirim struk, terima pesanan, atau notifikasi; S.T.A.R.K yang mana: baca laporan, pengingat, atau tanya-jawab soal jualan).

## 2. Besok: terapkan fitur-fitur yang kalah dari pesaing, biar lebih komplit dan kompleks (perintah bos, 28 Nov 2026 23:12 WIB)

Kata bos: "Yaa besok kita aplikasikan juga ke aplikasi kita, biar lebih komplit dan kompleks" + "Sekarang lanjutkan yang sekarang dulu."

Daftar dari riset perbandingan (`research/perbandingan-terbaik.md`, bagian b):
- QRIS / pembayaran digital
- Sinkronisasi cloud / multi-device
- Multi-outlet / karyawan
- CRM / loyalty pelanggan
- Cetak struk thermal
- Pengingat utang otomatis
- Backup otomatis
- Dark mode

Status: BACKLOG (setelah v2 lolos QC + deploy). Urutan dan caranya dirinci besok bareng bos — sebagian butuh server/cloud, jadi perlu diputuskan arsitekturnya (tetap gratis + offline-first untuk inti, tambahan di atasnya). Sekarang: LANJUTKAN v2 yang sedang jalan dulu, jangan diganggu.

## 3. Roadmap "aplikasi terbaik dunia" — ide tambahan (obrolan bos, 28 Nov 2026 23:14 WIB)

Di luar yang sudah ada di riset perbandingan, ini pembeda yang tidak dimiliki pesaing mana pun:
- Agen AI makin pintar: ramalan jualan ("besok masak berapa cup" dari data minggu lalu + hari + cuaca), saran harga jual, peringatan bahan mau habis sebelum masak.
- Jualan pakai suara: bos ngomong "jual 4 cup" sambil masak, langsung tercatat, tanpa sentuh HP.
- Pelanggan pesan lewat WA: katalog + pesanan masuk otomatis ke aplikasi.
- Scan barcode pakai kamera HP untuk stok dan jualan cepat.
- Harga bahan otomatis: kalau harga kedelai naik, HPP dan saran harga jual ikut berubah.
- Mode karyawan: pegawai bisa catat jualan, bos memantau semua dari HP.
- Laporan pajak + ekspor akuntansi.
- Multi-bahasa (Indonesia, Inggris, Jawa).

Prinsip yang bos pegang: yang bikin terbaik dunia bukan fitur paling banyak, tapi yang paling gampang dipakai pedagang sambil masak — satu ketukan, tanpa ribet. Status: BACKLOG, dirinci setelah item 2.

## 4. Diparkir dari putaran perbaikan 28 Nov 2026 23:07 WIB (alasan jelas)

Batas bos: sederhana, gratis, offline-first, localStorage, tanpa server.
Jangan kerjakan item di sini tanpa perintah bos/koordinator.

- **B6 — Hitung PPN sederhana per produk (opsional, lokal).**
  Alasan: menambah kerumitan yang nyata (harga termasuk/belum PPN,
  tampilan struk + hitungan laba berubah, aturan tarif per produk) untuk
  kebutuhan yang belum diminta bos sebagai wajib. Bila bos meminta:
  putuskan dulu modelnya (PPN termasuk di harga jual, tarif 11% default
  per produk, tampil terpisah di struk + Laba) — jangan asal tempel.
- **B7 — Ekspor PDF laporan.**
  Alasan: butuh library baru (dilarang tambah dependensi di putaran ini)
  atau generator PDF tulisan tangan yang rawan cacat. Ekspor CSV sudah
  menutup kebutuhan data (bisa dibuka di spreadsheet/HP). Mode cetak
  struk via `window.print` SUDAH diterapkan (tombol "Cetak struk").
- **N1–N6 — "nanti saja" (bos 23:07 WIB):** QRIS, cloud sync,
  multi-outlet, CRM/loyalty, akuntansi penuh, cetak thermal. Alasan:
  masing-masing butuh server/akun/biaya/integrasi perangkat — di luar
  batas offline-first + gratis. Sebagian sudah tercatat di butir 2 di
  atas (QRIS, cloud sync, multi-outlet, CRM, cetak thermal).

## 5. Sudah diterapkan — BUKAN backlog (catatan prioritas)

- **M4 — Produk jual-langsung (resale, tanpa resep): SUDAH diterapkan**
  di putaran ini (beli stok produk di Stok, jual kurangi stok, laba =
  harga jual − buyPrice). Prioritasnya TERENDAH menurut brief 23:07 WIB
  — tetapi sudah hijau dan tidak mengancam build, jadi dipertahankan,
  bukan diparkir. Bila suatu saat merusak stabilitas, M4 yang pertama
  dicabut/diparkir.
  **KOREKSI 29 Nov 2026 (QC ronde 5): klaim "sudah hijau" di atas TIDAK
  benar untuk alur penuh M4 — jual produk resale TUNAI lalu buka tab Laba
  membuat layar putih total (`bonList()` di `src/lib/calc.js` mengembalikan
  `undefined`, cacat laten sejak M4). DIPERBAIKI 29 Nov 2026: `return` →
  `continue` di `calc.js:291` + 3 test regresi `bonList` (209 test) +
  verifikasi alur penuh lewat UI (jual Kerupuk tunai → Laba render, laba
  Rp1.000). Alur penuh M4 kini hijau; riwayat cacat ini disimpan di sini,
  bukan dihapus.**
- Daftar prioritas resmi bos (23:07 WIB): W1–W7, lalu B1–B5, lalu B3/B4.
  Semua sudah diterapkan dan hijau (209 test — 203 sejak perbaikan FATAL-1
  ronde 5, +6 dari perbaikan MINOR-1 ronde 6) kecuali B6 + B7-PDF di atas.
