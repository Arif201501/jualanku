// tests/store.test.js — JualanKu v2: ekspor CSV/JSON + simpan/muat state.
// ── HITUNG TANGAN (CSV multi-harga) ──────────────────────────────────
// Batch 10 cup, modal Rp19.751, penjualan 4@Rp5.000 + 6@Rp6.000:
//   hasil = 4×5.000 + 6×6.000 = 20.000 + 36.000 = Rp56.000
//   harga rata-rata realized = 56.000 ÷ 10 = Rp5.600 (BUKAN Rp5.000)
//   laba = 56.000 − 19.751 = Rp31.249
// Kolom harga batch yang jujur adalah 5.600 — menulis 5.000 akan membuat
// 10×5.000 = 50.000 ≠ 56.000 (temuan review ronde 2, #9).
import test from 'node:test'
import assert from 'node:assert/strict'
import { batchMultiHarga, demoState, defaultState } from './helpers.js'
import { todayStr } from '../src/lib/calc.js'

function localStorageMock() {
  const map = new Map()
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  }
}

test('(h) CSV jujur multi-harga: kolom harga = rata-rata realized Rp5.600', async () => {
  const { exportCsv } = await import('../src/lib/store.js')
  const { state } = batchMultiHarga()
  const csv = exportCsv(state)
  const lines = csv.split('\n')
  // Baris batch: tanggal;produk;10;10;5600;56000;21751;34249
  const batchRow = lines.find((l) => l.includes('Kembang Tahu') && l.includes(';10;10;'))
  assert.ok(batchRow, `baris batch tidak ketemu:\n${csv}`)
  const cols = batchRow.split(';')
  assert.equal(cols[2], '10', 'unit_dibuat')
  assert.equal(cols[3], '10', 'unit_terjual')
  assert.equal(cols[4], '5600', 'harga_rata_rata_rp HARUS 5.600, bukan 5.000')
  assert.equal(cols[5], '56000', 'hasil_rp')
  assert.equal(cols[6], '21751', 'modal_rp (bahan 19.751 + kemasan plastik 2.000)')
  assert.equal(cols[7], '34249', 'laba_rp')
  // Bagian penjualan: SATU BARIS PER PENJUALAN, harga masing-masing.
  assert.ok(csv.includes(';4;5000;20000'), 'baris penjualan 4@5.000 = 20.000')
  assert.ok(csv.includes(';6;6000;36000'), 'baris penjualan 6@6.000 = 36.000')
  // Header tidak lagi menjanjikan "harga satuan" yang menyesatkan di baris batch.
  assert.ok(lines[0].includes('harga_rata_rata_rp'))
})

test('CSV demo: 2 baris batch, hasil total Rp80.000, laba batch total Rp37.298', async () => {
  const { exportCsv } = await import('../src/lib/store.js')
  const csv = exportCsv(demoState())
  // Hanya bagian 1 (per batch) — sebelum header "tanggal_penjualan".
  // Baris penjualan di bagian 2 juga berawalan tanggal + nama produk,
  // jadi jangan disaring dari seluruh CSV.
  const section1 = csv.split('\n\ntanggal_penjualan')[0]
  const lines = section1.split('\n')
  const rows = lines.filter((l) => l.includes('Kembang Tahu') && /^20\d\d-/.test(l))
  assert.equal(rows.length, 2)
  const totals = rows.map((r) => r.split(';'))
  // Baris 1 (10/10): hasil 50.000, modal 19.751, laba 28.249, rata-rata 5.000
  assert.deepEqual(totals[0].slice(2), ['10', '10', '5000', '50000', '21751', '28249'])
  // Baris 2 (6/10): hasil 30.000, modal 19.751, laba 5.249, rata-rata 5.000
  assert.deepEqual(totals[1].slice(2), ['10', '6', '5000', '30000', '20951', '9049'])
  assert.equal(totals[0][7], '28249')
  assert.equal(totals[1][7], '9049')
})

test('exportJson: JSON valid, ada label aplikasi + state lengkap', async () => {
  const { exportJson } = await import('../src/lib/store.js')
  const parsed = JSON.parse(exportJson(demoState()))
  assert.equal(parsed.aplikasi, 'JualanKu v2')
  assert.ok(parsed.diekspor)
  assert.equal(parsed.batches.length, 2)
  assert.equal(parsed.ingredients.length, 10)
  assert.equal(parsed.products.length, 1)
})

test('saveState/loadState: round-trip lewat localStorage, demo utuh', async () => {
  globalThis.localStorage = localStorageMock()
  const { saveState, loadState, STATE_KEY } = await import('../src/lib/store.js')
  assert.equal(STATE_KEY, 'jualanku.v2', 'key v2 BARU — v1 tidak diwarisi')
  saveState(demoState())
  const loaded = loadState()
  assert.equal(loaded.batches.length, 2)
  assert.equal(loaded.batches[0].unitsSold, 10)
  assert.equal(loaded.demo, true)
})

test('loadState: JSON rusak / key kosong → state awal kosong, tanpa crash', async () => {
  globalThis.localStorage = localStorageMock()
  const { loadState, STATE_KEY } = await import('../src/lib/store.js')
  globalThis.localStorage.setItem(STATE_KEY, '{bukan json')
  const broken = loadState()
  assert.equal(broken.batches.length, 0)
  assert.equal(broken.products.length, 1)
  globalThis.localStorage.removeItem(STATE_KEY)
  const empty = loadState()
  assert.equal(empty.batches.length, 0)
  assert.equal(empty.demo, false)
})

test('loadDemo menimpa state dengan demo; clearAll kembali kosong', async () => {
  globalThis.localStorage = localStorageMock()
  const { loadDemo, clearAll, loadState } = await import('../src/lib/store.js')
  const demo = loadDemo()
  assert.equal(demo.demo, true)
  assert.equal(loadState().batches.length, 2)
  const cleared = clearAll()
  assert.equal(cleared.demo, false)
  assert.equal(cleared.batches.length, 0)
  assert.equal(loadState().batches.length, 0)
})

test('state awal default: KOSONG — tanpa batch, laba Rp0', () => {
  const s = defaultState()
  assert.equal(s.batches.length, 0)
  assert.equal(s.demo, false)
  assert.equal(s.products[0].price, 5000)
  assert.equal(s.products[0].batchSize, 10)
  assert.equal(s.ingredients.length, 10)
})

// ── API store untuk tab Agen (Builder 2) — wrapper murni atas ops/calc ─
test('API Agen: recordBatch + recordSale + getToday* konsisten', async () => {
  const store = await import('../src/lib/store.js')
  let s = defaultState()
  const made = store.recordBatch(s, 'prod-kembang-tahu', 1)
  assert.equal(made.error, '')
  assert.equal(made.modal, 19751)
  s = made.state
  const sold = store.recordSale(s, { units: 4, price: 5000, date: todayStr() })
  assert.equal(sold.error, '')
  assert.equal(sold.total, 20000)
  s = sold.state
  assert.equal(store.getTodayProfit(s), 11300)
  assert.equal(store.getTodayRevenue(s), 20000)
  assert.equal(store.getTodayUnits(s), 4)
  assert.equal(store.getTodayHppPerCup(s), 2175.1)
  assert.equal(store.getTodayProfitPerCup(s), 2825)
  assert.equal(store.getReadyCups(s), 6)
  assert.deepEqual(store.getLowStock(s), [])
})

test('API Agen: recordPurchase + getStock/getIngredient', async () => {
  const store = await import('../src/lib/store.js')
  let s = defaultState()
  assert.equal(store.getStock(s, 'ing-kedelai'), 1000)
  assert.equal(store.getIngredient(s, 'ing-kedelai').name, 'Kedelai')
  assert.equal(store.getStock(s, 'ing-tidak-ada'), null)
  const bought = store.recordPurchase(s, 'ing-kedelai', 500, 12200)
  assert.equal(bought.error, '')
  assert.equal(bought.newPrice, 24.4)
  assert.equal(store.getStock(bought.state, 'ing-kedelai'), 1500)
})
