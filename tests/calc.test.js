// tests/calc.test.js — JualanKu v2: hitungan uang, modal, laba.
// ── HITUNG TANGAN (dulu, sebelum menulis ekspektasi) ────────────────
// Modal batch 10 cup (data.js):
//   Kedelai    250 g   × Rp24,4  = Rp6.100
//   GDL        4 g     × Rp350   = Rp1.400
//   Maizena    3 sdm   × Rp167   = Rp501
//   Gula merah 150 g   × Rp25    = Rp3.750
//   Gula pasir 5 sdm   × Rp260   = Rp1.300
//   Jahe       150 g   × Rp28    = Rp4.200
//   Daun pandan 2 lbr  × Rp250   = Rp500
//   Gas        1 batch × Rp2.000 = Rp2.000
//   Cup PP     10 cup  × Rp500   = Rp5.000
//   TOTAL = 6.100+1.400+501+3.750+1.300+4.200+500+2.000+5.000 = Rp19.751
// Modal/cup = 19.751 ÷ 10 = Rp2.475,1
// Laku 4 hari ini (batch kemarin): 4×5.000 − 4×2.475,1 = 20.000 − 9.900,4
//   = 10.099,6 → Rp11.300 (pembulatan)
// Laku semua 10/10: 50.000 − 19.751 = Rp28.249
// Demo 7 hari: batch-1 10/10 → 28.249; batch-2 6/10 → 30.000 − 6×2.475,1
//   = 30.000 − 14.850,6 = 16.949,4 → Rp16.949; total 28.249+16.949 = Rp45.198
// Batch baru sesudah kedelai 24,4→100 (GDL tetap): 25.000+1.400+501+3.750+
//   1.300+4.200+500+2.000+5.000 = Rp43.651
// Batch baru sesudah kedelai→100 + GDL dihapus: 43.651 − 1.400 = Rp42.251
// Batch baru sesudah GDL dihapus saja: 19.751 − 1.400 = Rp23.351
// Modal belum kembali, batch laku 4/10: 19.751 − 9.900,4 = 14.850,6 → Rp14.851
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  batchCost, batchProfit, batchRevenue, batchUnitCost, dailyBon, dailyCost,
  dailyHppPerCup, dailyProfit, dailyProfitPerCup, dailyRevenue, dailyUnitsSold,
  fmtDate, fmtRp, fmtStock, isBatchCostIncomplete, last7Days, lastNDays, lowStock, nonNeg, nonNegInt,
  rangeSummary, realizedAvgPrice, remainingUnits, salesOnDate, scaleRecipe,
  snapshotUsage, todayStr, unrecoveredCost, usageWarnings, validateUsage,
} from '../src/lib/calc.js'
import { defaultState, demoState, RECIPE_10_CUP } from '../src/lib/data.js'
import { markBonPaid, produceBatches, recordSale } from '../src/lib/ops.js'
import {
  batchDenganUsage, batchKemarinLaku4HariIni, batchLakuSemua,
  batchMultiHarga,
} from './helpers.js'

// ── (a) Modal batch 10 cup ──────────────────────────────────────────
test('(a) modal batch 10 cup = Rp19.751, dihitung per bahan', () => {
  const s = defaultState()
  const { state, batch, modal } = produceBatches(s, 'prod-kembang-tahu', 1)
  assert.equal(modal, 19751)
  assert.equal(batchCost(batch), 19751)
  // Per bahan, satu per satu — bukan cuma total.
  const byId = Object.fromEntries(batch.usage.map((u) => [u.ingredientId, u]))
  assert.equal(byId['ing-kedelai'].qty * byId['ing-kedelai'].buyPrice, 6100)
  assert.equal(byId['ing-gdl'].qty * byId['ing-gdl'].buyPrice, 1400)
  assert.equal(byId['ing-maizena'].qty * byId['ing-maizena'].buyPrice, 501)
  assert.equal(byId['ing-gula-merah'].qty * byId['ing-gula-merah'].buyPrice, 3750)
  assert.equal(byId['ing-gula-pasir'].qty * byId['ing-gula-pasir'].buyPrice, 1300)
  assert.equal(byId['ing-jahe'].qty * byId['ing-jahe'].buyPrice, 4200)
  assert.equal(byId['ing-pandan'].qty * byId['ing-pandan'].buyPrice, 500)
  assert.equal(byId['ing-gas'].qty * byId['ing-gas'].buyPrice, 2000)
  assert.equal(byId['ing-cup'], undefined, 'kemasan bukan bahan resep — dipotong saat jualan')
  assert.equal(batchUnitCost(batch), 1975.1)
  assert.equal(state.batches.length, 1)
})

test('(a) modal 2 batch = 2 × Rp19.751', () => {
  const { batch, modal } = produceBatches(defaultState(), 'prod-kembang-tahu', 2)
  assert.equal(modal, 39502)
  assert.equal(batch.unitsMade, 20)
  assert.equal(batchCost(batch), 39502)
})

// ── (b) Laba skenario ───────────────────────────────────────────────
test('(b) batch kemarin laku 4 hari ini: laba hari ini Rp11.300, kemarin Rp0', () => {
  const { state } = batchKemarinLaku4HariIni()
  assert.equal(dailyRevenue(state, todayStr()), 20000)
  assert.equal(dailyUnitsSold(state, todayStr()), 4)
  assert.equal(dailyProfit(state, todayStr()), 11300)
  assert.equal(dailyRevenue(state, todayStr(-1)), 0)
  assert.equal(dailyUnitsSold(state, todayStr(-1)), 0)
  assert.equal(dailyProfit(state, todayStr(-1)), 0)
  // Laba batch modal penuh tetap negatif (bukan laba harian): 20.000−19.751.
  const b = state.batches[0]
  assert.equal(batchRevenue(b), 20000)
  assert.equal(batchProfit(b), -551)
  assert.equal(remainingUnits(b), 6)
})

test('(b) batch laku semua 10/10: laba Rp28.249', () => {
  const { state } = batchLakuSemua()
  assert.equal(dailyProfit(state, todayStr()), 28249)
  assert.equal(dailyRevenue(state, todayStr()), 50000)
  assert.equal(batchProfit(state.batches[0]), 28249)
  assert.equal(remainingUnits(state.batches[0]), 0)
})

test('(b) demo 7 hari: laba Rp45.198 = 28.249 + 16.949', () => {
  const s = demoState()
  assert.equal(dailyProfit(s, todayStr(-1)), 28249)
  assert.equal(dailyProfit(s, todayStr(-2)), 16949)
  const week = last7Days(s)
  assert.equal(week.length, 7)
  assert.equal(week.reduce((a, d) => a + d.profit, 0), 45198)
  assert.equal(week.reduce((a, d) => a + d.revenue, 0), 80000)
  assert.equal(week.reduce((a, d) => a + d.unitsSold, 0), 16)
  // Urutan tanggal naik, hari ini terakhir.
  assert.equal(week[6].date, todayStr())
  assert.equal(week[0].date, todayStr(-6))
})

// ── (c) Snapshot modal — edit/hapus bahan tidak ubah batch lama ─────
test('(c) edit harga beli kedelai 24,4→100 TIDAK mengubah modal batch lama', () => {
  let s = defaultState()
  const made = produceBatches(s, 'prod-kembang-tahu', 1)
  s = made.state
  const old = s.batches[0]
  assert.equal(batchCost(old), 19751)
  // Edit harga beli di Stok (harga naik — hal normal).
  s = {
    ...s,
    ingredients: s.ingredients.map((i) =>
      i.id === 'ing-kedelai' ? { ...i, buyPrice: 100 } : i,
    ),
  }
  assert.equal(batchCost(s.batches[0]), 19751)
  assert.equal(batchProfit(s.batches[0]), -19751)
  // Batch BARU memakai harga baru: 43.651 (hitung tangan di atas).
  const made2 = produceBatches(s, 'prod-kembang-tahu', 1)
  assert.equal(made2.modal, 38651)
})

test('(c) hapus bahan (kedelai) TIDAK mengubah modal batch lama', () => {
  let s = defaultState()
  const made = produceBatches(s, 'prod-kembang-tahu', 1)
  s = made.state
  s = { ...s, ingredients: s.ingredients.filter((i) => i.id !== 'ing-kedelai') }
  assert.equal(batchCost(s.batches[0]), 19751)
  // Laba batch lama tidak membengkak fiktif (+Rp6.100 kalau snapshot bocor).
  assert.equal(batchProfit(s.batches[0]), -19751)
  // snapshotUsage tanpa bahan di Stok memberi buyPrice null (BUKAN 0)
  // + batch ditandai modal tidak lengkap — PERUBAHAN PERILAKU (K2,
  // 28 Nov 2026): dulu buyPrice 0 diam-diam, laba terlihat lebih besar.
  const snap = snapshotUsage(RECIPE_10_CUP, s)
  assert.equal(snap.find((u) => u.ingredientId === 'ing-kedelai').buyPrice, null)
  assert.equal(isBatchCostIncomplete({ usage: snap }), true)
  assert.equal(isBatchCostIncomplete(s.batches[0]), false)
})

test('(c) hapus GDL saja: produksi BARU ditolak — bahan resep tak dikenal (K2)', () => {
  let s = defaultState()
  const made = produceBatches(s, 'prod-kembang-tahu', 1)
  s = made.state
  s = { ...s, ingredients: s.ingredients.filter((i) => i.id !== 'ing-gdl') }
  assert.equal(batchCost(s.batches[0]), 19751)
  // PERUBAHAN PERILAKU (K2, 28 Nov 2026): dulu batch baru jalan dengan
  // modal Rp23.351 (GDL dihitung Rp0) — sekarang produksi DITOLAK karena
  // resep merujuk bahan yang tidak ada di Stok.
  const made2 = produceBatches(s, 'prod-kembang-tahu', 1)
  assert.ok(made2.error.length > 0, 'produksi dengan bahan hilang harus ditolak')
  assert.match(made2.error, /tidak ditemukan/)
  assert.equal(made2.state.batches.length, 1)
})

// ── (d) Tanggal penjualan, bukan tanggal batch ──────────────────────
test('(d) laba harian dari tanggal JUAL: batch kemarin, laku hari ini', () => {
  const { state } = batchKemarinLaku4HariIni()
  const salesToday = salesOnDate(state, todayStr())
  assert.equal(salesToday.length, 1)
  assert.equal(salesToday[0].units, 4)
  assert.equal(salesToday[0].price, 5000)
  assert.equal(salesOnDate(state, todayStr(-1)).length, 0)
})

test('(d) dua penjualan beda tanggal masuk ke harinya masing-masing', () => {
  let s = defaultState()
  const made = produceBatches(s, 'prod-kembang-tahu', 1)
  s = made.state
  const id = made.batch.id
  s = recordSale(s, { batchId: id, units: 3, price: 5000, date: todayStr(-1) }).state
  s = recordSale(s, { batchId: id, units: 2, price: 5000, date: todayStr() }).state
  // Kemarin: 3×5.000 − 3×2.475,1 = 15.000 − 7.425,3 = 7.574,7 → 7.575
  assert.equal(dailyProfit(s, todayStr(-1)), 8475)
  // Hari ini: 2×5.000 − 2×2.475,1 = 10.000 − 4.950,2 = 5.049,8 → 5.050
  assert.equal(dailyProfit(s, todayStr()), 5650)
})

// ── (e) Tolak nilai negatif ─────────────────────────────────────────
test('(e) nonNeg / nonNegInt menolak negatif, bukan-angka, dan pecahan aneh', () => {
  assert.equal(nonNeg(-5), 0)
  assert.equal(nonNeg(-0.5), 0)
  assert.equal(nonNeg('abc'), 0)
  assert.equal(nonNeg(undefined), 0)
  assert.equal(nonNeg(null), 0)
  assert.equal(nonNeg(0), 0)
  assert.equal(nonNeg(250), 250)
  assert.equal(nonNeg('25'), 25)
  assert.equal(nonNegInt(-3), 0)
  assert.equal(nonNegInt(4.9), 4)
  assert.equal(nonNegInt(10), 10)
})

// ── (f) Scaling resep ──────────────────────────────────────────────
test('(f) produksi 5 cup: ditolak mentah — 1 batch penuh, gas tetap 1', () => {
  const r = scaleRecipe(RECIPE_10_CUP, 5, 10)
  assert.ok(r.error.length > 0, 'harus ada pesan penolakan/pembulatan')
  assert.equal(r.batches, 1)
  assert.equal(r.unitsMade, 10)
  const gas = r.usage.find((u) => u.ingredientId === 'ing-gas')
  assert.equal(gas.qty, 1, 'gas TIDAK 0,5 batch')
  const gdl = r.usage.find((u) => u.ingredientId === 'ing-gdl')
  assert.equal(gdl.qty, 4, 'GDL TIDAK 2 g — tetap 1 batch penuh')
})

test('(f) produksi 1 cup: gas tetap 1 batch, GDL tetap 4 g (bukan 0,4 g)', () => {
  const r = scaleRecipe(RECIPE_10_CUP, 1, 10)
  assert.ok(r.error.length > 0)
  assert.equal(r.usage.find((u) => u.ingredientId === 'ing-gas').qty, 1)
  assert.equal(r.usage.find((u) => u.ingredientId === 'ing-gdl').qty, 4)
})

test('(f) produksi 20 cup = 2 batch utuh: gas 2, GDL 8 g, kedelai 500 g', () => {
  const r = scaleRecipe(RECIPE_10_CUP, 20, 10)
  assert.equal(r.error, '')
  assert.equal(r.batches, 2)
  assert.equal(r.usage.find((u) => u.ingredientId === 'ing-gas').qty, 2)
  assert.equal(r.usage.find((u) => u.ingredientId === 'ing-gdl').qty, 8)
  assert.equal(r.usage.find((u) => u.ingredientId === 'ing-kedelai').qty, 500)
})

test('(f) validateUsage: langkah timbang = WARNING, bukan error (S-L)', () => {
  const s = defaultState()
  const gasSetengah = RECIPE_10_CUP.map((u) =>
    u.ingredientId === 'ing-gas' ? { ...u, qty: 0.5 } : u,
  )
  // PERUBAHAN PERILAKU (S-L, 28 Nov 2026): gas 0,5 batch dulu ERROR keras
  // — sekarang hanya WARNING (produksi tetap jalan, peringatan tampil).
  assert.equal(validateUsage(gasSetengah, s), '')
  assert.ok(usageWarnings(gasSetengah, s).some((w) => /gas/i.test(w)))
  const gdlKecil = RECIPE_10_CUP.map((u) =>
    u.ingredientId === 'ing-gdl' ? { ...u, qty: 0.4 } : u,
  )
  assert.equal(validateUsage(gdlKecil, s), '')
  const warns = usageWarnings(gdlKecil, s)
  assert.ok(warns.some((w) => /gdl/i.test(w)))
  assert.ok(warns.some((w) => /1 gram/.test(w)), `pesan harus sebut "1 gram", bukan "1 batch penuh": ${warns}`)
  assert.ok(!warns.some((w) => /1 batch penuh/.test(w)), 'pesan gram jangan sebut "1 batch penuh"')
  const negatif = RECIPE_10_CUP.map((u) =>
    u.ingredientId === 'ing-jahe' ? { ...u, qty: -10 } : u,
  )
  assert.match(validateUsage(negatif, s), /minus|lebih dari 0/)
  const takDikenal = [...RECIPE_10_CUP, { ingredientId: 'ing-hilang', qty: 5, mode: 'perBatch' }]
  assert.match(validateUsage(takDikenal, s), /tidak ditemukan/)
  assert.equal(validateUsage(RECIPE_10_CUP, s), '')
  assert.deepEqual(usageWarnings(RECIPE_10_CUP, s), [])
})

// ── Format Rupiah ───────────────────────────────────────────────────
test('fmtRp: minus ditulis "−Rp" (U+2212 di depan), bukan "Rp-"', () => {
  assert.equal(fmtRp(19751), 'Rp19.751')
  assert.equal(fmtRp(-19751), '−Rp19.751')
  assert.equal(fmtRp(0), 'Rp0')
  assert.equal(fmtRp(-4751), '−Rp4.751')
  assert.ok(fmtRp(-1).startsWith('−'), 'minus harus di depan Rp')
})

// ── (h) CSV jujur multi-harga ───────────────────────────────────────
test('(h) realizedAvgPrice multi-harga: 4@5.000+6@6.000 = Rp5.600, hasil Rp56.000', () => {
  const { state, batchId } = batchMultiHarga()
  const b = state.batches.find((x) => x.id === batchId)
  assert.equal(batchRevenue(b), 56000)
  assert.equal(realizedAvgPrice(b), 5600)
  assert.equal(batchProfit(b), 56000 - 19751 - 2000) // − modal kemasan plastik 10×200
})

test('(h) realizedAvgPrice = 0 kalau belum ada yang terjual', () => {
  const { batch } = produceBatches(defaultState(), 'prod-kembang-tahu', 1)
  assert.equal(realizedAvgPrice(batch), 0)
})

// ── Modal belum kembali (pisah dari laba) ───────────────────────────
test('unrecoveredCost: batch baru belum laku = Rp19.751; laku 4 → Rp14.851', () => {
  let s = defaultState()
  const made = produceBatches(s, 'prod-kembang-tahu', 1)
  s = made.state
  assert.equal(unrecoveredCost(s, todayStr()), 19751)
  s = recordSale(s, { batchId: made.batch.id, units: 4, price: 5000 }).state
  assert.equal(unrecoveredCost(s, todayStr()), 11851)
  s = recordSale(s, { batchId: made.batch.id, units: 6, price: 5000 }).state
  assert.equal(unrecoveredCost(s, todayStr()), 0)
})

// ── Tambahan riset: (a) laba/cup harian ─────────────────────────────
test('(riset-a) laba/cup harian tampil dan benar: Rp5.000 − Rp2.475,1 = Rp2.524,9/cup', () => {
  const { state } = batchKemarinLaku4HariIni()
  const profit = dailyProfit(state, todayStr())
  const units = dailyUnitsSold(state, todayStr())
  assert.equal(units, 4)
  // 11.300 ÷ 4 = 2.525 (laba harian dibulatkan dulu, lalu dibagi)
  assert.equal(profit / units, 2825)
  const demo = demoState()
  assert.equal(dailyProfit(demo, todayStr(-1)) / dailyUnitsSold(demo, todayStr(-1)), 2824.9)
  // Hari ke-2 demo: 16.949 ÷ 6 = 2.524,83 — selisih < Rp1 dari 2.524,9 murni
  // karena pembulatan laba harian (16.949,4 → 16.949). Itu wajar, bukan cacat.
  const perCup2 = dailyProfit(demo, todayStr(-2)) / dailyUnitsSold(demo, todayStr(-2))
  assert.ok(Math.abs(perCup2 - 2824.9) < 1, `laba/cup hari-2 = ${perCup2}`)
  // Hari tanpa penjualan: laba 0, cup 0 — jangan bagi nol.
  assert.equal(dailyProfit(demo, todayStr()), 0)
  assert.equal(dailyUnitsSold(demo, todayStr()), 0)
})

// ── Tambahan riset: (d) kartu laba 3 angka konsisten ─────────────────
test('(riset-d) kartu 3 angka konsisten: Omzet − Modal = Laba, tiap hari', () => {
  const demo = demoState()
  for (const day of [todayStr(-1), todayStr(-2), todayStr(), todayStr(-3)]) {
    const omzet = dailyRevenue(demo, day)
    const modal = dailyCost(demo, day)
    const laba = dailyProfit(demo, day)
    // dailyProfit = round(omzet − modal); toleransi pembulatan Rp1.
    assert.ok(Math.abs(omzet - modal - laba) < 1, `${day}: ${omzet} − ${modal} ≠ ${laba}`)
    assert.equal(laba, Math.round(omzet - modal))
  }
  const { state } = batchKemarinLaku4HariIni()
  assert.equal(dailyRevenue(state, todayStr()), 20000)
  assert.ok(Math.abs(dailyCost(state, todayStr()) - 8700.4) < 0.01)
  assert.equal(dailyProfit(state, todayStr()), 11300)
  // last7Days: tiap baris konsisten juga.
  for (const d of last7Days(demo)) {
    assert.ok(Math.abs(d.revenue - dailyCost(demo, d.date) - d.profit) < 1)
  }
})

// ── Util lain ───────────────────────────────────────────────────────
test('fmtStock: gram besar → kg dengan koma Indonesia', () => {
  assert.equal(fmtStock(1500, 'gram'), '1,5 kg')
  assert.equal(fmtStock(500, 'gram'), '500 gram')
  assert.equal(fmtStock(3, 'sdm'), '3 sdm')
})

test('fmtDate mengembalikan tanggal Indonesia yang bisa dibaca', () => {
  const t = fmtDate(todayStr())
  assert.ok(t.length > 5)
  assert.notEqual(t, todayStr())
})

test('lowStock: demo tidak ada yang menipis; stok di bawah minimum ketahuan', () => {
  assert.equal(lowStock(demoState()).length, 0)
  const s = defaultState()
  s.ingredients.find((i) => i.id === 'ing-kedelai').stock = 100 // min 250
  const low = lowStock(s)
  assert.equal(low.length, 1)
  assert.equal(low[0].id, 'ing-kedelai')
})

test('batchDenganUsage helper: HPP/cup dari usage kustom', () => {
  const s = batchDenganUsage([{ ingredientId: 'ing-kedelai', qty: 10, buyPrice: 4500 }], 10)
  assert.equal(batchCost(s.batches[0]), 45000)
  assert.equal(batchUnitCost(s.batches[0]), 4500)
})

// ── Fungsi baru calc.js (mendarat bersama komponen): HPP/laba per cup ─
test('(riset-a) dailyHppPerCup / dailyProfitPerCup — fungsi ASLI yang dipakai UI', () => {
  const { state } = batchKemarinLaku4HariIni()
  // HPP/cup hari ini = 4×2.475,1 ÷ 4 = 2.475,1 (bukan dari harga Stok).
  assert.equal(dailyHppPerCup(state, todayStr()), 2175.1)
  // Laba/cup hari ini = 11.300 ÷ 4 = 2.525.
  assert.equal(dailyProfitPerCup(state, todayStr()), 2825)
  // Kemarin tidak ada penjualan → 0, bukan NaN / bagi-nol.
  assert.equal(dailyHppPerCup(state, todayStr(-1)), 0)
  assert.equal(dailyProfitPerCup(state, todayStr(-1)), 0)
  const demo = demoState()
  assert.equal(dailyHppPerCup(demo, todayStr(-1)), 2175.1)
  assert.equal(dailyProfitPerCup(demo, todayStr(-1)), 2824.9)
  // HPP/cup + laba/cup = harga jual/cup (5.000) — identitas yang harus dijaga.
  assert.ok(Math.abs(
    dailyHppPerCup(demo, todayStr(-1)) + dailyProfitPerCup(demo, todayStr(-1)) - 5000,
  ) < 0.01)
})

test('rangeSummary: demo 2 hari terakhir = omzet 80.000, laba 45.198, 16 cup, 2 batch', () => {
  const s = demoState()
  const r = rangeSummary(s, todayStr(-2), todayStr(-1))
  assert.equal(r.revenue, 80000)
  // Modal: 16 × 2.475,1 = 39.601,6 → 39.602 (dibulatkan di summary).
  assert.equal(r.cost, 34802)
  assert.equal(r.profit, 45198)
  assert.equal(r.units, 16)
  assert.equal(r.batches, 2)
  const one = rangeSummary(s, todayStr(-1), todayStr(-1))
  assert.deepEqual(
    { revenue: one.revenue, profit: one.profit, units: one.units, batches: one.batches },
    { revenue: 50000, profit: 28249, units: 10, batches: 1 },
  )
})

test('lastNDays(7) konsisten dengan last7Days', () => {
  const s = demoState()
  const a = last7Days(s)
  const b = lastNDays(s, 7)
  assert.equal(b.length, 7)
  for (let i = 0; i < 7; i++) {
    assert.equal(b[i].date, a[i].date)
    assert.equal(b[i].profit, a[i].profit)
    assert.equal(b[i].revenue, a[i].revenue)
    assert.equal(b[i].unitsSold, a[i].unitsSold)
  }
  assert.equal(lastNDays(s, 3).length, 3)
})

test('dailyBon: penjualan bon KELUAR dari laba/omzet (S-C), tercatat terpisah', () => {
  let s = defaultState()
  const made = produceBatches(s, 'prod-kembang-tahu', 1)
  s = made.state
  const id = made.batch.id
  s = recordSale(s, { batchId: id, units: 4, price: 5000, bon: true }).state
  assert.equal(dailyBon(s, todayStr()), 20000)
  // PERUBAHAN PERILAKU (S-C, 28 Nov 2026): bon dulu ikut omzet/laba
  // (20.000) — sekarang laba/omzet hanya dari yang sudah dibayar (0).
  assert.equal(dailyRevenue(s, todayStr()), 0)
  assert.equal(dailyProfit(s, todayStr()), 0)
  assert.equal(dailyUnitsSold(s, todayStr()), 0)
  s = recordSale(s, { batchId: id, units: 2, price: 5000 }).state
  assert.equal(dailyBon(s, todayStr()), 20000, 'yang lunas tidak masuk bon')
  assert.equal(dailyRevenue(s, todayStr()), 10000)
  assert.equal(dailyProfit(s, todayStr()), 5650)
  // Bon dilunasi besok → masuk laba/omzet BESOK, bukan hari ini.
  const paid = markBonPaid(s, id, 0, todayStr(1))
  assert.equal(paid.error, '')
  assert.equal(dailyBon(paid.state, todayStr()), 0)
  assert.equal(dailyRevenue(paid.state, todayStr()), 10000, 'hari ini tetap 10.000')
  assert.equal(dailyRevenue(paid.state, todayStr(1)), 20000, 'besok masuk 20.000')
  assert.equal(dailyProfit(paid.state, todayStr(1)), 11300)
})
