// tests/fixes.test.js — JualanKu v2: test perbaikan review 28 Nov 2026.
// Satu file per kelompok temuan (K1–K2, S-A–S-P, R-B/R-D, M1/M2/M4/M5).
// Semua angka dihitung tangan dari resep preset (modal batch Rp19.751).
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addDaysStr, bonList, dailyProfit, dailyRevenue, fmtRp, formatUnitCounts,
  hppWarning, rangeSummary, readyUnitsByUnit, realizedAvgPrice, scaleRecipe,
  summaryByProduct, todayStr, unitsSoldByUnit, unitsSoldByUnitInRange,
  usagePerUnit,
} from '../src/lib/calc.js'
import {
  buyProduct, closeDay, deleteBatch, deleteIngredient, deleteSale, editSale, markBonPaid,
  produceBatches, recordSale, recordSaleFifo, saveBusiness, saveIngredient, saveProduct, setIngredientStock,
  updateBonDueDate,
} from '../src/lib/ops.js'
import {
  exportJson, importJson, needsOnboarding,
} from '../src/lib/store.js'
import { defaultState, demoState, formatReceiptText, RECEIPT_TEMPLATE_DEFAULT } from '../src/lib/data.js'
import { buildCatalog, parseMessage } from '../src/agent/parser.js'
import { buildContextSummary, dailySummary, findLastSale, fullDailySummary, handleAgentMessage, confirmPending, previewEntry, validateWriteEntry } from '../src/agent/engine.js'
import { verifyLlmAnswer } from '../src/agent/llm.js'

function stateSatuBatch() {
  return produceBatches(defaultState(), 'prod-kembang-tahu', 1).state
}

// ── K1: deleteBatch ditolak bila sudah ada penjualan ──────────────────
test('K1: deleteBatch DITOLAK bila batch sudah laku; stok + riwayat utuh', () => {
  let s = stateSatuBatch()
  const id = s.batches[0].id
  s = recordSale(s, { batchId: id, units: 6, price: 5000 }).state
  const r = deleteBatch(s, id)
  assert.ok(r.error.length > 0)
  assert.match(r.error, /sudah ada penjualan/)
  assert.match(r.error, /hapus penjualannya dulu/)
  assert.equal(r.state.batches.length, 1, 'batch tidak terhapus')
  assert.equal(r.state.batches[0].unitsSold, 6, 'riwayat penjualan utuh')
  assert.equal(r.state.ingredients.find((i) => i.id === 'ing-kedelai').stock, 750, 'stok tidak mengembang')
})

test('K1: deleteBatch batch BELUM laku tetap kembalikan stok penuh', () => {
  const s = stateSatuBatch()
  const id = s.batches[0].id
  const r = deleteBatch(s, id)
  assert.equal(r.error, '')
  assert.equal(r.state.batches.length, 0)
  assert.equal(r.state.ingredients.find((i) => i.id === 'ing-kedelai').stock, 1000)
})

// ── K2: deleteIngredient + snapshotUsage/validateUsage ────────────────
test('K2: deleteIngredient bahan tak-ber-resep lolos; bahan tak dikenal ditolak', () => {
  const s = defaultState()
  const extra = saveIngredient(s, { name: 'Plastik', unit: 'pcs', stock: 5, minStock: 0, buyPrice: 100 })
  assert.equal(deleteIngredient(extra.state, extra.ingredient.id).error, '')
  const missing = deleteIngredient(s, 'ing-tidak-ada')
  assert.ok(missing.error.length > 0)
  assert.match(missing.error, /tidak ditemukan/)
})

// ── S-A: findLastSale numerik (10+ penjualan sehari) ──────────────────
test('S-A: findLastSale benar dengan 11 penjualan di tanggal sama (indeks 10, bukan 9)', () => {
  let s = stateSatuBatch()
  const id = s.batches[0].id
  // 11 penjualan 1 cup — indeks 0..10; yang terakhir = indeks 10.
  // Harga dibedakan per penjualan supaya terpilihnya bisa dibuktikan.
  for (let i = 0; i < 11; i++) {
    // Batch hanya 10 cup — pakai 2 batch: 10 + 1.
    if (i === 10) s = produceBatches(s, 'prod-kembang-tahu', 1).state
    const target = i < 10 ? id : s.batches[1].id
    const r = recordSale(s, { batchId: target, units: 1, price: 5000 + i, date: todayStr() })
    assert.equal(r.error, '', `penjualan ${i} harus lolos`)
    s = r.state
  }
  const last = findLastSale(s)
  assert.equal(last.sale.price, 5010, 'penjualan terakhir = harga 5.010 (indeks 10)')
  assert.equal(last.batchId, s.batches[1].id)
})

test('S-A: penjualan baru membawa createdAt (timestamp)', () => {
  const s = stateSatuBatch()
  const r = recordSale(s, { batchId: s.batches[0].id, units: 1, price: 5000 })
  assert.ok(Number.isFinite(r.state.batches[0].sales[0].createdAt))
  assert.ok(r.state.batches[0].sales[0].createdAt > 0)
})

// ── S-C: bon keluar dari laba/omzet + dueDate + lunas ─────────────────
test('S-C: bon dapat dueDate default 7 hari setelah penjualan', () => {
  const s = stateSatuBatch()
  const r = recordSale(s, { batchId: s.batches[0].id, units: 2, price: 5000, bon: true, date: todayStr() })
  assert.equal(r.error, '')
  assert.equal(r.state.batches[0].sales[0].dueDate, addDaysStr(todayStr(), 7))
  const bons = bonList(r.state)
  assert.equal(bons.length, 1)
  assert.equal(bons[0].total, 10000)
})

test('S-C: updateBonDueDate bisa diubah; tanggal tak valid ditolak', () => {
  const s = stateSatuBatch()
  const id = s.batches[0].id
  const sold = recordSale(s, { batchId: id, units: 1, price: 5000, bon: true }).state
  const ok = updateBonDueDate(sold, id, 0, addDaysStr(todayStr(), 3))
  assert.equal(ok.error, '')
  assert.equal(ok.state.batches[0].sales[0].dueDate, addDaysStr(todayStr(), 3))
  assert.ok(updateBonDueDate(sold, id, 0, 'kemarin').error.length > 0)
})

test('S-C: markBonPaid dua kali → yang kedua ditolak', () => {
  const s = stateSatuBatch()
  const id = s.batches[0].id
  const sold = recordSale(s, { batchId: id, units: 1, price: 5000, bon: true }).state
  const first = markBonPaid(sold, id, 0)
  assert.equal(first.error, '')
  assert.ok(markBonPaid(first.state, id, 0).error.length > 0)
})

// ── S-D: hppWarning tanpa harga → '' (tidak ada default Rp5.000) ─────
test('S-D: hppWarning tanpa sellPrice tidak memberi peringatan (bukan default 5000)', () => {
  assert.equal(hppWarning(4500), '')
  assert.equal(hppWarning(4500, undefined), '')
  assert.equal(hppWarning(4500, 0), '')
  assert.ok(hppWarning(4000, 5000).length > 0, '80% = kritis')
  assert.ok(hppWarning(3500, 5000).length > 0, '70% = waspada')
  assert.equal(hppWarning(3499, 5000), '')
})

// ── S-F: recordSaleFifo lintas batch; recordSale tetap satu batch ─────
test('S-F: recordSaleFifo jual 12 cup lintas 2 batch (10+2), total Rp60.000', () => {
  let s = defaultState()
  s = produceBatches(s, 'prod-kembang-tahu', 1).state
  s = produceBatches(s, 'prod-kembang-tahu', 1).state
  const r = recordSaleFifo(s, { productId: 'prod-kembang-tahu', units: 12 })
  assert.equal(r.error, '')
  assert.equal(r.total, 60000)
  assert.deepEqual(r.sales.map((x) => x.units).sort((a, b) => a - b), [2, 10])
  assert.equal(r.state.batches.reduce((a, b) => a + b.unitsSold, 0), 12)
})

test('S-F: recordSaleFifo ATOMIK — stok kurang → tidak ada yang tercatat', () => {
  let s = defaultState()
  s = produceBatches(s, 'prod-kembang-tahu', 1).state
  const r = recordSaleFifo(s, { productId: 'prod-kembang-tahu', units: 12 })
  assert.ok(r.error.length > 0)
  assert.equal(r.state.batches[0].unitsSold, 0)
  // recordSale primitif tetap menolak 12 dalam satu panggilan.
  assert.ok(recordSale(s, { productId: 'prod-kembang-tahu', units: 12 }).error.length > 0)
})

// ── S-H: parser menolak qty <= 0; fmtRp tidak "Rp∞" ──────────────────
test('S-H: parser menolak "jual 0", "produksi 0 batch", "beli kedelai 0 kg"', () => {
  const cat = buildCatalog(defaultState())
  for (const text of ['jual 0 cup', 'produksi 0 batch', 'beli kedelai 0 kg', 'jual 0', 'masak 0 batch']) {
    const { entries, unknowns } = parseMessage(text, cat)
    assert.equal(entries.length, 0, `${text} tidak boleh jadi entry`)
    assert.equal(unknowns.length, 1)
    assert.match(unknowns[0].reason, /lebih dari 0/)
  }
})

test('S-H: fmtRp tidak pernah menghasilkan "Rp∞"', () => {
  assert.equal(fmtRp(Infinity), 'Rp0')
  assert.equal(fmtRp(-Infinity), 'Rp0')
  assert.equal(fmtRp(NaN), 'Rp0')
  assert.equal(fmtRp(10000), 'Rp10.000')
})

// ── S-I: Agen tanpa produk → "Belum ada produk", bukan crash ─────────
test('S-I: Agen tanpa produk: jual/produksi dibalas "Belum ada produk"', () => {
  const s = { ...defaultState(), products: [], batches: [] }
  const jual = handleAgentMessage(s, 'Jual 4 cup')
  assert.equal(jual.pending, null)
  assert.ok(jual.messages.join(' ').includes('Belum ada produk'))
  const prod = handleAgentMessage(s, 'Produksi 1 batch')
  assert.equal(prod.pending, null)
  assert.ok(prod.messages.join(' ').includes('Belum ada produk'))
  assert.equal(validateWriteEntry(s, { kind: 'sale', units: 4 }), 'Belum ada produk. Tambah produk dulu di Pengaturan.')
  assert.equal(previewEntry(s, { kind: 'sale', units: 4 }), null)
})

// ── S-J: total tercatat = total yang disebut ──────────────────────────
test('S-J: "Jual 3 cup 10 ribu" → tercatat Rp10.000 (bukan Rp9.999)', () => {
  const s = stateSatuBatch()
  const r = handleAgentMessage(s, 'Jual 3 cup 10 ribu')
  assert.ok(r.pending && r.pending.length === 1)
  assert.ok(r.messages.join(' ').includes('Rp10.000'), `pratinjau harus Rp10.000: ${r.messages.join(' ')}`)
  const done = confirmPending(r.state, r.pending)
  const batch = done.state.batches[0]
  assert.equal(batch.sales[0].total, 10000)
  assert.equal(batch.sales[0].units, 3)
  assert.ok(done.messages.join(' ').includes('Rp10.000'))
  // realizedAvgPrice memakai total: 10.000 ÷ 3 ≈ 3.333,33.
  assert.equal(Math.round(realizedAvgPrice(batch)), 3333)
})

// ── S-K: usageOverride duplikat diagregasi sebelum cek stok ──────────
test('S-K: usageOverride duplikat (60+60, stok 100) DITOLAK; stok hanya berkurang sekali', () => {
  const s = defaultState()
  // Kedelai stok 1000 — pakai GDL: stok 40, resep 4 g. Duplikat 30+30=60 > 40.
  const dup = [
    { ingredientId: 'ing-gdl', qty: 30, mode: 'perBatch' },
    { ingredientId: 'ing-gdl', qty: 30, mode: 'perBatch' },
  ]
  const r = produceBatches(s, 'prod-kembang-tahu', 1, dup)
  assert.ok(r.error.length > 0, 'total 60 g > stok 40 g harus ditolak')
  assert.match(r.error, /GDL/)
  assert.equal(r.state.batches.length, 0)
  // Duplikat yang totalnya cukup tetap jalan SEKALI (agregasi, bukan dobel).
  const okDup = [
    { ingredientId: 'ing-gdl', qty: 2, mode: 'perBatch' },
    { ingredientId: 'ing-gdl', qty: 2, mode: 'perBatch' },
  ]
  // Lengkapi usage lain dari resep supaya produksi valid.
  const full = scaleRecipe(defaultState().products[0].recipe, 10, 10).usage
  const mixed = full.map((u) => (u.ingredientId === 'ing-gdl' ? { ...u, qty: 2 } : u))
  mixed.push({ ingredientId: 'ing-gdl', qty: 2, mode: 'perBatch' })
  const r2 = produceBatches(defaultState(), 'prod-kembang-tahu', 1, mixed)
  assert.equal(r2.error, '')
  assert.equal(r2.state.ingredients.find((i) => i.id === 'ing-gdl').stock, 36, 'GDL berkurang 4 (2+2), bukan 2')
})

test('S-K: usageOverride bahan tak dikenal DITOLAK', () => {
  const s = defaultState()
  const r = produceBatches(s, 'prod-kembang-tahu', 1, [
    { ingredientId: 'ing-hilang', qty: 5, mode: 'perBatch' },
  ])
  assert.ok(r.error.length > 0)
  assert.match(r.error, /tidak ditemukan/)
})

// ── S-M: produceBatches teruskan warnings ─────────────────────────────
test('S-M: produceBatches mengembalikan warnings skala (tidak dibuang)', () => {
  const s = defaultState()
  // Resep kustom: GDL 3 g (bukan kelipatan 4) → warning skala.
  const custom = saveProduct(s, {
    name: 'Kembang Tahu Uji', unit: 'cup', price: 5000, batchSize: 10,
    recipe: defaultState().products[0].recipe.map((r) =>
      r.ingredientId === 'ing-gdl' ? { ...r, qty: 3 } : r,
    ),
  })
  assert.equal(custom.error, '')
  const r = produceBatches(custom.state, custom.product.id, 1)
  assert.equal(r.error, '')
  assert.ok(Array.isArray(r.warnings))
  assert.ok(r.warnings.some((w) => /GDL/i.test(w)), `warnings harus sebut GDL: ${r.warnings}`)
})

// ── S-O: "ringkasan minggu lalu" → profit_last_week ───────────────────
test('S-O: "ringkasan minggu lalu" → profit_last_week, bukan summary_today', () => {
  const cat = buildCatalog(defaultState())
  const { entries } = parseMessage('ringkasan minggu lalu', cat)
  assert.equal(entries[0].kind, 'profit_last_week')
  assert.equal(parseMessage('rekap kemarin', cat).entries[0].kind, 'profit_yesterday')
  assert.equal(parseMessage('ringkasan hari ini', cat).entries[0].kind, 'summary_today')
})

// ── S-P: "Minggu lalu" menampilkan rentang tanggal ────────────────────
test('S-P: jawaban minggu lalu memuat rentang tanggal 7 hari', () => {
  const s = demoState()
  const r = handleAgentMessage(s, 'Laba minggu lalu berapa?')
  const msg = r.messages.join(' ')
  assert.match(msg, /Minggu lalu/)
  assert.ok(/\d{1,2} \w{3}–\d{1,2} \w{3}/.test(msg) || /\d{1,2}–\d{1,2}/.test(msg), `rentang tanggal harus tampil: ${msg}`)
  assert.ok(msg.includes('45.198'), `laba demo 2 hari = 45.198: ${msg}`)
})

// ── R-B: satuan netral 'unit' ─────────────────────────────────────────
test('R-B: saveIngredient/saveProduct tanpa satuan → "unit" (bukan gram/cup)', () => {
  const s = defaultState()
  const ing = saveIngredient(s, { name: 'Plastik', stock: 1, minStock: 0, buyPrice: 10 })
  assert.equal(ing.error, '')
  assert.equal(ing.ingredient.unit, 'unit')
  const prod = saveProduct(s, { name: 'Jus', price: 5000, batchSize: 5, recipe: [] })
  assert.equal(prod.error, '')
  assert.equal(prod.product.unit, 'unit')
})

// ── R-D: pembulatan rangeSummary == jumlah summaryByProduct ───────────
test('R-D: laba rangeSummary == jumlah laba per produk (tanpa selisih Rp1)', () => {
  const s = demoState()
  const r = rangeSummary(s, todayStr(-2), todayStr(-1))
  const byProduct = summaryByProduct(s, todayStr(-2), todayStr(-1))
  const sumProfit = Object.values(byProduct).reduce((a, x) => a + x.profit, 0)
  const sumCost = Object.values(byProduct).reduce((a, x) => a + x.cost, 0)
  assert.equal(r.profit, sumProfit)
  assert.equal(r.cost, sumCost)
  assert.equal(r.profit, 45198)
})

// ── M1: riwayat tutup hari ────────────────────────────────────────────
test('M1: closeDay menyimpan tutup hari + bisa dibandingkan kemarin vs hari ini', () => {
  let s = stateSatuBatch()
  s = recordSale(s, { batchId: s.batches[0].id, units: 4, price: 5000, date: todayStr() }).state
  const closed = closeDay(s, { cash: 20000 })
  assert.equal(closed.error, '')
  assert.equal(closed.close.date, todayStr())
  assert.equal(closed.close.cashCounted, 20000)
  assert.equal(closed.close.cashExpected, 20000)
  assert.equal(closed.close.diff, 0)
  assert.equal(closed.close.revenue, 20000)
  assert.equal(closed.close.profit, 11300)
  assert.equal(closed.state.dayCloses.length, 1)
  // Tutup hari diulang di tanggal sama → menimpa, bukan dobel.
  const again = closeDay(closed.state, { cash: 19000 })
  assert.equal(again.state.dayCloses.length, 1)
  assert.equal(again.close.diff, -1000)
  // Uang minus ditolak.
  assert.ok(closeDay(s, { cash: -100 }).error.length > 0)
})

// ── M2: impor JSON ────────────────────────────────────────────────────
test('M2: importJson menerima ekspor sendiri; menolak JSON rusak/bukan-JualanKu', () => {
  const s = demoState()
  const ok = importJson(exportJson(s))
  assert.equal(ok.error, '')
  assert.equal(ok.state.batches.length, 2)
  assert.equal(ok.state.products.length, 1)
  assert.ok(importJson('{bukan json').error.length > 0)
  assert.ok(importJson('{"foo": 1}').error.length > 0)
  assert.ok(importJson('{"products": [], "ingredients": []}').error.length > 0, 'tanpa batches ditolak')
})

// ── M4: produk jual-langsung (resale) ──────────────────────────────────
test('M4: produk tanpa resep bisa dibeli stoknya + dijual, laba = jual − beli', () => {
  let s = defaultState()
  const prod = saveProduct(s, { name: 'Kerupuk', unit: 'pcs', price: 2000, batchSize: 1, recipe: [], stock: 0, buyPrice: 0 })
  assert.equal(prod.error, '')
  const pid = prod.product.id
  s = prod.state
  const bought = buyProduct(s, pid, 10, 10000)
  assert.equal(bought.error, '')
  assert.equal(bought.newPrice, 1000)
  s = bought.state
  assert.equal(s.products.find((p) => p.id === pid).stock, 10)
  // Produksi produk resale DITOLAK.
  assert.ok(produceBatches(s, pid, 1).error.length > 0)
  // Jual 4 pcs → stok 6, laba hari ini 4×(2000−1000) = 4000.
  const sold = recordSale(s, { productId: pid, units: 4 })
  assert.equal(sold.error, '')
  assert.equal(sold.total, 8000)
  s = sold.state
  assert.equal(s.products.find((p) => p.id === pid).stock, 6)
  assert.equal(dailyRevenue(s, todayStr()), 8000)
  assert.equal(dailyProfit(s, todayStr()), 4000)
  // Jual melebihi stok ditolak.
  assert.ok(recordSale(s, { productId: pid, units: 7 }).error.length > 0)
  // Produk ber-resep TIDAK bisa dibeli lewat buyProduct.
  assert.ok(buyProduct(s, 'prod-kembang-tahu', 5).error.length > 0)
})

// ── FATAL-1 ronde 5 (29 Nov 2026): bonList() mengembalikan undefined
// bila ada SATU penjualan resale LUNAS — `if (!s.bon) return` di dalam
// for...of keluar dari SELURUH fungsi (mestinya `continue`), lalu
// Profit.jsx membaca bons.length → TypeError → layar putih total.
// Regresi: bonList HARUS selalu mengembalikan array.
test('FATAL-1 r5: bonList tetap array sesudah jual resale TUNAI (bukan undefined)', () => {
  let s = defaultState()
  const prod = saveProduct(s, { name: 'Kerupuk', unit: 'pcs', price: 2000, batchSize: 1, recipe: [], stock: 0, buyPrice: 0 })
  assert.equal(prod.error, '')
  const pid = prod.product.id
  s = buyProduct(prod.state, pid, 10, 10000).state
  // Jual 1 pcs TUNAI (bon: false) — pemicu persis crash ronde 5.
  const sold = recordSale(s, { productId: pid, units: 1 })
  assert.equal(sold.error, '')
  s = sold.state
  const bons = bonList(s)
  assert.ok(Array.isArray(bons), 'bonList harus array, bukan undefined')
  assert.equal(bons.length, 0, 'tidak ada bon — penjualan tunai bukan piutang')
  // Laba tetap benar: 1 pcs × (2000 − 1000) = Rp1.000.
  assert.equal(dailyProfit(s, todayStr()), 1000)
  assert.equal(dailyRevenue(s, todayStr()), 2000)
})

test('FATAL-1 r5: bonList campuran — bon resale TERCATAT, yang lunas dilewati', () => {
  let s = defaultState()
  const prod = saveProduct(s, { name: 'Kerupuk', unit: 'pcs', price: 2000, batchSize: 1, recipe: [], stock: 0, buyPrice: 0 })
  const pid = prod.product.id
  s = buyProduct(prod.state, pid, 10, 10000).state
  // 1 bon dulu, lalu 1 tunai — urutan apa pun tidak boleh merusak daftar.
  s = recordSale(s, { productId: pid, units: 1, bon: true }).state
  s = recordSale(s, { productId: pid, units: 1 }).state
  const bons = bonList(s)
  assert.ok(Array.isArray(bons))
  assert.equal(bons.length, 1, 'hanya bon yang belum dibayar')
  assert.equal(bons[0].direct, true)
  assert.equal(bons[0].total, 2000)
  assert.equal(bons[0].dueDate, addDaysStr(todayStr(), 7))
  // Bon TIDAK masuk laba/omzet hari ini (hanya yang tunai Rp2.000).
  assert.equal(dailyRevenue(s, todayStr()), 2000)
  assert.equal(dailyProfit(s, todayStr()), 1000)
})

test('FATAL-1 r5: bonList state kosong + hanya bon batch tetap array', () => {
  assert.deepEqual(bonList(defaultState()), [])
  assert.deepEqual(bonList({ batches: [], directSales: [] }), [])
  // Hanya bon batch (tanpa directSale sama sekali).
  let s = stateSatuBatch()
  s = recordSale(s, { batchId: s.batches[0].id, units: 2, price: 5000, bon: true }).state
  const bons = bonList(s)
  assert.ok(Array.isArray(bons))
  assert.equal(bons.length, 1)
  assert.equal(bons[0].direct, false)
  assert.equal(bons[0].total, 10000)
})

// ── R-H: jawaban LLM divalidasi angkanya ─────────────────────────────
test('R-H: verifyLlmAnswer membuang kalimat dengan angka karangan + label', () => {
  const ctx = 'Omzet hari ini Rp20.000. Laba Rp11.300.'
  const clean = verifyLlmAnswer('Omzet hari ini Rp20.000. Besok omzet Rp99.999.', ctx)
  assert.ok(clean.includes('Rp20.000'))
  assert.ok(!clean.includes('99.999'))
  assert.ok(clean.includes('jawaban AI — cek angka'))
  // Tanpa angka karangan → teks utuh, tanpa label.
  assert.equal(verifyLlmAnswer('Omzet hari ini Rp20.000.', ctx), 'Omzet hari ini Rp20.000.')
  // Semua kalimat karangan → ringkasan parser + label.
  const allBad = verifyLlmAnswer('Omzet Rp1.000.000.', ctx)
  assert.ok(allBad.includes('jawaban AI — cek angka'))
  assert.ok(allBad.includes('Rp20.000'))
})

// ── W3: potong stok bahan saat jualan (toggle per produk) ─────────────
function stateW3(on = true) {
  const s = defaultState()
  const p = s.products[0]
  const res = saveProduct(s, { ...p, potongStokSaatJualan: on })
  assert.equal(res.error, '')
  return res.state
}

test('W3: toggle MATI (default) = perilaku lama — produksi memotong stok', () => {
  const s = stateW3(false)
  assert.equal(s.products[0].potongStokSaatJualan, false)
  const r = produceBatches(s, 'prod-kembang-tahu', 1)
  assert.equal(r.error, '')
  assert.equal(r.state.ingredients.find((i) => i.id === 'ing-kedelai').stock, 750)
})

test('W3: toggle NYALA — produksi TIDAK sentuh stok; penjualan potong per unit; modal/laba tetap', () => {
  let s = stateW3(true)
  const r = produceBatches(s, 'prod-kembang-tahu', 1)
  assert.equal(r.error, '')
  assert.equal(r.modal, 19751, 'modal batch tetap Rp19.751')
  assert.equal(r.state.ingredients.find((i) => i.id === 'ing-kedelai').stock, 1000, 'kedelai utuh setelah produksi')
  s = r.state
  const sold = recordSaleFifo(s, { productId: 'prod-kembang-tahu', units: 4 })
  assert.equal(sold.error, '')
  assert.equal(sold.state.ingredients.find((i) => i.id === 'ing-kedelai').stock, 900, '4 cup × 25 g = 100 g')
  assert.equal(sold.state.ingredients.find((i) => i.id === 'ing-gdl').stock, 38.4, '4 cup × 0,4 g = 1,6 g')
  assert.equal(dailyProfit(sold.state, todayStr()), 11300, 'laba 4 cup tetap Rp11.300')
})

test('W3: penjualan DITOLAK bila bahan tidak cukup; tidak ada yang tercatat', () => {
  let s = stateW3(true)
  s = produceBatches(s, 'prod-kembang-tahu', 1).state
  s = setIngredientStock(s, 'ing-kedelai', 50).state // cuma 50 g
  const rejected = recordSaleFifo(s, { productId: 'prod-kembang-tahu', units: 4 }) // butuh 100 g
  assert.ok(rejected.error.length > 0)
  assert.match(rejected.error, /Stok Kedelai tidak cukup/)
  assert.equal(rejected.state.batches[0].unitsSold, 0, 'tidak ada yang tercatat')
  assert.equal(rejected.state.ingredients.find((i) => i.id === 'ing-kedelai').stock, 50)
  // Batas pas: jual 2 cup butuh tepat 50 g → lolos.
  const ok = recordSaleFifo(s, { productId: 'prod-kembang-tahu', units: 2 })
  assert.equal(ok.error, '')
  assert.equal(ok.state.ingredients.find((i) => i.id === 'ing-kedelai').stock, 0)
})

test('W3: hapus batch TIDAK mengembalikan stok; hapus penjualan MENGEMBALIKAN stok bahan', () => {
  let s = stateW3(true)
  s = produceBatches(s, 'prod-kembang-tahu', 1).state
  const deleted = deleteBatch(s, s.batches[0].id)
  assert.equal(deleted.error, '')
  assert.equal(deleted.state.ingredients.find((i) => i.id === 'ing-kedelai').stock, 1000, 'tidak ada yang dikembalikan (tidak pernah dipotong)')
  // Jual lalu hapus penjualan → stok kembali.
  s = produceBatches(stateW3(true), 'prod-kembang-tahu', 1).state
  s = recordSaleFifo(s, { productId: 'prod-kembang-tahu', units: 4 }).state
  assert.equal(s.ingredients.find((i) => i.id === 'ing-kedelai').stock, 900)
  s = deleteSale(s, s.batches[0].id, 0).state
  assert.equal(s.ingredients.find((i) => i.id === 'ing-kedelai').stock, 1000)
  // Edit penjualan 4 → 6 cup: potong tambahan 50 g.
  s = recordSaleFifo(s, { productId: 'prod-kembang-tahu', units: 4 }).state
  const edited = editSale(s, s.batches[0].id, 0, { units: 6, price: 5000 })
  assert.equal(edited.error, '')
  assert.equal(edited.state.ingredients.find((i) => i.id === 'ing-kedelai').stock, 850)
})

test('W3: usagePerUnit preset — kedelai 25 g, GDL 0,4 g, kemasan bukan resep', () => {
  const perUnit = usagePerUnit(defaultState().products[0])
  const byId = Object.fromEntries(perUnit.map((u) => [u.ingredientId, u.qty]))
  assert.equal(byId['ing-kedelai'], 25)
  assert.equal(byId['ing-gdl'], 0.4)
  assert.equal(byId['ing-cup'], undefined, 'kemasan dipotong saat jualan, bukan resep')
  assert.equal(byId['ing-gas'], 0.1, 'gas 1 batch ÷ 10 cup = 0,1 batch/cup')
})

// ── B3: template struk bisa diedit ─────────────────────────────────────
test('B3: formatReceiptText — template bawaan + kustom + placeholder tak dikenal dibiarkan', () => {
  const base = { nama: 'Kembang Tahu Linlin', tagline: 'Manis', tanggal: '28 Nov 2026', item: '4 cup x Rp5.000 = Rp20.000', total: 'Rp20.000', bon: '', wa: '0882 0038 8730' }
  const def = formatReceiptText('', base)
  assert.ok(def.includes('Kembang Tahu Linlin'))
  assert.ok(def.includes('4 cup x Rp5.000 = Rp20.000'))
  assert.ok(def.includes('Total: Rp20.000'))
  assert.ok(def.includes('WA: 0882 0038 8730'))
  assert.ok(!def.includes('JualanKu'), 'struk tanpa watermark aplikasi')
  // Template kustom + bon.
  const custom = formatReceiptText('*{nama}*\n{item}\nTOTAL {total}\n{bon}Makasih!', { ...base, bon: 'x' })
  assert.ok(custom.startsWith('*Kembang Tahu Linlin*'))
  assert.ok(custom.includes('TOTAL Rp20.000'))
  assert.ok(custom.includes('Status: BON (belum dibayar)'))
  // Placeholder tak dikenal dibiarkan (pengguna sadar ada salah ketik).
  assert.ok(formatReceiptText('Halo {namaku}', base).includes('{namaku}'))
  assert.ok(RECEIPT_TEMPLATE_DEFAULT.includes('{nama}'))
  assert.ok(RECEIPT_TEMPLATE_DEFAULT.includes('{total}'))
})

// ── B4: ambang margin per produk ───────────────────────────────────────
test('B4: hppWarning ambang per produk — 60% waspada bila ambang 50%, aman bila default 70%', () => {
  assert.equal(hppWarning(3000, 5000), '', '60% < 70% default → aman')
  assert.ok(hppWarning(3000, 5000, 50, 80).length > 0, '60% ≥ 50% kustom → waspada')
  assert.ok(hppWarning(4200, 5000, 50, 80).length > 0, '84% ≥ 80% kustom → kritis')
  assert.equal(hppWarning(3000, 5000, 0, 0), '', 'ambang tak valid → kembali ke default')
})

test('B4: saveProduct menyimpan warnHppPct/critHppPct; menolak di luar 1–100', () => {
  const s = defaultState()
  const ok = saveProduct(s, { ...s.products[0], warnHppPct: 60, critHppPct: 75 })
  assert.equal(ok.error, '')
  assert.equal(ok.product.warnHppPct, 60)
  assert.equal(ok.product.critHppPct, 75)
  assert.ok(saveProduct(s, { ...s.products[0], warnHppPct: 120 }).error.length > 0)
  assert.ok(saveProduct(s, { ...s.products[0], critHppPct: 0 }).error.length > 0)
})

// ── W7: pengaturan buka WA otomatis (default NYALA) ────────────────────
test('W7: saveBusiness — autoWaAfterSale default true, false tersimpan', () => {
  const s = defaultState()
  const def = saveBusiness(s, { name: 'Kembang Tahu Linlin' })
  assert.equal(def.error, '')
  assert.equal(def.business.autoWaAfterSale, true)
  const off = saveBusiness(s, { name: 'Kembang Tahu Linlin', autoWaAfterSale: false })
  assert.equal(off.business.autoWaAfterSale, false)
  // Template struk tersimpan lewat profil.
  const tpl = saveBusiness(s, { name: 'Kembang Tahu Linlin', receiptTemplate: '*{nama}*\nTotal {total}' })
  assert.equal(tpl.business.receiptTemplate, '*{nama}*\nTotal {total}')
})

// ── B1: ringkasan laba berbahasa awam (Agen) ───────────────────────────
test('B1: dailySummary — "Hari ini untung Rp11.300 dari 4 cup"', () => {
  let s = stateSatuBatch()
  s = recordSale(s, { batchId: s.batches[0].id, units: 4, price: 5000 }).state
  assert.equal(dailySummary(s), 'Hari ini untung Rp11.300 dari 4 cup (omzet Rp20.000).')
  assert.equal(dailySummary(defaultState()), 'Hari ini belum ada penjualan.')
})
test('M5: needsOnboarding true saat toko baru, false bila sudah ada batch', () => {
  assert.equal(needsOnboarding(defaultState()), true)
  assert.equal(needsOnboarding(demoState()), false)
  assert.equal(needsOnboarding(stateSatuBatch()), false)
})

// ── MINOR-1 r6 (29 Nov 2026): agregat lintas satuan dilabel satu satuan ─
// Beranda "Siap jual 19 cup" padahal 11 cup + 8 pcs; "Terjual 5 cup"
// padahal 3 cup + 2 pcs; sapaan Agen "dari 5 cup". Rupiah semua benar,
// label satuannya yang salah. Perbaikan: tampilkan PER SATUAN bila
// tercampur ("11 cup + 8 pcs"), satu satuan bila seragam ("11 cup").
// Helper pembangun state campuran: 1 batch 10 cup (terjual 3 hari ini)
// + Kerupuk pcs (stok awal 10, terjual 2 hari ini) → siap 7 cup + 8 pcs.
function stateCampuran() {
  let s = stateSatuBatch()
  s = recordSale(s, { batchId: s.batches[0].id, units: 3, price: 5000 }).state
  const prod = saveProduct(s, { name: 'Kerupuk', unit: 'pcs', price: 2000, batchSize: 1, recipe: [], stock: 0, buyPrice: 0 })
  assert.equal(prod.error, '')
  const pid = prod.product.id
  s = buyProduct(prod.state, pid, 10, 10000).state
  s = recordSale(s, { productId: pid, units: 2 }).state
  return s
}

test('MINOR-1 r6: formatUnitCounts — satu satuan, tercampur, kosong', () => {
  assert.equal(formatUnitCounts([{ unit: 'cup', count: 11 }]), '11 cup')
  assert.equal(formatUnitCounts([{ unit: 'cup', count: 11 }, { unit: 'pcs', count: 8 }]), '11 cup + 8 pcs')
  assert.equal(formatUnitCounts([]), '0 unit')
  assert.equal(formatUnitCounts([{ unit: 'cup', count: 0 }, { unit: 'pcs', count: 2 }]), '2 pcs')
})

test('MINOR-1 r6: readyUnitsByUnit campuran — 7 cup + 8 pcs, bukan "15 cup"', () => {
  const s = stateCampuran()
  assert.deepEqual(readyUnitsByUnit(s), [{ unit: 'cup', count: 7 }, { unit: 'pcs', count: 8 }])
  assert.equal(formatUnitCounts(readyUnitsByUnit(s)), '7 cup + 8 pcs')
  // Seragam (hanya cup) tetap satu satuan.
  assert.equal(formatUnitCounts(readyUnitsByUnit(stateSatuBatch())), '10 cup')
})

test('MINOR-1 r6: unitsSoldByUnit campuran — 3 cup + 2 pcs, bukan "5 cup"', () => {
  const s = stateCampuran()
  assert.deepEqual(unitsSoldByUnit(s, todayStr()), [{ unit: 'cup', count: 3 }, { unit: 'pcs', count: 2 }])
  assert.equal(formatUnitCounts(unitsSoldByUnit(s, todayStr())), '3 cup + 2 pcs')
  assert.deepEqual(
    unitsSoldByUnitInRange(s, todayStr(), todayStr()),
    [{ unit: 'cup', count: 3 }, { unit: 'pcs', count: 2 }],
  )
  // Seragam (hanya cup) tetap satu satuan.
  let u = stateSatuBatch()
  u = recordSale(u, { batchId: u.batches[0].id, units: 3, price: 5000 }).state
  assert.equal(formatUnitCounts(unitsSoldByUnit(u, todayStr())), '3 cup')
})

test('MINOR-1 r6: dailySummary campuran — "dari 3 cup + 2 pcs", rupiah tetap benar', () => {
  const s = stateCampuran()
  // 3 cup: omzet 15.000, laba 7.575; 2 pcs: omzet 4.000, laba 2.000.
  assert.equal(dailySummary(s), 'Hari ini untung Rp10.475 dari 3 cup + 2 pcs (omzet Rp19.000).')
  assert.ok(!dailySummary(s).includes('5 cup'), 'jangan pernah menulis "5 cup" untuk campuran')
  // Seragam tetap "dari 3 cup".
  let u = stateSatuBatch()
  u = recordSale(u, { batchId: u.batches[0].id, units: 3, price: 5000 }).state
  assert.equal(dailySummary(u), 'Hari ini untung Rp8.475 dari 3 cup (omzet Rp15.000).')
})

test('MINOR-1 r6: jawaban Agen "Laba hari ini" + ringkasan konteks campuran', () => {
  const s = stateCampuran()
  const r = handleAgentMessage(s, 'Laba hari ini berapa?')
  const msg = r.messages.join(' ')
  assert.ok(msg.includes('3 cup + 2 pcs'), `jawaban harus "3 cup + 2 pcs", dapat: ${msg}`)
  assert.ok(!msg.includes('5 cup'), 'jawaban jangan menulis "5 cup"')
  assert.ok(msg.includes('Rp19.000') && msg.includes('Rp10.475'), 'omzet/laba tetap benar')
  // Konteks LLM + ringkasan harian ikut per satuan.
  const ctx = buildContextSummary(s)
  assert.ok(ctx.includes('Siap jual: 7 cup + 8 pcs.'), `konteks Siap jual per satuan, dapat: ${ctx}`)
  assert.ok(ctx.includes('jual 3 cup + 2 pcs,'), `konteks 7 hari per satuan, dapat: ${ctx}`)
  const full = fullDailySummary(s)
  assert.ok(full.includes('Produksi hari ini: 10 cup (1 batch).'), `produksi hari ini, dapat: ${full}`)
  // MINOR-1 r7 (QC ronde 7): baris ini dulu mengunci "Siap jual: 7 cup."
  // (hanya produk utama) — itu perilaku yang SALAH: total siap jual toko
  // adalah 7 cup + 8 pcs, sama seperti Beranda dan buildContextSummary.
  // Diubah ke per satuan, 29 Nov 2026.
  assert.ok(full.includes('Siap jual: 7 cup + 8 pcs.'), `Siap jual per satuan, dapat: ${full}`)
  // Seragam (hanya cup) tetap satu satuan.
  assert.ok(fullDailySummary(stateSatuBatch()).includes('Siap jual: 10 cup.'), `Siap jual seragam, dapat: ${fullDailySummary(stateSatuBatch())}`)
})

test('MINOR-1 r6: jawaban Agen "Laba kemarin" campuran — 2 cup + 1 pcs', () => {
  let s = stateSatuBatch()
  s = recordSale(s, { batchId: s.batches[0].id, units: 2, price: 5000, date: todayStr(-1) }).state
  const prod = saveProduct(s, { name: 'Kerupuk', unit: 'pcs', price: 2000, batchSize: 1, recipe: [], stock: 0, buyPrice: 0 })
  const pid = prod.product.id
  s = buyProduct(prod.state, pid, 10, 10000).state
  s = recordSale(s, { productId: pid, units: 1, date: todayStr(-1) }).state
  const r = handleAgentMessage(s, 'Laba kemarin berapa?')
  const msg = r.messages.join(' ')
  // Kemarin: omzet 10.000 + 2.000 = 12.000; laba 5.050 + 1.000 = 6.050.
  assert.ok(msg.includes('Kemarin: jual 2 cup + 1 pcs, omzet Rp12.000, laba Rp6.650.'), `dapat: ${msg}`)
  assert.ok(!msg.includes('3 cup'), 'jangan menulis "3 cup" untuk campuran kemarin')
})
