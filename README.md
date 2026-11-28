# JualanKu

Aplikasi jualan universal untuk warung kecil — catat produksi, jualan, stok
bahan, dan laba harian. Produk default: kembang tahu. Statis, offline, data
tersimpan lokal di perangkat (localStorage), bisa di-install sebagai PWA.

**Live:** https://arif201501.github.io/jualanku/

## Fitur

- **Beranda** — ringkasan hari ini: produksi, terjual, laba
- **Produksi** — catat batch produksi (modal, hasil, tanggal)
- **Jualan** — catat penjualan harian
- **Stok** — stok bahan baku dengan pengingat restock
- **Laba** — laporan laba per hari / 7 hari terakhir + ekspor JSON & CSV
- **Pengaturan** — ganti produk, reset data demo, hapus semua data
- **Offline / PWA** — service worker + manifest, bisa di-install di HP

## Teknologi

React 19 + Vite + Tailwind CSS 4. Tanpa backend, tanpa akun.

## Menjalankan

```bash
npm install
npm run dev        # dev server
npm test           # 16 test (node --test)
npm run build      # build produksi ke dist/ (+ isi precache SW)
npm run preview    # pratinjau build produksi
npm run scan-secrets  # pindai pola kredensial di source
```

## Deploy

GitHub Pages (project site). `vite.config.js` memakai `base: '/jualanku/'`
dan manifest / service worker memakai path `/jualanku/...` — jangan diubah
ke path absolut root (`/`) karena akan rusak di sub-path Pages.

Deploy: build lalu push isi `dist/` ke branch `gh-pages`
(sama seperti repo WarungKu AI).

## Lisensi

MIT — lihat [LICENSE](LICENSE).
