// ── JualanKu — data default + demo ──
// Produk default: Kembang Tahu, resep jualan 10 cup @300 ml
// (sumber: resep-kembang-tahu-10-cup.md — 250 g kedelai → ~2 L susu → 10 cup;
//  per cup = 200 ml tahu + 100 ml kuah; harga jual Rp5.000/cup).
// Bos MEMBELI kedelai dan membuat susu kedelai sendiri — TIDAK ada bahan "Susu".
//
// Modal satu batch 10 cup (hitung tangan, harga beli diturunkan dari tabel
// modal resep 10-cup — lihat README untuk perhitungannya):
//   Kedelai    250 g    × Rp24,4/g   = Rp6.100
//   GDL        4 g      × Rp350/g    = Rp1.400
//   Maizena    3 sdm    × Rp167/sdm  = Rp501
//   Gula merah 150 g    × Rp25/g     = Rp3.750
//   Gula pasir 5 sdm    × Rp260/sdm  = Rp1.300
//   Jahe       150 g    × Rp28/g     = Rp4.200
//   Daun pandan 2 lbr   × Rp250/lbr  = Rp500
//   Gas        1 batch  × Rp2.000    = Rp2.000
//   Cup PP     10 cup   × Rp500/cup  = Rp5.000
//   TOTAL MODAL = Rp24.751 → hasil 10×Rp5.000 = Rp50.000 → laba Rp25.249.
//
// Stok awal default = cukup untuk 4 batch (40 cup). Stok demo = stok awal
// dikurangi pemakaian kedua batch demo (2× resep di atas).

import { todayStr } from './calc.js'

export const TEKNIK_KEMBANG_TAHU =
  '1) Rendam kedelai 6–8 jam, buang air rendaman, kupas kulit arinya. ' +
  '2) Blender 2 batch (tiap batch 125 g kedelai + 1.200 ml air, jar efektif 1,5 L), saring pakai kain sampai dapat ~2 L susu kedelai. ' +
  '3) Rebus susu api kecil sambil diaduk sampai mendidih, buang buih. Matikan api, tunggu 1–2 menit saja sampai tidak mendidih lagi (~85°C). JANGAN tunggu 10 menit — di bawah 70°C GDL tidak bekerja (penyebab gagal 16 Nov). ' +
  '4) Sementara itu larutkan GDL + maizena + 3 sdm air di mangkok kecil sampai benar-benar larut. ' +
  '5) Tuang larutan GDL ke dasar mangkok besar, lalu tuang susu dari ketinggian 30–40 cm supaya tercampur sendiri. ' +
  '6) JANGAN diaduk dan JANGAN digoyang setelah susu masuk. Diamkan 30 menit sampai mengeras. ' +
  '7) Kuah jahe: rebus gula merah, gula pasir, jahe, pandan + 1.300 ml air sampai mendidih, saring. Sajikan 200 ml tahu + 100 ml kuah per cup 300 ml. ' +
  'Catatan GDL: standar umum 2,5–3,5 g per liter susu; resep ini pakai 2 g per liter — varian yang lebih lembut untuk kembang tahu.'

const RECIPE_10_CUP = [
  { ingredientId: 'ing-kedelai', qty: 250 },
  { ingredientId: 'ing-gdl', qty: 4 },
  { ingredientId: 'ing-maizena', qty: 3 },
  { ingredientId: 'ing-gula-merah', qty: 150 },
  { ingredientId: 'ing-gula-pasir', qty: 5 },
  { ingredientId: 'ing-jahe', qty: 150 },
  { ingredientId: 'ing-pandan', qty: 2 },
  { ingredientId: 'ing-gas', qty: 1 },
  { ingredientId: 'ing-cup', qty: 10 },
]

const STARTER_INGREDIENTS = [
  { id: 'ing-kedelai', name: 'Kedelai', unit: 'gram', stock: 1000, minStock: 250, buyPrice: 24.4 },
  { id: 'ing-gdl', name: 'GDL', unit: 'gram', stock: 40, minStock: 4, buyPrice: 350 },
  { id: 'ing-maizena', name: 'Maizena', unit: 'sdm', stock: 24, minStock: 3, buyPrice: 167 },
  { id: 'ing-gula-merah', name: 'Gula merah', unit: 'gram', stock: 600, minStock: 150, buyPrice: 25 },
  { id: 'ing-gula-pasir', name: 'Gula pasir', unit: 'sdm', stock: 40, minStock: 5, buyPrice: 260 },
  { id: 'ing-jahe', name: 'Jahe', unit: 'gram', stock: 600, minStock: 150, buyPrice: 28 },
  { id: 'ing-pandan', name: 'Daun pandan', unit: 'lembar', stock: 8, minStock: 2, buyPrice: 250 },
  { id: 'ing-gas', name: 'Gas', unit: 'batch', stock: 8, minStock: 1, buyPrice: 2000 },
  { id: 'ing-cup', name: 'Cup PP 300 ml', unit: 'cup', stock: 40, minStock: 10, buyPrice: 500 },
]

function baseState() {
  return {
    demo: false,
    // Riwayat chat Agen (lokal, di key state yang sama). Bukan data jualan.
    chat: [],
    products: [
      {
        id: 'prod-kembang-tahu',
        name: 'Kembang Tahu',
        unit: 'cup',
        price: 5000,
        batchSize: 10,
        technique: TEKNIK_KEMBANG_TAHU,
        recipe: RECIPE_10_CUP.map((r) => ({ ...r })),
      },
    ],
    ingredients: STARTER_INGREDIENTS.map((i) => ({ ...i })),
    batches: [],
  }
}

/**
 * State AWAL aplikasi: KOSONG — tanpa batch, tanpa penjualan, laba Rp0.
 * Produk + bahan bawaan tetap ada supaya bos bisa langsung mencatat produksi.
 */
export function defaultState() {
  return baseState()
}

/** Alias: state kosong (tanpa batch demo). */
export function emptyState() {
  return baseState()
}

/**
 * Data demo — HANYA dimuat lewat tombol "Muat data demo" di Pengaturan.
 * Dua batch 10 cup (kemarin laku 10, 2 hari lalu laku 6), harga Rp5.000/cup.
 * Batch 10 cup: modal Rp24.751 → hasil 10×5000 = Rp50.000 → laba Rp25.249.
 * Batch 10 cup laku 6: hasil 6×5000 = Rp30.000, modal unit terjual
 * 6×Rp2.475,1 = Rp14.851 → laba harian Rp15.149 (modal HANYA untuk unit
 * yang terjual — lihat dailyProfit di calc.js). Laba 7 hari demo =
 * 25249 + 15149 = Rp40.398; hasil Rp80.000; 16 unit.
 * Stok demo = stok awal − pemakaian kedua batch (kedelai 1000−500=500, dst).
 * Batch demo sudah membawa snapshot harga beli + tanggal penjualan
 * (KRITIS-1/KRITIS-2 review ronde 2) supaya angkanya tidak berubah kalau
 * harga beli di Stok diedit sesudah demo dimuat.
 */
export function demoState() {
  const s = baseState()
  s.demo = true
  s.ingredients = [
    { id: 'ing-kedelai', name: 'Kedelai', unit: 'gram', stock: 500, minStock: 250, buyPrice: 24.4 },
    { id: 'ing-gdl', name: 'GDL', unit: 'gram', stock: 32, minStock: 4, buyPrice: 350 },
    { id: 'ing-maizena', name: 'Maizena', unit: 'sdm', stock: 18, minStock: 3, buyPrice: 167 },
    { id: 'ing-gula-merah', name: 'Gula merah', unit: 'gram', stock: 300, minStock: 150, buyPrice: 25 },
    { id: 'ing-gula-pasir', name: 'Gula pasir', unit: 'sdm', stock: 30, minStock: 5, buyPrice: 260 },
    { id: 'ing-jahe', name: 'Jahe', unit: 'gram', stock: 300, minStock: 150, buyPrice: 28 },
    { id: 'ing-pandan', name: 'Daun pandan', unit: 'lembar', stock: 4, minStock: 2, buyPrice: 250 },
    { id: 'ing-gas', name: 'Gas', unit: 'batch', stock: 6, minStock: 1, buyPrice: 2000 },
    { id: 'ing-cup', name: 'Cup PP 300 ml', unit: 'cup', stock: 20, minStock: 10, buyPrice: 500 },
  ]
  s.batches = [
    {
      id: 'batch-demo-1',
      productId: 'prod-kembang-tahu',
      date: todayStr(-1),
      // Snapshot harga beli saat batch dibuat (KRITIS-1).
      usage: RECIPE_10_CUP.map((r) => ({ ...r, buyPrice: STARTER_INGREDIENTS.find((i) => i.id === r.ingredientId).buyPrice })),
      unitsMade: 10,
      unitsSold: 10,
      price: 5000,
      // Tanggal penjualan = tanggal batch (KRITIS-2).
      sales: [{ units: 10, price: 5000, date: todayStr(-1) }],
    },
    {
      id: 'batch-demo-2',
      productId: 'prod-kembang-tahu',
      date: todayStr(-2),
      usage: RECIPE_10_CUP.map((r) => ({ ...r, buyPrice: STARTER_INGREDIENTS.find((i) => i.id === r.ingredientId).buyPrice })),
      unitsMade: 10,
      unitsSold: 6,
      price: 5000,
      sales: [{ units: 6, price: 5000, date: todayStr(-2) }],
    },
  ]
  return s
}
