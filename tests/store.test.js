// JualanKu — unit test store.js (node:test bawaan).
// store.js memakai localStorage (browser) → di sini dipalsukan dengan Map.
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  STATE_KEY, loadState, saveState, resetDemo, clearAll, exportJson, exportCsv,
} from '../src/lib/store.js'
import { defaultState } from '../src/lib/demo.js'

// ── localStorage palsu ──
const mem = new Map()
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
}

test('saveState → loadState round-trip (identik)', () => {
  const s = defaultState()
  saveState(s)
  assert.deepEqual(loadState(), s)
})

test('loadState: JSON rusak / struktur salah → kembali ke data default', () => {
  mem.set(STATE_KEY, '{bukan json')
  assert.equal(loadState().products[0].name, 'Kembang Tahu')
  mem.set(STATE_KEY, JSON.stringify({ products: [], ingredients: 'rusak' }))
  assert.equal(loadState().batches.length, 2)
  mem.delete(STATE_KEY)
  assert.equal(loadState().batches.length, 2)
})

test('resetDemo menyimpan ulang data default; clearAll mengosongkan', () => {
  const s = resetDemo()
  assert.equal(s.batches.length, 2)
  assert.deepEqual(loadState(), s)
  const kosong = clearAll()
  assert.deepEqual(kosong, { products: [], ingredients: [], batches: [] })
  assert.equal(mem.has(STATE_KEY), false)
  // loadState sesudah clear → default lagi (aplikasi tidak pernah kosong)
  assert.equal(loadState().batches.length, 2)
})

test('exportJson: JSON valid, memuat semua bagian state', () => {
  const s = defaultState()
  const parsed = JSON.parse(exportJson(s))
  assert.equal(parsed.aplikasi, 'JualanKu')
  assert.equal(parsed.products.length, 1)
  assert.equal(parsed.ingredients.length, 5)
  assert.equal(parsed.batches.length, 2)
  assert.ok(parsed.diekspor)
})

test('exportCsv: header + baris batch berisi modal/hasil/laba yang benar', () => {
  const s = defaultState()
  const csv = exportCsv(s)
  const lines = csv.split('\n')
  assert.equal(lines[0], 'tanggal;produk;unit_dibuat;unit_terjual;harga_per_unit_rp;modal_rp;hasil_rp;laba_rp')
  // Baris batch demo (urut seperti di state): batch1 lalu batch2.
  const row1 = lines[1].split(';')
  assert.equal(row1[1], 'Kembang Tahu')
  assert.equal(row1[2], '4') // unit_dibuat
  assert.equal(row1[3], '4') // unit_terjual
  assert.equal(row1[5], '18540') // modal
  assert.equal(row1[6], '32000') // hasil
  assert.equal(row1[7], '13460') // laba
  const row2 = lines[2].split(';')
  assert.equal(row2[2], '8')
  assert.equal(row2[3], '6')
  assert.equal(row2[5], '37080')
  assert.equal(row2[6], '48000')
  assert.equal(row2[7], '10920')
  // Bagian bahan ada dan memuat stok demo.
  assert.ok(csv.includes('\n\nbahan;satuan;stok;stok_minimum;harga_beli_rp'))
  assert.ok(csv.includes('Susu;liter;2;1;15000'))
  assert.ok(csv.includes('Gula;gram;700;200;17'))
})

test('exportCsv: karakter ; dan baris baru di nama di-escape', () => {
  const s = defaultState()
  s.products[0].name = 'A;B\nC'
  assert.ok(!exportCsv(s).split('\n')[1].includes('A;B'))
})
