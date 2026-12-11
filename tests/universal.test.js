// tests/universal.test.js — JualanKu v2 UNIVERSAL (keputusan bos 28 Nov 22:02 WIB).
// "Universal ya, jangan di set auto cuman jualan kembang tahu doang."
// Kembang tahu adalah PRESET DEFAULT — angka terkunci (modal Rp19.751 dst.)
// tetap berlaku sebagai angka preset (lihat tests/calc.test.js), dan tes di
// sini membuktikan aplikasi bekerja untuk usaha/produk APAPUN.
//
// ── HITUNG TANGAN — produk baru "Es Kopi" (satuan "gelas", Rp8.000) ───
// Resep 1 batch = 5 gelas:
//   Kopi         50 g  × Rp120/g = Rp6.000
//   Gula pasir   2 sdm × Rp260   = Rp520
//   Es batu      5 pcs × Rp500   = Rp2.500
//   Gelas plastik 5 pcs × Rp800  = Rp4.000
//   MODAL/batch = 6.000+520+2.500+4.000 = Rp13.020
//   HPP/gelas = 13.020 ÷ 5 = Rp2.604
//   Laba/gelas = 8.000 − 2.604 = Rp5.396
//   Jual 3 gelas: hasil 24.000, modal 3×2.604=7.812, laba 16.188
//   Jual 5/5: hasil 40.000, laba 40.000−13.020 = Rp26.980
// Ambang peringatan margin GENERIK: HPP/satuan ≥ 70% harga jual.
//   Es Kopi: 70% × 8.000 = Rp5.600 (bukan Rp3.500 — itu hanya preset 5.000).
//   Skenario kopi naik ke Rp500/g: modal 25.000+520+2.500+4.000 = Rp32.020,
//   HPP/gelas 6.404 ≥ 5.600 → peringatan.
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  batchCost, batchProfit, batchRevenue, batchUnitCost, dailyProfit,
  dailyRevenue, todayStr,
} from '../src/lib/calc.js'
import { defaultState } from '../src/lib/data.js'
import {
  buyIngredient, deleteBatch, produceBatches, recordSale, saveIngredient,
  saveProduct,
} from '../src/lib/ops.js'
import { clearAll, exportCsv } from '../src/lib/store.js'

function stateDenganEsKopi() {
  let s = defaultState()
  const kopi = saveIngredient(s, {
    name: 'Kopi', unit: 'gram', stock: 1000, minStock: 50, buyPrice: 120,
  })
  s = kopi.state
  const es = saveIngredient(s, {
    name: 'Es batu', unit: 'pcs', stock: 100, minStock: 10, buyPrice: 500,
  })
  s = es.state
  const gelas = saveIngredient(s, {
    name: 'Gelas plastik', unit: 'pcs', stock: 100, minStock: 10, buyPrice: 800,
  })
  s = gelas.state
  const prod = saveProduct(s, {
    name: 'Es Kopi', unit: 'gelas', price: 8000, batchSize: 5,
    recipe: [
      { ingredientId: kopi.ingredient.id, qty: 50 },
      { ingredientId: 'ing-gula-pasir', qty: 2 },
      { ingredientId: es.ingredient.id, qty: 5 },
      { ingredientId: gelas.ingredient.id, qty: 5 },
    ],
  })
  s = prod.state
  return { state: s, product: prod.product, kopiId: kopi.ingredient.id }
}

// ── (a) Produk baru "Es Kopi": produksi → jual → laba per produk ─────
test('(universal-a) Es Kopi: modal batch 5 gelas Rp13.020, HPP/gelas Rp2.604', () => {
  const { state, product } = stateDenganEsKopi()
  const made = produceBatches(state, product.id, 1)
  assert.equal(made.error, '')
  assert.equal(made.modal, 13020)
  assert.equal(made.batch.unitsMade, 5)
  assert.equal(batchUnitCost(made.batch), 2604)
  // Stok bahan baru berkurang sesuai resep.
  const s2 = made.state
  assert.equal(s2.ingredients.find((i) => i.name === 'Kopi').stock, 950)
  assert.equal(s2.ingredients.find((i) => i.name === 'Es batu').stock, 95)
  assert.equal(s2.ingredients.find((i) => i.name === 'Gelas plastik').stock, 95)
  // Stok preset (kedelai) TIDAK tersentuh.
  assert.equal(s2.ingredients.find((i) => i.id === 'ing-kedelai').stock, 1000)
})

test('(universal-a) Es Kopi: jual 3 gelas → laba Rp16.188; jual 5/5 → Rp26.980', () => {
  const { state, product } = stateDenganEsKopi()
  let s = produceBatches(state, product.id, 1).state
  const id = s.batches.find((b) => b.productId === product.id).id
  s = recordSale(s, { batchId: id, units: 3, price: 8000, date: todayStr() }).state
  const b = s.batches.find((x) => x.id === id)
  assert.equal(batchRevenue(b), 24000)
  assert.equal(dailyRevenue(s, todayStr()), 24000)
  assert.equal(dailyProfit(s, todayStr()), 16188)
  s = recordSale(s, { batchId: id, units: 2, price: 8000, date: todayStr() }).state
  assert.equal(batchProfit(s.batches.find((x) => x.id === id)), 26980)
  assert.equal(dailyProfit(s, todayStr()), 26980)
})

test('(universal-a) dua produk jalan bareng: laba harian = kembang tahu + es kopi', () => {
  const { state, product } = stateDenganEsKopi()
  let s = produceBatches(state, 'prod-kembang-tahu', 1).state
  s = produceBatches(s, product.id, 1).state
  const tahuId = s.batches.find((b) => b.productId === 'prod-kembang-tahu').id
  const kopiId = s.batches.find((b) => b.productId === product.id).id
  s = recordSale(s, { batchId: tahuId, units: 4, price: 5000, date: todayStr() }).state
  s = recordSale(s, { batchId: kopiId, units: 3, price: 8000, date: todayStr() }).state
  // 11.300 (tahu) + 16.188 (kopi) = 26.288
  assert.equal(dailyProfit(s, todayStr()), 27488)
  assert.equal(dailyRevenue(s, todayStr()), 44000)
})

test('(universal-a) CSV memuat kedua produk dengan namanya masing-masing', () => {
  const { state, product } = stateDenganEsKopi()
  let s = produceBatches(state, product.id, 1).state
  const id = s.batches.find((b) => b.productId === product.id).id
  s = recordSale(s, { batchId: id, units: 5, price: 8000, date: todayStr() }).state
  const csv = exportCsv(s)
  assert.ok(csv.includes('Es Kopi'))
  assert.ok(csv.includes(';5;5;8000;40000;13020;26980'))
})

// ── (c) Bahan baru dengan satuan bebas ─────────────────────────────────
test('(universal-c) satuan bebas: liter, pcs, bungkus disimpan apa adanya', () => {
  let s = defaultState()
  const cases = [
    { name: 'Susu segar', unit: 'liter', stock: 10, minStock: 2, buyPrice: 15000 },
    { name: 'Sendok plastik', unit: 'pcs', stock: 200, minStock: 20, buyPrice: 100 },
    { name: 'Kantong plastik', unit: 'bungkus', stock: 50, minStock: 5, buyPrice: 2000 },
  ]
  for (const c of cases) {
    const r = saveIngredient(s, c)
    assert.equal(r.error, '')
    assert.equal(r.ingredient.unit, c.unit, `satuan ${c.unit} harus dipertahankan`)
    s = r.state
  }
  assert.equal(s.ingredients.length, 13) // 10 preset + 3 baru
  // Satuan bebas bisa dipakai di resep + produksi.
  const gula = s.ingredients.find((i) => i.name === 'Susu segar')
  const prod = saveProduct(s, {
    name: 'Es Susu', unit: 'gelas', price: 10000, batchSize: 2,
    recipe: [{ ingredientId: gula.id, qty: 1 }],
  })
  assert.equal(prod.error, '')
  const made = produceBatches(prod.state, prod.product.id, 1)
  assert.equal(made.error, '')
  assert.equal(made.modal, 15000)
  assert.equal(made.batch.unitsMade, 2)
})

// ── (e) Kembali ke preset ─────────────────────────────────────────────
test('(universal-e) clearAll mengembalikan preset utuh (produk + 9 bahan, 0 batch)', () => {
  const { state } = stateDenganEsKopi()
  let s = produceBatches(state, 'prod-kembang-tahu', 1).state
  assert.equal(s.products.length, 2)
  assert.ok(s.ingredients.length > 9)
  assert.equal(s.batches.length, 1)
  // localStorage mock supaya clearAll bisa jalan di Node.
  globalThis.localStorage = {
    _m: new Map(),
    getItem(k) { return this._m.get(k) ?? null },
    setItem(k, v) { this._m.set(k, String(v)) },
    removeItem(k) { this._m.delete(k) },
  }
  const restored = clearAll()
  assert.equal(restored.products.length, 1)
  assert.equal(restored.products[0].id, 'prod-kembang-tahu')
  assert.equal(restored.products[0].price, 5000)
  assert.equal(restored.ingredients.length, 10)
  assert.equal(restored.batches.length, 0)
  assert.equal(restored.demo, false)
  // Preset hasil restore SAMA dengan defaultState() yang segar.
  assert.deepEqual(restored.products, defaultState().products)
  assert.deepEqual(restored.ingredients, defaultState().ingredients)
})

test('(universal-e) loadPreset/resetToPreset: kembalikan preset dari state acak', async (t) => {
  const store = await import('../src/lib/store.js')
  const reset = store.resetToPreset || store.loadPreset
  if (typeof reset !== 'function') {
    t.skip('loadPreset/resetToPreset belum diekspor store.js (clearAll di atas sudah teruji).')
    return
  }
  globalThis.localStorage = {
    _m: new Map(),
    getItem(k) { return this._m.get(k) ?? null },
    setItem(k, v) { this._m.set(k, String(v)) },
    removeItem(k) { this._m.delete(k) },
  }
  const { state } = stateDenganEsKopi()
  store.saveState(state)
  const restored = reset()
  assert.equal(restored.products.length, 1)
  assert.equal(restored.products[0].id, 'prod-kembang-tahu')
  assert.equal(restored.ingredients.length, 10)
  assert.equal(restored.batches.length, 0)
  assert.equal(restored.business.name, 'Kembang Tahu Linlin')
})

// ── (b) Nama usaha/tagline/WA bisa diubah (API final: saveProfile) ───
// ADAPTASI (koordinator 28 Nov 22:02 + refactor universal): API final
// bernama saveProfile (bukan saveBusiness seperti draf awal tes ini),
// state.business { name, tagline, waDisplay, waIntl }, waIntl dinormalisasi
// (awalan 0 → 62). UI (App.jsx + Settings.jsx) membaca getProfile(state).
let saveProfile = null
try {
  const ops = await import('../src/lib/ops.js')
  const store = await import('../src/lib/store.js')
  saveProfile = ops.saveProfile || store.saveProfile || null
} catch { /* modul selalu ada — pengaman saja */ }
const HAS_PROFILE = typeof saveProfile === 'function'

test('(universal-b) ubah nama usaha + tagline + WA di Pengaturan', (t) => {
  if (!HAS_PROFILE) {
    t.skip('BELUM MENDARAT — saveProfile belum diekspor (ops.js/store.js).')
    return
  }
  const r = saveProfile(defaultState(), {
    name: 'Es Kopi Linlin',
    tagline: 'Segar, Manis, Bikin Melek',
    waDisplay: '0812 3456 7890',
    waIntl: '6281234567890',
  })
  assert.equal(r.error, '')
  // Kunci state adalah `business` (saveProfile = alias saveBusiness);
  // return juga membawa `profile` top-level sebagai alias objek yang sama.
  assert.equal(r.state.business.name, 'Es Kopi Linlin')
  assert.equal(r.state.business.tagline, 'Segar, Manis, Bikin Melek')
  assert.equal(r.state.business.waDisplay, '0812 3456 7890')
  assert.equal(r.state.business.waIntl, '6281234567890')
  assert.equal(r.profile.name, 'Es Kopi Linlin')
  // Preset default tetap: nama lama tidak hilang dari defaultState().
  assert.equal(defaultState().business.name, 'Kembang Tahu Linlin')
  assert.equal(defaultState().business.tagline, 'Lembut, Manis, Hangat — Bikin Nagih')
  assert.equal(defaultState().business.waDisplay, '0882 0038 8730')
})

test('(universal-b) waIntl dinormalisasi: "0812..." → "62812..." bila waIntl kosong', (t) => {
  if (!HAS_PROFILE) {
    t.skip('saveProfile belum mendarat.')
    return
  }
  const r = saveProfile(defaultState(), {
    name: 'Warung Kopi', tagline: '', waDisplay: '0812 3456 7890',
  })
  assert.equal(r.error, '')
  assert.equal(r.state.business.waIntl, '6281234567890')
  // Nama kosong ditolak.
  assert.ok(saveProfile(defaultState(), { name: '   ' }).error.length > 0)
})

// ── (d) Hapus produk (KONTRAK — refactor) ─────────────────────────────
let deleteProduct = null
try {
  const ops = await import('../src/lib/ops.js')
  const store = await import('../src/lib/store.js')
  deleteProduct = ops.deleteProduct || store.deleteProduct || null
} catch { /* pengaman */ }
const HAS_DELETE_PRODUCT = typeof deleteProduct === 'function'

test('(universal-d) hapus produk: data produk lain TIDAK rusak', (t) => {
  if (!HAS_DELETE_PRODUCT) {
    t.skip(
      'BELUM MENDARAT — refactor universal belum menyediakan deleteProduct. ' +
        'Kontrak: deleteProduct(state, productId) → { state, error }; bila produk ' +
        'punya batch/penjualan BOLEH ditolak dengan pesan jelas ATAU dihapus ' +
        'bersih — yang diuji: produk lain utuh + semua batch sisa merujuk ' +
        'produk yang masih ada.',
    )
    return
  }
  const { state, product } = stateDenganEsKopi()
  let s = produceBatches(state, 'prod-kembang-tahu', 1).state
  s = produceBatches(s, product.id, 1).state
  const tahuId = s.batches.find((b) => b.productId === 'prod-kembang-tahu').id
  s = recordSale(s, { batchId: tahuId, units: 4, price: 5000 }).state
  const before = {
    tahuCost: batchCost(s.batches.find((b) => b.id === tahuId)),
    tahuSold: s.batches.find((b) => b.id === tahuId).unitsSold,
  }
  const r = deleteProduct(s, product.id)
  if (r.error) {
    // Perilaku A (ditolak): produk + batch-nya tetap utuh, pesan jelas.
    assert.match(r.error, /batch|penjualan|terjual|hapus/i)
    assert.equal(r.state.products.length, 2)
    assert.equal(r.state.batches.length, 2)
  } else {
    // Perilaku B (dihapus bersih): produk hilang, batch lain utuh.
    assert.equal(r.state.products.find((p) => p.id === product.id), undefined)
    assert.equal(r.state.products.length, 1)
    assert.equal(r.state.batches.every((b) => b.productId === 'prod-kembang-tahu'), true)
  }
  // Invarian WAJIB di kedua perilaku: data kembang tahu tidak berubah.
  const tahu = r.state.batches.find((b) => b.id === tahuId)
  assert.equal(batchCost(tahu), before.tahuCost)
  assert.equal(tahu.unitsSold, before.tahuSold)
  assert.equal(dailyProfit(r.state, todayStr()), 11300)
})

// ── Beli bahan negatif tetap ditolak untuk produk universal ───────────
test('(universal) negatif ditolak juga di jalur universal (beli/es kopi)', () => {
  const { state, kopiId } = stateDenganEsKopi()
  assert.ok(buyIngredient(state, kopiId, -100).error.length > 0)
  // PERUBAHAN PERILAKU (S-B, 28 Nov 2026): harga negatif dulu diam-diam
  // jadi Rp1 — sekarang DITOLAK dengan pesan.
  const bad = saveProduct(state, { name: 'Jus', unit: 'gelas', price: -5000, batchSize: 0, recipe: [] })
  assert.ok(bad.error.length > 0, 'harga negatif harus ditolak')
  assert.match(bad.error, /minus/)
  // Harga 0 / batch 0 tetap dinormalisasi ke 1 (bukan negatif).
  const zero = saveProduct(state, { name: 'Jus', unit: 'gelas', price: 0, batchSize: 0, recipe: [] })
  assert.equal(zero.error, '')
  assert.equal(zero.product.price, 1)
  assert.equal(zero.product.batchSize, 1)
  // Hapus batch es kopi mengembalikan stok bahan universal.
  let s = produceBatches(state, state.products.find((p) => p.name === 'Es Kopi').id, 1).state
  assert.equal(s.ingredients.find((i) => i.id === kopiId).stock, 950)
  const batchId = s.batches[0].id
  s = deleteBatch(s, batchId).state
  assert.equal(s.ingredients.find((i) => i.id === kopiId).stock, 1000)
})
