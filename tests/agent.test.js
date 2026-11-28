// JualanKu v2 — unit test agen chat (parser deterministik) + perbaikan backlog.
// Parser: intent enum tertutup + confidence; <0,7 → klarifikasi sekali,
// sesudah itu fallback unknown; tidak pernah menebak nama barang.
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  EXAMPLE_PROMPTS, HELP_TEXT, applyAgentIntent, buildContextSummary,
  fmtStock, parseAgentMessage,
} from '../src/lib/agent.js'
import { nonNeg, scaleRecipe, validateUsage, dailyProfit, dailyRevenue, todayStr } from '../src/lib/calc.js'
import { defaultState, demoState, emptyState } from '../src/lib/demo.js'

// ── Parser: perintah yang dipahami ──

test('parser: "Jual 4 cup" → sell, confidence 1', () => {
  const s = demoState()
  const p = parseAgentMessage('Jual 4 cup', s)
  assert.equal(p.kind, 'sell')
  assert.equal(p.units, 4)
  assert.equal(p.confidence, 1)
})

test('parser: "Beli kedelai 1 kg 25 ribu" → buy 1 kg, uang 25000', () => {
  const s = demoState()
  const p = parseAgentMessage('Beli kedelai 1 kg 25 ribu', s)
  assert.equal(p.kind, 'buy')
  assert.equal(p.ingredientId, 'ing-kedelai')
  assert.equal(p.qty, 1)
  assert.equal(p.unitKey, 'kg')
  assert.equal(p.money, 25000)
  assert.equal(p.confidence, 1)
})

test('parser: angka desimal koma "1,5 kg" + "25rb"', () => {
  const s = demoState()
  const p = parseAgentMessage('Beli kedelai 1,5 kg 25rb', s)
  assert.equal(p.kind, 'buy')
  assert.equal(p.qty, 1.5)
  assert.equal(p.money, 25000)
})

test('parser: angka terbilang untuk uang "empat puluh dua ribu" = 42000', () => {
  const s = demoState()
  const p = parseAgentMessage('Beli kedelai 1 kg empat puluh dua ribu', s)
  assert.equal(p.kind, 'buy')
  assert.equal(p.money, 42000)
  // Jumlah terbilang juga dikenal.
  const p2 = parseAgentMessage('Jual empat cup', s)
  assert.equal(p2.kind, 'sell')
  assert.equal(p2.units, 4)
})

test('parser: "Produksi 1 batch" → produce 1 batch; "Produksi 10 cup" → 10 cup', () => {
  const s = demoState()
  assert.deepEqual(
    (({ kind, batches, confidence }) => ({ kind, batches, confidence }))(parseAgentMessage('Produksi 1 batch', s)),
    { kind: 'produce', batches: 1, confidence: 1 },
  )
  const p2 = parseAgentMessage('Produksi 10 cup', s)
  assert.equal(p2.kind, 'produce-cups')
  assert.equal(p2.cups, 10)
})

test('parser: pertanyaan laba / stok / cup', () => {
  const s = demoState()
  assert.equal(parseAgentMessage('Laba hari ini berapa?', s).kind, 'ask-profit')
  assert.equal(parseAgentMessage('Laba hari ini berapa?', s).when, 'today')
  assert.equal(parseAgentMessage('Laba kemarin berapa?', s).when, 'yesterday')
  assert.equal(parseAgentMessage('Laba 7 hari berapa?', s).when, 'week')
  const stok = parseAgentMessage('Kedelai sisa berapa?', s)
  assert.equal(stok.kind, 'ask-stock')
  assert.equal(stok.ingredientId, 'ing-kedelai')
  assert.equal(parseAgentMessage('Cup siap jual berapa?', s).kind, 'ask-cups')
  assert.equal(parseAgentMessage('Apa yang menipis?', s).kind, 'ask-lowstock')
  assert.equal(parseAgentMessage('Hasil hari ini berapa?', s).kind, 'ask-revenue')
})

test('parser: "gula" saja → klarifikasi (jangan menebak gula merah/pasir)', () => {
  const s = demoState()
  const p = parseAgentMessage('Beli gula 1 kg', s)
  assert.equal(p.kind, 'clarify')
  assert.ok(p.confidence < 0.7)
  assert.match(p.question, /gula merah atau gula pasir/)
  // Sesudah klarifikasi masih ambigu → fallback unknown, bukan tebakan.
  const p2 = parseAgentMessage('Beli gula 1 kg', s, true)
  assert.equal(p2.kind, 'unknown')
})

test('parser: "Jual" tanpa jumlah → klarifikasi, bukan catat 0', () => {
  const s = demoState()
  const p = parseAgentMessage('Jual', s)
  assert.equal(p.kind, 'clarify')
  assert.match(p.question, /Berapa cup/)
})

test('parser: kalimat tidak dikenal → unknown + needsLlm di apply', () => {
  const s = demoState()
  const p = parseAgentMessage('Cuaca hari ini gimana', s)
  assert.equal(p.kind, 'unknown')
  assert.equal(p.confidence, 0)
  const r = applyAgentIntent(s, p)
  assert.equal(r.state, s) // state tidak berubah
  assert.equal(r.needsLlm, true)
  assert.match(r.reply, /belum paham/)
})

test('parser: "4 cup" tanpa kata kerja → jual (confidence 0.85)', () => {
  const s = demoState()
  const p = parseAgentMessage('4 cup', s)
  assert.equal(p.kind, 'sell')
  assert.equal(p.units, 4)
  assert.equal(p.confidence, 0.85)
})

test('parser: sapaan → help', () => {
  const s = demoState()
  assert.equal(parseAgentMessage('Halo', s).kind, 'help')
  assert.ok(HELP_TEXT.includes('Jual 4 cup'))
  assert.ok(EXAMPLE_PROMPTS.includes('Jual 4 cup'))
})

// ── Apply: jual (FIFO, dari data nyata) ──

test('apply jual: demo punya sisa 4 cup (batch-2) → jual 4 tercatat, laba hari ini Rp10.100', () => {
  const s = demoState()
  const intent = parseAgentMessage('Jual 4 cup', s)
  const { state: n, reply } = applyAgentIntent(s, intent)
  const b2 = n.batches.find((b) => b.id === 'batch-demo-2')
  assert.equal(b2.unitsSold, 10)
  assert.equal(b2.sales.length, 2)
  assert.equal(dailyRevenue(n, todayStr()), 20000)
  // Laba hari ini = 20000 − 4×2475,1 = 10099,6 → 10100.
  assert.equal(dailyProfit(n, todayStr()), 10100)
  assert.match(reply, /Tercatat: jual 4 cup/)
  assert.match(reply, /Rp20\.000/)
  // State lama tidak berubah (pure).
  assert.equal(s.batches.find((b) => b.id === 'batch-demo-2').unitsSold, 6)
})

test('apply jual: jual lebih dari sisa → TIDAK tercatat + pesan jujur', () => {
  const s = demoState()
  const { state: n, reply } = applyAgentIntent(s, parseAgentMessage('Jual 5 cup', s))
  assert.equal(n.batches.find((b) => b.id === 'batch-demo-2').unitsSold, 6)
  assert.match(reply, /cuma 4 cup/)
})

test('apply jual: belum ada batch → tidak tercatat, disuruh produksi dulu', () => {
  const s = emptyState()
  const { state: n, reply } = applyAgentIntent(s, parseAgentMessage('Jual 4 cup', s))
  assert.equal(n.batches.length, 0)
  assert.match(reply, /Produksi 1 batch/)
})

// ── Apply: beli bahan (uang → harga beli per satuan) ──

test('apply beli: kedelai 1 kg 25 ribu → stok +1000 g, harga beli jadi Rp25/g', () => {
  const s = demoState()
  const { state: n, reply } = applyAgentIntent(s, parseAgentMessage('Beli kedelai 1 kg 25 ribu', s))
  const ing = n.ingredients.find((i) => i.id === 'ing-kedelai')
  assert.equal(ing.stock, 1500)
  assert.equal(ing.buyPrice, 25)
  assert.match(reply, /Tercatat: beli Kedelai 1 kg/)
  assert.match(reply, /Sekarang stok Kedelai 1,5 kg/)
  assert.match(reply, /Rp25\.000/)
})

test('apply beli: tanpa uang → stok naik, harga beli tetap', () => {
  const s = demoState()
  const { state: n } = applyAgentIntent(s, parseAgentMessage('Beli gas 1 batch', s))
  const ing = n.ingredients.find((i) => i.id === 'ing-gas')
  assert.equal(ing.stock, 7)
  assert.equal(ing.buyPrice, 2000)
})

test('apply beli: satuan salah (kedelai per sdm) → klarifikasi, tidak tercatat', () => {
  const s = demoState()
  const { state: n, reply } = applyAgentIntent(s, parseAgentMessage('Beli kedelai 5 sdm', s))
  assert.equal(n.ingredients.find((i) => i.id === 'ing-kedelai').stock, 500)
  assert.match(reply, /per gram/)
})

// ── Apply: produksi batch utuh ──

test('apply produksi 1 batch (state kosong): batch 10 cup, modal Rp24.751, kedelai 750 g', () => {
  const s = emptyState()
  const { state: n, reply } = applyAgentIntent(s, parseAgentMessage('Produksi 1 batch', s))
  assert.equal(n.batches.length, 1)
  assert.equal(n.batches[0].unitsMade, 10)
  assert.equal(n.ingredients.find((i) => i.id === 'ing-kedelai').stock, 750)
  assert.equal(n.ingredients.find((i) => i.id === 'ing-gas').stock, 7) // gas 1 per batch
  assert.equal(n.ingredients.find((i) => i.id === 'ing-gdl').stock, 36) // GDL 4 g
  assert.match(reply, /Modal batch ini: Rp24\.751/)
  assert.match(reply, /Rp50\.000/)
  assert.match(reply, /Rp25\.249/)
})

test('apply produksi 5 cup → ditolak polos (bukan kelipatan batch), tidak tercatat', () => {
  const s = emptyState()
  const { state: n, reply } = applyAgentIntent(s, parseAgentMessage('Produksi 5 cup', s))
  assert.equal(n.batches.length, 0)
  assert.match(reply, /per 10 cup/)
  assert.match(reply, /Produksi 1 batch/)
})

test('apply produksi: stok tidak cukup → daftar kekurangan, tidak tercatat', () => {
  const s = emptyState()
  s.ingredients.find((i) => i.id === 'ing-kedelai').stock = 100
  const { state: n, reply } = applyAgentIntent(s, parseAgentMessage('Produksi 1 batch', s))
  assert.equal(n.batches.length, 0)
  assert.match(reply, /Stok tidak cukup/)
  assert.match(reply, /Kedelai/)
})

// ── Apply: tanya (dari data nyata) ──

test('apply tanya: laba hari ini demo = Rp0 (belum ada penjualan hari ini)', () => {
  const s = demoState()
  const { reply } = applyAgentIntent(s, parseAgentMessage('Laba hari ini berapa?', s))
  assert.match(reply, /Belum ada penjualan hari ini/)
})

test('apply tanya: kedelai sisa 500 gram; cup siap jual 4 cup (demo)', () => {
  const s = demoState()
  assert.match(applyAgentIntent(s, parseAgentMessage('Kedelai sisa berapa?', s)).reply, /500 gram/)
  assert.match(applyAgentIntent(s, parseAgentMessage('Cup siap jual berapa?', s)).reply, /4 cup/)
  assert.match(applyAgentIntent(s, parseAgentMessage('Apa yang menipis?', s)).reply, /masih aman/)
})

test('apply tanya: stok menipis disebut saat ada yang di bawah batas', () => {
  const s = emptyState()
  s.ingredients.find((i) => i.id === 'ing-gdl').stock = 2
  assert.match(applyAgentIntent(s, parseAgentMessage('Apa yang menipis?', s)).reply, /GDL/)
})

// ── Apply: catat stok ──

test('apply "Stok kedelai 500 gram" → stok diatur 500', () => {
  const s = emptyState()
  const { state: n, reply } = applyAgentIntent(s, parseAgentMessage('Stok kedelai 500 gram', s))
  assert.equal(n.ingredients.find((i) => i.id === 'ing-kedelai').stock, 500)
  assert.match(reply, /500 gram/)
})

// ── fmtStock ──

test('fmtStock: 1500 gram → "1,5 kg"; 500 gram tetap gram', () => {
  assert.equal(fmtStock(1500, 'gram'), '1,5 kg')
  assert.equal(fmtStock(500, 'gram'), '500 gram')
  assert.equal(fmtStock(3, 'sdm'), '3 sdm')
})

// ── Backlog (a): skala resep batch utuh ──

test('scaleRecipe: 10 cup = 1 batch penuh (gas 1, GDL 4); 5 cup = error kelipatan', () => {
  const s = emptyState()
  const recipe = s.products[0].recipe
  const ok = scaleRecipe(recipe, 10, 10)
  assert.equal(ok.batches, 1)
  assert.equal(ok.error, '')
  assert.equal(ok.usage.find((u) => u.ingredientId === 'ing-gas').qty, 1)
  assert.equal(ok.usage.find((u) => u.ingredientId === 'ing-gdl').qty, 4)
  const bad = scaleRecipe(recipe, 5, 10)
  assert.ok(bad.error.includes('kelipatan'))
  assert.equal(bad.unitsMade, 10) // saran pembulatan ke 1 batch
  const two = scaleRecipe(recipe, 20, 10)
  assert.equal(two.batches, 2)
  assert.equal(two.usage.find((u) => u.ingredientId === 'ing-gas').qty, 2)
  assert.equal(two.usage.find((u) => u.ingredientId === 'ing-kedelai').qty, 500)
})

test('validateUsage: GDL 0,4 g ditolak; gas 0,5 ditolak; negatif ditolak', () => {
  const s = emptyState()
  assert.match(validateUsage([{ ingredientId: 'ing-gdl', qty: 0.4 }], s), /1 gram/)
  assert.match(validateUsage([{ ingredientId: 'ing-gas', qty: 0.5 }], s), /batch penuh/)
  assert.match(validateUsage([{ ingredientId: 'ing-kedelai', qty: -5 }], s), /minus/)
  assert.equal(validateUsage([{ ingredientId: 'ing-gdl', qty: 4 }], s), '')
})

// ── Backlog (b): nonNeg ──

test('nonNeg: -5 → 0, bukan -5; bukan-angka → 0', () => {
  assert.equal(nonNeg(-5), 0)
  assert.equal(nonNeg(0), 0)
  assert.equal(nonNeg(3), 3)
  assert.equal(nonNeg('rusak'), 0)
  assert.equal(nonNeg(null), 0)
})

// ── Ringkasan LLM hanya angka nyata ──

test('buildContextSummary memuat angka nyata, bukan karangan', () => {
  const s = demoState()
  const sum = buildContextSummary(s)
  assert.match(sum, /Rp5\.000/)
  assert.match(sum, /4 cup/)
  assert.match(sum, /500 gram/)
})
