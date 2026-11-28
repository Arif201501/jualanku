// JualanKu — unit test calc.js (node:test bawaan, tanpa framework).
// Verifikasi hitungan dengan tangan (lihat demo.js + README):
//   Resep 10 cup, harga jual Rp5.000/cup. Modal satu batch:
//     kedelai 250×24,4=6100; GDL 4×350=1400; maizena 3×167=501;
//     gula merah 150×25=3750; gula pasir 5×260=1300; jahe 150×28=4200;
//     pandan 2×250=500; gas 1×2000=2000; cup 10×500=5000 → TOTAL Rp24.751
//   batch demo 1 (10 cup, laku 10): hasil 10×5000=Rp50.000 → laba Rp25.249
//   batch demo 2 (10 cup, laku 6):  hasil 6×5000=Rp30.000 → laba Rp5.249
//   total laba 7 hari demo = 25249 + 5249 = Rp30.498; hasil 50000+30000; 16 unit.
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  batchCost, batchRevenue, batchProfit, dailyProfit, dailyRevenue,
  dailyUnitsSold, last7Days, lowStock, remainingUnits, fmtRp, fmtRpExact, fmtDate, todayStr,
  availableIngredients,
} from '../src/lib/calc.js'
import { defaultState, emptyState, demoState } from '../src/lib/demo.js'

const s = demoState()
const b1 = s.batches.find((b) => b.id === 'batch-demo-1') // 10 cup, laku 10, tgl -1
const b2 = s.batches.find((b) => b.id === 'batch-demo-2') // 10 cup, laku 6, tgl -2

test('modal batch 10 cup = Rp24.751 (hitung tangan)', () => {
  assert.equal(batchCost(b1, s), 24751)
  assert.equal(batchCost(b2, s), 24751)
})

test('hasil batch demo 1 = Rp50.000; laba = Rp25.249', () => {
  assert.equal(batchRevenue(b1), 50000)
  assert.equal(batchProfit(b1, s), 25249)
})

test('hasil batch demo 2 (laku 6) = Rp30.000; laba = Rp5.249', () => {
  assert.equal(batchRevenue(b2), 30000)
  assert.equal(batchProfit(b2, s), 5249)
})

test('harga jual default produk = Rp5.000/cup, resep per 10 cup, bahan utama kedelai', () => {
  const p = s.products[0]
  assert.equal(p.price, 5000)
  assert.equal(p.batchSize, 10)
  assert.equal(p.recipe.find((r) => r.ingredientId === 'ing-kedelai').qty, 250)
  assert.equal(s.ingredients.some((i) => i.id === 'ing-susu'), false)
  assert.equal(s.ingredients.some((i) => i.id === 'ing-gula'), false)
  assert.equal(s.ingredients.length, 9)
})

test('modal batch tanpa bahan / bahan tak dikenal = 0', () => {
  assert.equal(batchCost({ usage: [] }, s), 0)
  assert.equal(batchCost({ usage: [{ ingredientId: 'tidak-ada', qty: 5 }] }, s), 0)
  assert.equal(batchRevenue({ unitsSold: 0, price: 5000 }), 0)
})

test('state awal KOSONG: tanpa batch, laba Rp0 di semua hari', () => {
  const e = defaultState()
  assert.deepEqual(emptyState(), e)
  assert.equal(e.demo, false)
  assert.equal(e.batches.length, 0)
  assert.equal(dailyProfit(e, todayStr()), 0)
  assert.equal(dailyRevenue(e, todayStr()), 0)
  assert.equal(dailyUnitsSold(e, todayStr()), 0)
  const days = last7Days(e)
  assert.equal(days.length, 7)
  assert.equal(days.reduce((a, d) => a + d.profit, 0), 0)
  assert.equal(days.reduce((a, d) => a + d.revenue, 0), 0)
})

test('laba harian demo = jumlah laba batch di tanggal itu', () => {
  assert.equal(dailyProfit(s, todayStr(-1)), 25249)
  assert.equal(dailyProfit(s, todayStr(-2)), 5249)
  assert.equal(dailyProfit(s, todayStr(0)), 0) // hari ini belum ada batch
  assert.equal(dailyRevenue(s, todayStr(-1)), 50000)
  assert.equal(dailyUnitsSold(s, todayStr(-2)), 6)
})

test('last7Days demo: 7 entri urut naik, laba total = 25249 + 5249', () => {
  const days = last7Days(s)
  assert.equal(days.length, 7)
  assert.equal(days[0].date < days[6].date, true)
  assert.equal(days.reduce((a, d) => a + d.profit, 0), 30498)
  assert.equal(days.reduce((a, d) => a + d.revenue, 0), 50000 + 30000)
  assert.equal(days.reduce((a, d) => a + d.unitsSold, 0), 16)
  assert.equal(days.find((d) => d.date === todayStr(-1)).profit, 25249)
})

test('hasil batch dijumlah dari ledger penjualan, bukan harga terakhir × terjual', () => {
  // Terjual 4 @5000 lalu 6 @6000 → hasil 56000, bukan 10×6000=60000.
  const b = { unitsSold: 10, price: 6000, sales: [{ units: 4, price: 5000 }, { units: 6, price: 6000 }] }
  assert.equal(batchRevenue(b), 56000)
  // Batch lama tanpa ledger tetap dihitung unitsSold × price.
  assert.equal(batchRevenue({ unitsSold: 3, price: 5000 }), 15000)
})

test('stok menipis: stock <= minStock (demo: tidak ada yang menipis)', () => {
  assert.deepEqual(lowStock(s), [])
  const t = emptyState()
  t.ingredients.find((i) => i.id === 'ing-kedelai').stock = 250 // = minStock 250
  t.ingredients.find((i) => i.id === 'ing-gdl').stock = 0
  assert.deepEqual(lowStock(t).map((i) => i.id), ['ing-kedelai', 'ing-gdl'])
})

test('stok demo sudah dikurangi pemakaian kedua batch (hitung tangan)', () => {
  // Stok awal (4 batch): kedelai 1000, GDL 40, maizena 24, gula merah 600,
  // gula pasir 40, jahe 600, pandan 8, gas 8, cup 40.
  // Pemakaian 2 batch: kedelai 500, GDL 8, maizena 6, gula merah 300,
  // gula pasir 10, jahe 300, pandan 4, gas 2, cup 20.
  const stock = Object.fromEntries(s.ingredients.map((i) => [i.id, i.stock]))
  assert.deepEqual(stock, {
    'ing-kedelai': 500, 'ing-gdl': 32, 'ing-maizena': 18, 'ing-gula-merah': 300,
    'ing-gula-pasir': 30, 'ing-jahe': 300, 'ing-pandan': 4, 'ing-gas': 6, 'ing-cup': 20,
  })
})

test('remainingUnits: dibuat − terjual, minimal 0', () => {
  assert.equal(remainingUnits(b1), 0)
  assert.equal(remainingUnits(b2), 4)
  assert.equal(remainingUnits({ unitsMade: 2, unitsSold: 5 }), 0)
})

test('fmtRp / fmtRpExact / fmtDate / todayStr', () => {
  assert.equal(fmtRp(24751), 'Rp24.751')
  assert.equal(fmtRp(0), 'Rp0')
  assert.equal(fmtRp(null), 'Rp0')
  assert.equal(fmtRpExact(24.4), 'Rp24,4')
  assert.equal(fmtRpExact(350), 'Rp350')
  assert.match(todayStr(), /^\d{4}-\d{2}-\d{2}$/)
  assert.equal(fmtDate(''), '—')
  assert.match(fmtDate('2026-11-27'), /27 Nov 2026/)
})

test('availableIngredients (MINOR-2): filter bahan yang sudah ada di resep', () => {
  const ings = s.ingredients // 9 bahan demo
  const fullRecipe = s.products[0].recipe // 9 bahan lengkap
  assert.equal(ings.length, 9)
  assert.equal(fullRecipe.length, 9)
  // Semua 9 sudah di resep → tidak ada yang bisa ditambah.
  assert.deepEqual(availableIngredients(ings, fullRecipe), [])
  // Resep kosong → semua 9 tersedia.
  assert.equal(availableIngredients(ings, []).length, 9)
  // Resep 8 bahan (tanpa GDL) → hanya GDL yang tersedia.
  const partial = fullRecipe.filter((r) => r.ingredientId !== 'ing-gdl')
  assert.deepEqual(availableIngredients(ings, partial).map((i) => i.id), ['ing-gdl'])
  // Resep null/undefined diperlakukan sebagai kosong.
  assert.equal(availableIngredients(ings, null).length, 9)
  assert.equal(availableIngredients([], fullRecipe).length, 0)
})
