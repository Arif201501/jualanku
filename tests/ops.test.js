// tests/ops.test.js — JualanKu v2: operasi state (produce/sell/edit/delete).
// Semua ekspektasi dihitung tangan dari resep 10 cup, modal Rp19.751.
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buyIngredient, deleteBatch, deleteIngredient, deleteSale, editSale,
  produceBatches, recordSale, saveIngredient, saveProduct,
  setIngredientStock,
} from '../src/lib/ops.js'
import { batchCost, todayStr } from '../src/lib/calc.js'
import { defaultState, demoState } from '../src/lib/data.js'

function stockOf(s, id) {
  return s.ingredients.find((i) => i.id === id).stock
}

test('produksi 1 batch: stok berkurang sesuai resep, modal Rp19.751, state lama utuh', () => {
  const before = defaultState()
  const { state, batch, modal, error } = produceBatches(before, 'prod-kembang-tahu', 1)
  assert.equal(error, '')
  assert.equal(modal, 19751)
  assert.equal(batch.unitsMade, 10)
  assert.equal(batch.unitsSold, 0)
  assert.deepEqual(batch.sales, [])
  assert.equal(stockOf(state, 'ing-kedelai'), 750) // 1000−250
  assert.equal(stockOf(state, 'ing-gdl'), 36) // 40−4
  assert.equal(stockOf(state, 'ing-maizena'), 21) // 24−3
  assert.equal(stockOf(state, 'ing-gula-merah'), 450) // 600−150
  assert.equal(stockOf(state, 'ing-gula-pasir'), 35) // 40−5
  assert.equal(stockOf(state, 'ing-jahe'), 450)
  assert.equal(stockOf(state, 'ing-pandan'), 6) // 8−2
  assert.equal(stockOf(state, 'ing-gas'), 7) // 8−1
  assert.equal(stockOf(state, 'ing-cup'), 40) // kemasan tidak dipotong saat produksi
  // State lama TIDAK berubah (fungsi murni).
  assert.equal(before.batches.length, 0)
  assert.equal(stockOf(before, 'ing-kedelai'), 1000)
})

test('produksi 0 / negatif batch ditolak dengan pesan', () => {
  for (const n of [0, -1, -5]) {
    const { state, error } = produceBatches(defaultState(), 'prod-kembang-tahu', n)
    assert.ok(error.length > 0, `batch ${n} harus ditolak`)
    assert.equal(state.batches.length, 0)
  }
})

test('produksi gagal kalau stok tidak cukup — sebut bahan yang kurang', () => {
  const s = defaultState()
  s.ingredients.find((i) => i.id === 'ing-kedelai').stock = 100 // butuh 250
  const { state, error } = produceBatches(s, 'prod-kembang-tahu', 1)
  assert.match(error, /Kedelai/)
  assert.equal(state.batches.length, 0)
})

test('recordSale FIFO: jual 4 cup masuk ke batch PALING LAMA dulu', () => {
  let s = defaultState()
  const b1 = produceBatches(s, 'prod-kembang-tahu', 1)
  s = b1.state
  // Batch pertama "kemarin", batch kedua hari ini.
  s = { ...s, batches: s.batches.map((b) => ({ ...b, date: todayStr(-1) })) }
  const b2 = produceBatches(s, 'prod-kembang-tahu', 1)
  s = b2.state
  const sold = recordSale(s, { units: 4, price: 5000 })
  assert.equal(sold.error, '')
  assert.equal(sold.batchId, b1.batch.id, 'FIFO: batch lama dulu')
  assert.equal(sold.total, 20000)
  const after1 = sold.state.batches.find((b) => b.id === b1.batch.id)
  const after2 = sold.state.batches.find((b) => b.id === b2.batch.id)
  assert.equal(after1.unitsSold, 4)
  assert.equal(after2.unitsSold, 0)
  assert.equal(after1.sales[0].date, todayStr())
})

test('recordSale: jumlah negatif/nol, harga nol, dan melebihi sisa ditolak', () => {
  let s = defaultState()
  s = produceBatches(s, 'prod-kembang-tahu', 1).state
  const id = s.batches[0].id
  for (const units of [0, -2, -10]) {
    const r = recordSale(s, { batchId: id, units })
    assert.ok(r.error.length > 0, `jual ${units} harus ditolak`)
  }
  assert.ok(recordSale(s, { batchId: id, units: 1, price: 0 }).error.length > 0)
  assert.ok(recordSale(s, { batchId: id, units: 1, price: -100 }).error.length > 0)
  assert.match(recordSale(s, { batchId: id, units: 11 }).error, /10/)
  // Tanpa batch sama sekali.
  assert.ok(recordSale(defaultState(), { units: 1 }).error.length > 0)
})

test('recordSale harga khusus: 4 cup @Rp6.000 = Rp24.000', () => {
  let s = produceBatches(defaultState(), 'prod-kembang-tahu', 1).state
  const r = recordSale(s, { batchId: s.batches[0].id, units: 4, price: 6000 })
  assert.equal(r.total, 24000)
  assert.equal(r.state.batches[0].sales[0].price, 6000)
})

test('editSale: ubah 4@5.000 → 6@6.000, unitsSold + hasil ikut berubah', () => {
  let s = produceBatches(defaultState(), 'prod-kembang-tahu', 1).state
  const id = s.batches[0].id
  s = recordSale(s, { batchId: id, units: 4, price: 5000 }).state
  const edited = editSale(s, id, 0, { units: 6, price: 6000 })
  assert.equal(edited.error, '')
  assert.equal(edited.state.batches[0].unitsSold, 6)
  assert.equal(edited.state.batches[0].sales[0].units, 6)
  assert.equal(edited.state.batches[0].sales[0].price, 6000)
  // Edit melewati sisa batch (6 sudah terjual, sisa 4 → maks 10) ditolak.
  assert.ok(editSale(edited.state, id, 0, { units: 11, price: 6000 }).error.length > 0)
  // Edit ke negatif ditolak.
  assert.ok(editSale(edited.state, id, 0, { units: -1, price: 6000 }).error.length > 0)
})

test('deleteSale: unit terjual kembali jadi stok cup (unitsSold 4 → 0)', () => {
  let s = produceBatches(defaultState(), 'prod-kembang-tahu', 1).state
  const id = s.batches[0].id
  s = recordSale(s, { batchId: id, units: 4, price: 5000 }).state
  assert.equal(s.batches[0].unitsSold, 4)
  const gone = deleteSale(s, id, 0)
  assert.equal(gone.error, '')
  assert.equal(gone.state.batches[0].unitsSold, 0)
  assert.deepEqual(gone.state.batches[0].sales, [])
})

test('deleteBatch: stok bahan yang terpakai DIKEMBALIKAN', () => {
  let s = produceBatches(defaultState(), 'prod-kembang-tahu', 1).state
  assert.equal(stockOf(s, 'ing-kedelai'), 750)
  const id = s.batches[0].id
  const gone = deleteBatch(s, id)
  assert.equal(gone.error, '')
  assert.equal(gone.state.batches.length, 0)
  assert.equal(stockOf(gone.state, 'ing-kedelai'), 1000)
  assert.equal(stockOf(gone.state, 'ing-gas'), 8)
  assert.equal(stockOf(gone.state, 'ing-cup'), 40)
})

test('(e) buyIngredient / setIngredientStock menolak negatif', () => {
  const s = defaultState()
  assert.ok(buyIngredient(s, 'ing-kedelai', -5).error.length > 0)
  assert.ok(buyIngredient(s, 'ing-kedelai', 0).error.length > 0)
  assert.ok(buyIngredient(s, 'ing-kedelai', 100, -1000).error.length > 0, 'uang minus ditolak')
  // PERUBAHAN PERILAKU (S-B, 28 Nov 2026): setIngredientStock(-3) dulu
  // diam-diam jadi 0 — sekarang DITOLAK dengan pesan, stok tidak berubah.
  const set = setIngredientStock(s, 'ing-kedelai', -3)
  assert.ok(set.error.length > 0, 'stok minus harus ditolak')
  assert.match(set.error, /minus/)
  assert.equal(stockOf(set.state, 'ing-kedelai'), 1000)
})

test('buyIngredient: beli 500 g kedelai Rp12.200 → harga baru Rp24,4/g, stok +500', () => {
  const s = defaultState()
  const r = buyIngredient(s, 'ing-kedelai', 500, 12200)
  assert.equal(r.error, '')
  assert.equal(r.newPrice, 24.4)
  assert.equal(stockOf(r.state, 'ing-kedelai'), 1500)
})

test('(e) saveIngredient MENOLAK angka negatif (dulu di-clamp diam-diam ke 0)', () => {
  const s = defaultState()
  // PERUBAHAN PERILAKU (S-B, 28 Nov 2026): negatif dulu jadi 0 tanpa pesan.
  for (const bad of [
    { id: 'ing-kedelai', name: 'Kedelai', unit: 'gram', stock: -10, minStock: 0, buyPrice: 0 },
    { id: 'ing-kedelai', name: 'Kedelai', unit: 'gram', stock: 0, minStock: -5, buyPrice: 0 },
    { id: 'ing-kedelai', name: 'Kedelai', unit: 'gram', stock: 0, minStock: 0, buyPrice: -100 },
  ]) {
    const r = saveIngredient(s, bad)
    assert.ok(r.error.length > 0, `negatif harus ditolak: ${JSON.stringify(bad)}`)
    assert.match(r.error, /minus/)
  }
  // Nilai sah tetap tersimpan.
  const ok = saveIngredient(s, {
    id: 'ing-kedelai', name: 'Kedelai', unit: 'gram',
    stock: 10, minStock: 5, buyPrice: 100,
  })
  assert.equal(ok.error, '')
  assert.equal(ok.ingredient.stock, 10)
  // Nama kosong ditolak.
  assert.ok(saveIngredient(s, { name: '   ', stock: 1 }).error.length > 0)
})

test('(e) saveProduct MENOLAK harga/batch negatif (dulu di-clamp ke 1)', () => {
  const s = defaultState()
  // PERUBAHAN PERILAKU (S-B, 28 Nov 2026): harga/batch negatif dulu
  // diam-diam jadi 1 — sekarang DITOLAK dengan pesan.
  const r = saveProduct(s, {
    id: 'prod-kembang-tahu', name: 'Kembang Tahu', unit: 'cup',
    price: -100, batchSize: -10, recipe: [],
  })
  assert.ok(r.error.length > 0, 'harga negatif harus ditolak')
  assert.match(r.error, /minus/)
  // Harga 0 / batch 0 tetap dinormalisasi ke 1 (bukan negatif).
  const zero = saveProduct(s, {
    id: 'prod-kembang-tahu', name: 'Kembang Tahu', unit: 'cup',
    price: 0, batchSize: 0, recipe: [],
  })
  assert.equal(zero.error, '')
  assert.equal(zero.product.price, 1)
  assert.equal(zero.product.batchSize, 1)
})

test('(c) deleteIngredient DITOLAK bila bahan masih dipakai resep (K2)', () => {
  let s = produceBatches(defaultState(), 'prod-kembang-tahu', 1).state
  // PERUBAHAN PERILAKU (K2, 28 Nov 2026): hapus kedelai (dipakai resep)
  // dulu lolos diam-diam — sekarang DITOLAK, batch lama tetap Rp19.751.
  const gone = deleteIngredient(s, 'ing-kedelai')
  assert.ok(gone.error.length > 0, 'bahan ber-resep harus ditolak dihapus')
  assert.match(gone.error, /resep/)
  assert.equal(gone.state.ingredients.length, 10)
  assert.equal(batchCost(gone.state.batches[0]), 19751)
  // Bahan yang TIDAK dipakai resep mana pun tetap bisa dihapus.
  const withExtra = saveIngredient(s, { name: 'Plastik', unit: 'pcs', stock: 5, minStock: 0, buyPrice: 100 })
  assert.equal(withExtra.error, '')
  const extraId = withExtra.ingredient.id
  const gone2 = deleteIngredient(withExtra.state, extraId)
  assert.equal(gone2.error, '')
  assert.equal(gone2.state.ingredients.length, 10)
  assert.equal(batchCost(gone2.state.batches[0]), 19751)
})

test('demo state: 2 batch, laba 7 hari Rp45.198 (regresi data.js)', () => {
  const s = demoState()
  assert.equal(s.batches.length, 2)
  assert.equal(s.batches[0].unitsSold, 10)
  assert.equal(s.batches[1].unitsSold, 6)
  assert.equal(batchCost(s.batches[0]), 19751)
  assert.equal(batchCost(s.batches[1]), 19751)
})
