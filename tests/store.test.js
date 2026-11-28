// JualanKu — unit test store.js (node:test bawaan).
// store.js memakai localStorage (browser) → di sini dipalsukan dengan Map.
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  STATE_KEY, loadState, saveState, resetDemo, clearAll, exportJson, exportCsv,
} from '../src/lib/store.js'
import { defaultState, demoState } from '../src/lib/demo.js'

// ── localStorage palsu ──
const mem = new Map()
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
}

test('saveState → loadState round-trip (identik)', () => {
  const s = demoState()
  saveState(s)
  assert.deepEqual(loadState(), s)
})

test('loadState tanpa data tersimpan → state awal KOSONG (tanpa batch demo)', () => {
  mem.delete(STATE_KEY)
  const s = loadState()
  assert.equal(s.demo, false)
  assert.equal(s.batches.length, 0)
  assert.equal(s.products[0].name, 'Kembang Tahu')
  assert.equal(s.products[0].price, 5000)
  assert.equal(s.ingredients.length, 9)
})

test('loadState: JSON rusak / struktur salah → kembali ke data default (kosong)', () => {
  mem.set(STATE_KEY, '{bukan json')
  assert.equal(loadState().products[0].name, 'Kembang Tahu')
  assert.equal(loadState().batches.length, 0)
  mem.set(STATE_KEY, JSON.stringify({ products: [], ingredients: 'rusak' }))
  assert.equal(loadState().batches.length, 0)
  mem.delete(STATE_KEY)
  assert.equal(loadState().batches.length, 0)
})

test('loadState: state lama v1.0 (bahan Susu) dimigrasi ke kosong', () => {
  const lama = defaultState()
  lama.ingredients.push({ id: 'ing-susu', name: 'Susu', unit: 'liter', stock: 2, minStock: 1, buyPrice: 15000 })
  lama.batches = [{ id: 'batch-demo-1', productId: 'prod-kembang-tahu', date: '2026-11-27', usage: [], unitsMade: 4, unitsSold: 4, price: 5000 }]
  mem.set(STATE_KEY, JSON.stringify(lama))
  const s = loadState()
  assert.equal(s.batches.length, 0)
  assert.equal(s.products[0].price, 5000)
  assert.equal(s.ingredients.some((i) => i.id === 'ing-susu'), false)
  mem.delete(STATE_KEY)
})

test('resetDemo memuat data demo (demo=true); clearAll kembali ke kosong', () => {
  const s = resetDemo()
  assert.equal(s.demo, true)
  assert.equal(s.batches.length, 2)
  assert.deepEqual(loadState(), s)
  const kosong = clearAll()
  assert.equal(kosong.demo, false)
  assert.equal(kosong.batches.length, 0)
  assert.equal(kosong.products[0].price, 5000)
  assert.equal(kosong.ingredients.length, 9)
  assert.equal(mem.has(STATE_KEY), false)
  // loadState sesudah clear → default kosong lagi
  const lagi = loadState()
  assert.equal(lagi.batches.length, 0)
  assert.equal(lagi.demo, false)
})

test('exportJson demo: JSON valid, memuat semua bagian state', () => {
  const s = demoState()
  const parsed = JSON.parse(exportJson(s))
  assert.equal(parsed.aplikasi, 'JualanKu')
  assert.equal(parsed.demo, true)
  assert.equal(parsed.products.length, 1)
  assert.equal(parsed.ingredients.length, 9)
  assert.equal(parsed.batches.length, 2)
  assert.ok(parsed.diekspor)
})

test('exportCsv demo: header batch tanpa harga per unit + bagian penjualan per penjualan', () => {
  const s = demoState()
  const csv = exportCsv(s)
  const lines = csv.split('\n')
  // Bagian batch: total hasil/modal/laba — tanpa kolom harga per unit yang menyesatkan.
  assert.equal(lines[0], 'tanggal;produk;unit_dibuat;unit_terjual;hasil_rp;modal_rp;laba_rp')
  const row1 = lines[1].split(';')
  assert.equal(row1[1], 'Kembang Tahu')
  assert.equal(row1[2], '10') // unit_dibuat
  assert.equal(row1[3], '10') // unit_terjual
  assert.equal(row1[4], '50000') // hasil
  assert.equal(row1[5], '24751') // modal
  assert.equal(row1[6], '25249') // laba
  const row2 = lines[2].split(';')
  assert.equal(row2[2], '10')
  assert.equal(row2[3], '6')
  assert.equal(row2[4], '30000')
  assert.equal(row2[5], '24751')
  assert.equal(row2[6], '5249')
  // Bagian penjualan: tiap penjualan membawa harga SAAT penjualan itu.
  assert.ok(csv.includes('tanggal_penjualan;produk;unit_terjual;harga_per_unit_rp;total_penjualan_rp'))
  assert.ok(csv.includes(';Kembang Tahu;10;5000;50000'))
  assert.ok(csv.includes(';Kembang Tahu;6;5000;30000'))
  // Bagian bahan ada dan memuat stok demo.
  assert.ok(csv.includes('\n\nbahan;satuan;stok;stok_minimum;harga_beli_rp'))
  assert.ok(csv.includes('Kedelai;gram;500;250;24.4'))
  assert.ok(csv.includes('Cup PP 300 ml;cup;20;10;500'))
  assert.ok(!csv.includes('Susu;liter'))
})

test('exportCsv: karakter ; dan baris baru di nama di-escape', () => {
  const s = demoState()
  s.products[0].name = 'A;B\nC'
  assert.ok(!exportCsv(s).split('\n')[1].includes('A;B'))
})

// ── KRITIS-1 + KRITIS-2 (review ronde 2): migrasi data lama ──
test('migrasi (c): batch lama tanpa snapshot + penjualan tanpa tanggal dimigrasi saat load', () => {
  const lama = defaultState()
  lama.batches = [{
    id: 'batch-lama',
    productId: 'prod-kembang-tahu',
    date: '2026-11-27',
    usage: [
      { ingredientId: 'ing-kedelai', qty: 250 }, // tanpa buyPrice
      { ingredientId: 'ing-gdl', qty: 4 },
    ],
    unitsMade: 10, unitsSold: 10, price: 5000,
    sales: [{ units: 10, price: 5000 }], // tanpa date
  }]
  mem.set(STATE_KEY, JSON.stringify(lama))
  const s = loadState()
  const b = s.batches[0]
  // Snapshot diisi dari harga beli saat migrasi.
  assert.equal(b.usage.find((u) => u.ingredientId === 'ing-kedelai').buyPrice, 24.4)
  assert.equal(b.usage.find((u) => u.ingredientId === 'ing-gdl').buyPrice, 350)
  // Tanggal penjualan memakai tanggal batch.
  assert.equal(b.sales[0].date, '2026-11-27')
  // Migrasi idempotent: load kedua tidak mengubah apa pun.
  assert.deepEqual(loadState(), s)
  mem.delete(STATE_KEY)
})

test('migrasi (c): bahan yang sudah dihapus sebelum migrasi → buyPrice snapshot 0 (terdokumentasi)', () => {
  const lama = defaultState()
  lama.ingredients = lama.ingredients.filter((i) => i.id !== 'ing-gdl')
  lama.batches = [{
    id: 'batch-lama-2', productId: 'prod-kembang-tahu', date: '2026-11-27',
    usage: [{ ingredientId: 'ing-gdl', qty: 4 }],
    unitsMade: 10, unitsSold: 0, price: 5000, sales: [],
  }]
  mem.set(STATE_KEY, JSON.stringify(lama))
  const s = loadState()
  assert.equal(s.batches[0].usage[0].buyPrice, 0)
  mem.delete(STATE_KEY)
})
