// tests/agent.test.js — JualanKu v2: INTEGRASI Agen (parser → engine → store).
// KEPUTUSAN (koordinator, 28 Nov 22:11 WIB): tes unit parser hidup di
// src/agent/parser.test.js (49/49, milik Builder 2) — JANGAN diduplikasi.
// File ini menguji INTEGRASI lewat engine (src/agent/engine.js):
//   handleAgentMessage(state, text) → { state, messages, pending }
//   confirmPending(state, pending) → { state, messages }
// Aturan alur (keputusan Builder 2):
//   - Perintah tulis (jual/beli/produksi/hapus) TIDAK langsung tercatat —
//     handleAgentMessage hanya membuat PRATINJAU + pending; eksekusi
//     terjadi di confirmPending ("Ya, simpan"). Tanpa konfirmasi = batal.
//   - recordSale store MENOLAK bila jumlah melebihi sisa SATU batch;
//     engine memecah penjualan besar ke beberapa batch (FIFO per produk).
//   - Parser TIDAK menebak: "Beli gula pasir 1 kg" = tidak paham (kg vs
//     stok sdm tidak dikonversi — 80 sdm/kg adalah tebakan); "Beli gula
//     1 kg" = klarifikasi (gula merah vs gula pasir).
// Tiga tes CELAH di bawah (laba kemarin / cup siap jual / apa menipis)
// SENGAJA menegaskan perilaku yang benar — saat ini GAGAL karena parser
// menjawab dengan data yang salah/tidak paham. Itu temuan untuk Builder 2,
// bukan test yang salah (lihat laporan Programer 2).
import test from 'node:test'
import assert from 'node:assert/strict'
import { parseMessage, buildCatalog } from '../src/agent/parser.js'
import { handleAgentMessage, confirmPending } from '../src/agent/engine.js'
import { defaultState, demoState } from '../src/lib/data.js'
import { produceBatches, recordSale } from '../src/lib/ops.js'
import { todayStr } from '../src/lib/calc.js'

function stateDuaBatch() {
  let s = defaultState()
  s = produceBatches(s, 'prod-kembang-tahu', 1).state
  s = produceBatches(s, 'prod-kembang-tahu', 1).state
  return s
}

// ── Alur konfirmasi: perintah → pratinjau → Ya → tercatat ─────────────
test('alur konfirmasi: "Jual 4 cup" → pratinjau dulu, BELUM tercatat', () => {
  const s = stateDuaBatch()
  const r = handleAgentMessage(s, 'Jual 4 cup')
  assert.ok(r.pending && r.pending.length === 1, 'harus ada 1 pending')
  assert.equal(r.pending[0].kind, 'sale')
  assert.equal(r.pending[0].units, 4)
  assert.ok(r.messages.join(' ').includes('4 cup'), 'pratinjau menyebut 4 cup')
  assert.ok(r.messages.join(' ').includes('Rp28.000'), 'pratinjau menyebut total Rp28.000 (4 cup x Rp7.000)')
  // State BELUM berubah sebelum konfirmasi.
  assert.equal(r.state.batches[0].unitsSold, 0)
  assert.equal(r.state.batches[1].unitsSold, 0)
})

test('alur konfirmasi: "Ya, simpan" (confirmPending) → tercatat 4 cup', () => {
  const s = stateDuaBatch()
  const r = handleAgentMessage(s, 'Jual 4 cup')
  const done = confirmPending(r.state, r.pending)
  // Total terjual 4 cup, satu batch 4 + satu batch 0 (urutan array tidak
  // dijamin = urutan FIFO — assert sebagai himpunan).
  assert.deepEqual(
    done.state.batches.map((b) => b.unitsSold || 0).sort((a, b) => a - b),
    [0, 4],
  )
  assert.ok(done.messages.join(' ').includes('Rp28.000'))
  assert.ok(done.messages.join(' ').includes('Sudah dicatat'))
})

test('alur konfirmasi: Batal (pending dibuang tanpa confirm) → TIDAK tercatat', () => {
  const s = stateDuaBatch()
  const r = handleAgentMessage(s, 'Jual 4 cup')
  assert.ok(r.pending && r.pending.length === 1)
  // Batal = pending tidak diteruskan ke confirmPending. State tetap 0.
  assert.equal(s.batches[0].unitsSold, 0)
  assert.equal(s.batches[1].unitsSold, 0)
  // Perintah tanya tidak membuat pending sama sekali.
  const q = handleAgentMessage(s, 'Laba hari ini berapa?')
  assert.equal(q.pending, null)
})

test('alur konfirmasi: beli + produksi juga lewat pratinjau → konfirmasi', () => {
  const s = defaultState()
  const beli = handleAgentMessage(s, 'Beli kedelai 1 kg 25 ribu')
  assert.equal(beli.pending[0].kind, 'purchase')
  assert.ok(beli.messages.join(' ').includes('Kedelai'))
  assert.ok(beli.messages.join(' ').includes('Rp25.000'))
  const done = confirmPending(beli.state, beli.pending)
  const kedelai = done.state.ingredients.find((i) => i.id === 'ing-kedelai')
  assert.equal(kedelai.stock, 2000, 'stok 1000 + 1000')
  assert.equal(kedelai.buyPrice, 25, 'harga beli baru 25.000 ÷ 1.000 g = Rp25/g')

  const prod = handleAgentMessage(defaultState(), 'Produksi 1 batch')
  assert.equal(prod.pending[0].kind, 'produce')
  assert.equal(prod.pending[0].batches, 1)
  const doneProd = confirmPending(prod.state, prod.pending)
  assert.equal(doneProd.state.batches.length, 1)
  assert.equal(doneProd.state.batches[0].unitsMade, 10)
  assert.ok(doneProd.messages.join(' ').includes('Rp19.751'), 'pratinjau/balasan menyebut modal')
})

// ── Penjualan besar dipecah engine ke beberapa batch (FIFO) ───────────
test('jual 12 cup (2 batch 10+10) via Agen: lolos via pemecahan 10+2', () => {
  const s = stateDuaBatch()
  const r = handleAgentMessage(s, 'Jual 12 cup')
  assert.equal(r.pending[0].kind, 'sale')
  assert.equal(r.pending[0].units, 12)
  const done = confirmPending(r.state, r.pending)
  // Pemecahan FIFO 10+2 — urutan array batch tidak dijamin sama dengan
  // urutan FIFO, jadi assert sebagai himpunan, bukan per indeks.
  const sold = done.state.batches.map((b) => b.unitsSold).sort((a, b) => a - b)
  assert.deepEqual(sold, [2, 10])
  assert.equal(sold.reduce((a, b) => a + b, 0), 12)
  assert.ok(done.messages.join(' ').includes('12 cup'))
  assert.ok(done.messages.join(' ').includes('Rp84.000'))
  // Sisa siap jual tinggal 8 cup.
  assert.ok(done.messages.join(' ').includes('8 cup'))
})

test('recordSale LANGSUNG 12 cup dalam satu panggilan → DITOLAK (batas 1 batch)', () => {
  const s = stateDuaBatch()
  // Lewat batchId eksplisit: sisa batch itu cuma 10.
  const id = s.batches[0].id
  const r1 = recordSale(s, { batchId: id, units: 12 })
  assert.ok(r1.error.length > 0)
  assert.match(r1.error, /10/)
  // Lewat productId (FIFO): batch pertama cuma sisa 10.
  const r2 = recordSale(s, { productId: 'prod-kembang-tahu', units: 12 })
  assert.ok(r2.error.length > 0)
  // 10 cup langsung tetap lolos.
  const r3 = recordSale(s, { productId: 'prod-kembang-tahu', units: 10 })
  assert.equal(r3.error, '')
  assert.equal(r3.total, 50000)
})

// ── Parser TIDAK menebak (keputusan Builder 2) ────────────────────────
test('TIDAK menebak: "Beli gula pasir 1 kg" → tidak paham (kg vs sdm)', () => {
  const cat = buildCatalog(defaultState())
  const { entries, unknowns } = parseMessage('Beli gula pasir 1 kg', cat)
  assert.equal(entries.length, 0)
  assert.equal(unknowns.length, 1)
  assert.equal(unknowns[0].kind, 'unknown')
  const s = defaultState()
  const before = s.ingredients.find((i) => i.id === 'ing-gula-pasir').stock
  const r = handleAgentMessage(s, 'Beli gula pasir 1 kg')
  assert.equal(r.pending, null, 'tidak ada pending untuk perintah yang tidak dipahami')
  assert.ok(r.messages.join(' ').includes('belum paham'))
  assert.equal(
    s.ingredients.find((i) => i.id === 'ing-gula-pasir').stock,
    before,
    'stok tidak berubah',
  )
})

test('TIDAK menebak: "Beli gula 1 kg" → klarifikasi (merah vs pasir)', () => {
  const cat = buildCatalog(defaultState())
  const { entries, unknowns } = parseMessage('Beli gula 1 kg', cat)
  assert.equal(unknowns.length, 0)
  assert.equal(entries[0].kind, 'clarify')
  assert.equal(entries[0].field, 'ingredient')
  const names = entries[0].options.map((o) => o.name)
  assert.ok(names.includes('Gula merah'))
  assert.ok(names.includes('Gula pasir'))
})

// ── Jawaban tanya dari data nyata ──────────────────────────────────────
test('tanya jawab: laba hari ini + laba minggu ini dari data nyata (K2)', () => {
  let s = defaultState()
  s = produceBatches(s, 'prod-kembang-tahu', 1).state
  const id = s.batches[0].id
  s = { ...s, batches: s.batches.map((b) => ({ ...b, date: todayStr(-1) })) }
  s = recordSale(s, { batchId: id, units: 4, price: 5000, date: todayStr() }).state
  const hariIni = handleAgentMessage(s, 'Laba hari ini berapa?')
  assert.ok(hariIni.messages.join(' ').includes('11.300'), 'laba hari ini Rp11.300')
  const minggu = handleAgentMessage(s, 'Laba minggu ini berapa?')
  assert.ok(minggu.messages.join(' ').includes('11.300'), 'laba minggu ini Rp11.300')
  const stok = handleAgentMessage(s, 'Kedelai sisa berapa?')
  assert.ok(stok.messages.join(' ').includes('750'), 'kedelai sisa 750 gram')
})

// ── Multi-klausa: 2 perintah sekaligus ────────────────────────────────
test('multi-klausa: "Jual 4 cup, beli kedelai 1 kg 25 ribu" → 2 pending', () => {
  const s = stateDuaBatch()
  const r = handleAgentMessage(s, 'Jual 4 cup, beli kedelai 1 kg 25 ribu')
  assert.equal(r.pending.length, 2)
  assert.deepEqual(r.pending.map((p) => p.kind), ['sale', 'purchase'])
  const done = confirmPending(r.state, r.pending)
  // Total terjual 4 cup (urutan array batch tidak dijamin = urutan FIFO).
  assert.equal(done.state.batches.reduce((a, b) => a + (b.unitsSold || 0), 0), 4)
  // Kedelai: 2 batch produksi memakai 2 × 250 g → stok 500, + beli 1 kg → 1500.
  assert.equal(done.state.ingredients.find((i) => i.id === 'ing-kedelai').stock, 1500)
})

// ── CELAH (temuan untuk Builder 2 — tes ini SENGAJA gagal sekarang) ───
test('CELAH-1: "Laba kemarin berapa?" harus jawab laba KEMARIN (Rp28.249), bukan hari ini (Rp0)', () => {
  const s = demoState() // kemarin laba 28.249, hari ini 0
  const r = handleAgentMessage(s, 'Laba kemarin berapa?')
  const msg = r.messages.join(' ')
  assert.ok(
    msg.includes('28.249'),
    `jawaban harus memuat laba kemarin Rp28.249, bukan laba hari ini. Pesan: ${msg}`,
  )
})

test('CELAH-2: "Cup siap jual berapa?" harus jawab cup SIAP JUAL (4 cup), bukan stok kemasan', () => {
  const s = demoState() // siap jual 4 cup (batch-2 sisa 4)
  const r = handleAgentMessage(s, 'Cup siap jual berapa?')
  const msg = r.messages.join(' ')
  assert.match(msg, /siap jual/i)
  assert.ok(
    /\b4\b/.test(msg),
    `jawaban harus menyebut 4 cup siap jual. Pesan: ${msg}`,
  )
})

test('CELAH-3: "Apa yang menipis?" harus jawab daftar bahan menipis (Kedelai)', () => {
  const s = defaultState()
  s.ingredients.find((i) => i.id === 'ing-kedelai').stock = 100 // min 250
  const r = handleAgentMessage(s, 'Apa yang menipis?')
  const msg = r.messages.join(' ')
  assert.ok(
    msg.includes('Kedelai'),
    `jawaban harus menyebut Kedelai yang menipis. Pesan: ${msg}`,
  )
})
