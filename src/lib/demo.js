// ── JualanKu — data default + demo ──
// Produk default pertama: Kembang Tahu (resep per batch = 4 cup).
// Angka demo: batch 27 Nov (4 cup, laku 4) + batch 26 Nov (8 cup, laku 6).
// Modal batch 4 cup = 1×15000 + 5×200 + 20×12 + 100×17 + 20×30 = Rp18.540
//   → hasil 4×8000 = Rp32.000 → laba Rp13.460.
// Modal batch 8 cup (resep ×2) = Rp37.080 → hasil 6×8000 = Rp48.000 → laba Rp10.920.
// Stok bahan di bawah SUDAH dikurangi pemakaian kedua batch demo itu
// (susu 5−3=2, GDL 100−15=85, maizena 500−60=440, gula 1000−300=700, jahe 300−60=240).

import { todayStr } from './calc.js'

export const TEKNIK_KEMBANG_TAHU =
  '1) Siapkan GDL + maizena dulu (larutkan). 2) Rebus susu sampai mendidih. ' +
  '3) Tuang susu 1–2 menit setelah mendidih, saat masih panas ~85°C ke atas. ' +
  '4) JANGAN tunggu sampai 8 menit — susu keburu dingin dan kembang tahu gagal. ' +
  '5) Diamkan sampai mengeras, sajikan dengan kuah jahe.'

export function defaultState() {
  return {
    products: [
      {
        id: 'prod-kembang-tahu',
        name: 'Kembang Tahu',
        unit: 'cup',
        price: 8000,
        batchSize: 4,
        technique: TEKNIK_KEMBANG_TAHU,
        recipe: [
          { ingredientId: 'ing-susu', qty: 1 },
          { ingredientId: 'ing-gdl', qty: 5 },
          { ingredientId: 'ing-maizena', qty: 20 },
          { ingredientId: 'ing-gula', qty: 100 },
          { ingredientId: 'ing-jahe', qty: 20 },
        ],
      },
    ],
    ingredients: [
      { id: 'ing-susu', name: 'Susu', unit: 'liter', stock: 2, minStock: 1, buyPrice: 15000 },
      { id: 'ing-gdl', name: 'GDL', unit: 'gram', stock: 85, minStock: 20, buyPrice: 200 },
      { id: 'ing-maizena', name: 'Maizena', unit: 'gram', stock: 440, minStock: 100, buyPrice: 12 },
      { id: 'ing-gula', name: 'Gula', unit: 'gram', stock: 700, minStock: 200, buyPrice: 17 },
      { id: 'ing-jahe', name: 'Jahe', unit: 'gram', stock: 240, minStock: 50, buyPrice: 30 },
    ],
    batches: [
      {
        id: 'batch-demo-1',
        productId: 'prod-kembang-tahu',
        date: todayStr(-1),
        usage: [
          { ingredientId: 'ing-susu', qty: 1 },
          { ingredientId: 'ing-gdl', qty: 5 },
          { ingredientId: 'ing-maizena', qty: 20 },
          { ingredientId: 'ing-gula', qty: 100 },
          { ingredientId: 'ing-jahe', qty: 20 },
        ],
        unitsMade: 4,
        unitsSold: 4,
        price: 8000,
      },
      {
        id: 'batch-demo-2',
        productId: 'prod-kembang-tahu',
        date: todayStr(-2),
        usage: [
          { ingredientId: 'ing-susu', qty: 2 },
          { ingredientId: 'ing-gdl', qty: 10 },
          { ingredientId: 'ing-maizena', qty: 40 },
          { ingredientId: 'ing-gula', qty: 200 },
          { ingredientId: 'ing-jahe', qty: 40 },
        ],
        unitsMade: 8,
        unitsSold: 6,
        price: 8000,
      },
    ],
  }
}

/** State kosong (tanpa batch demo) tapi tetap ada produk + bahan default. */
export function emptyState() {
  const s = defaultState()
  s.batches = []
  // Kembalikan stok ke stok awal demo (belum ada pemakaian).
  s.ingredients = [
    { id: 'ing-susu', name: 'Susu', unit: 'liter', stock: 5, minStock: 1, buyPrice: 15000 },
    { id: 'ing-gdl', name: 'GDL', unit: 'gram', stock: 100, minStock: 20, buyPrice: 200 },
    { id: 'ing-maizena', name: 'Maizena', unit: 'gram', stock: 500, minStock: 100, buyPrice: 12 },
    { id: 'ing-gula', name: 'Gula', unit: 'gram', stock: 1000, minStock: 200, buyPrice: 17 },
    { id: 'ing-jahe', name: 'Jahe', unit: 'gram', stock: 300, minStock: 50, buyPrice: 30 },
  ]
  return s
}
