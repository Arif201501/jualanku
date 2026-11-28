// JualanKu — unit test calc.js (node:test bawaan, tanpa framework).
// Verifikasi hitungan demo dengan tangan (lihat demo.js):
//   batch 4 cup: modal 1×15000 + 5×200 + 20×12 + 100×17 + 20×30
//              = 15000+1000+240+1700+600 = Rp18.540
//              hasil 4×8000 = Rp32.000 → laba Rp13.460
//   batch 8 cup: modal ×2 = Rp37.080; hasil 6×8000 = Rp48.000 → laba Rp10.920
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  batchCost, batchRevenue, batchProfit, dailyProfit, dailyRevenue,
  dailyUnitsSold, last7Days, lowStock, remainingUnits, fmtRp, fmtDate, todayStr,
} from '../src/lib/calc.js'
import { defaultState, emptyState } from '../src/lib/demo.js'

const s = defaultState()
const b1 = s.batches.find((b) => b.id === 'batch-demo-1') // 4 cup, laku 4, tgl -1
const b2 = s.batches.find((b) => b.id === 'batch-demo-2') // 8 cup, laku 6, tgl -2

test('modal batch 4 cup = Rp18.540 (hitung tangan)', () => {
  assert.equal(batchCost(b1, s), 18540)
})

test('hasil batch 4 cup = Rp32.000; laba = Rp13.460', () => {
  assert.equal(batchRevenue(b1), 32000)
  assert.equal(batchProfit(b1, s), 13460)
})

test('modal batch 8 cup = Rp37.080; hasil Rp48.000; laba Rp10.920', () => {
  assert.equal(batchCost(b2, s), 37080)
  assert.equal(batchRevenue(b2), 48000)
  assert.equal(batchProfit(b2, s), 10920)
})

test('modal batch tanpa bahan / bahan tak dikenal = 0', () => {
  assert.equal(batchCost({ usage: [] }, s), 0)
  assert.equal(batchCost({ usage: [{ ingredientId: 'tidak-ada', qty: 5 }] }, s), 0)
  assert.equal(batchRevenue({ unitsSold: 0, price: 8000 }), 0)
})

test('laba harian = jumlah laba batch di tanggal itu', () => {
  assert.equal(dailyProfit(s, todayStr(-1)), 13460)
  assert.equal(dailyProfit(s, todayStr(-2)), 10920)
  assert.equal(dailyProfit(s, todayStr(0)), 0) // hari ini belum ada batch
  assert.equal(dailyRevenue(s, todayStr(-1)), 32000)
  assert.equal(dailyUnitsSold(s, todayStr(-2)), 6)
})

test('last7Days: 7 entri urut naik, laba total = 13460 + 10920', () => {
  const days = last7Days(s)
  assert.equal(days.length, 7)
  assert.equal(days[0].date < days[6].date, true)
  assert.equal(days.reduce((a, d) => a + d.profit, 0), 24380)
  assert.equal(days.find((d) => d.date === todayStr(-1)).profit, 13460)
})

test('stok menipis: stock <= minStock (demo: tidak ada yang menipis)', () => {
  assert.deepEqual(lowStock(s), [])
  const t = emptyState()
  t.ingredients.find((i) => i.id === 'ing-susu').stock = 1 // = minStock 1
  t.ingredients.find((i) => i.id === 'ing-gdl').stock = 0
  assert.deepEqual(lowStock(t).map((i) => i.id), ['ing-susu', 'ing-gdl'])
})

test('stok demo sudah dikurangi pemakaian kedua batch (hitung tangan)', () => {
  // Stok awal: susu 5, GDL 100, maizena 500, gula 1000, jahe 300.
  // Pemakaian: batch1 (1,5,20,100,20) + batch2 (2,10,40,200,40).
  const stock = Object.fromEntries(s.ingredients.map((i) => [i.id, i.stock]))
  assert.deepEqual(stock, {
    'ing-susu': 2, 'ing-gdl': 85, 'ing-maizena': 440, 'ing-gula': 700, 'ing-jahe': 240,
  })
})

test('remainingUnits: dibuat − terjual, minimal 0', () => {
  assert.equal(remainingUnits(b1), 0)
  assert.equal(remainingUnits(b2), 2)
  assert.equal(remainingUnits({ unitsMade: 2, unitsSold: 5 }), 0)
})

test('fmtRp / fmtDate / todayStr', () => {
  assert.equal(fmtRp(18540), 'Rp18.540')
  assert.equal(fmtRp(0), 'Rp0')
  assert.equal(fmtRp(null), 'Rp0')
  assert.match(todayStr(), /^\d{4}-\d{2}-\d{2}$/)
  assert.equal(fmtDate(''), '—')
  assert.match(fmtDate('2026-11-27'), /27 Nov 2026/)
})
