// tests/packaging.test.js — dua kemasan Plastik Rp5.000 / Cup Rp7.000
// dari batch yang sama (11 Des 2026). Modal batch Rp19.751 (tanpa
// kemasan); laba plastik ±Rp2.825/porsi, cup ±Rp4.525/porsi.
import test from 'node:test'
import assert from 'node:assert/strict'
import { deleteSale, produceBatches, recordSaleFifo } from '../src/lib/ops.js'
import { dailyProfit, summaryByPackaging, todayStr } from '../src/lib/calc.js'
import { defaultState } from '../src/lib/data.js'
import { normalizeState } from '../src/lib/store.js'
import { buildCatalog, parseClause } from '../src/agent/parser.js'

function satuBatch() {
  return produceBatches(defaultState(), 'prod-kembang-tahu', 1).state
}
const stok = (s, id) => s.ingredients.find((i) => i.id === id).stock

test('kemasan: 6 plastik + 4 cup = omzet Rp58.000, laba Rp35.049, stok kemasan kepotong', () => {
  let s = satuBatch()
  s = recordSaleFifo(s, { productId: 'prod-kembang-tahu', units: 6, packagingId: 'plastik' }).state
  const r = recordSaleFifo(s, { productId: 'prod-kembang-tahu', units: 4, packagingId: 'cup' })
  assert.equal(r.error, '')
  assert.equal(r.total, 28000)
  s = r.state
  assert.equal(stok(s, 'ing-plastik'), 34)
  assert.equal(stok(s, 'ing-cup'), 36)
  assert.equal(dailyProfit(s, todayStr()), 35049)
  const byPkg = summaryByPackaging(s, todayStr(), todayStr())
  assert.equal(byPkg.find((x) => x.id === 'plastik').units, 6)
  assert.equal(byPkg.find((x) => x.id === 'cup').revenue, 28000)
})

test('kemasan: stok kemasan kurang → penjualan ditolak, tidak tercatat', () => {
  let s = satuBatch()
  s.ingredients.find((i) => i.id === 'ing-cup').stock = 2
  const r = recordSaleFifo(s, { productId: 'prod-kembang-tahu', units: 4, packagingId: 'cup' })
  assert.ok(r.error.includes('Stok kemasan Cup cuma 2'))
  assert.equal(r.state.batches[0].unitsSold, 0)
})

test('kemasan: hapus penjualan mengembalikan stok kemasan', () => {
  let s = satuBatch()
  s = recordSaleFifo(s, { productId: 'prod-kembang-tahu', units: 3, packagingId: 'cup' }).state
  assert.equal(stok(s, 'ing-cup'), 37)
  const r = deleteSale(s, s.batches[0].id, 0)
  assert.equal(r.error, '')
  assert.equal(stok(r.state, 'ing-cup'), 40)
})

test('kemasan: Agen paham "jual 4 plastik" dan "jual 2 cup"', () => {
  const catalog = buildCatalog(defaultState())
  const a = parseClause('jual 4 plastik', catalog)
  assert.equal(a.kind, 'sale')
  assert.equal(a.packagingId, 'plastik')
  assert.equal(a.packagingPrice, 5000)
  const b = parseClause('jual 2 cup', catalog)
  assert.equal(b.kind, 'sale')
  assert.equal(b.packagingId, 'cup')
  assert.equal(b.packagingPrice, 7000)
})

test('kemasan: migrasi state lama — packagings ditambah, batch lama utuh', () => {
  const old = defaultState()
  delete old.products[0].packagings
  old.products[0].recipe = [...old.products[0].recipe, { ingredientId: 'ing-cup', qty: 1, mode: 'perUnit' }]
  old.ingredients = old.ingredients.filter((i) => i.id !== 'ing-plastik')
  old.batches = [{ id: 'b-lama', productId: 'prod-kembang-tahu', date: todayStr(-1), usage: [], unitsMade: 10, unitsSold: 10, price: 5000, sales: [{ units: 10, price: 5000, date: todayStr(-1) }] }]
  const s = normalizeState(old)
  assert.deepEqual(s.products[0].packagings.map((p) => p.price), [5000, 7000])
  assert.ok(!s.products[0].recipe.some((r) => r.ingredientId === 'ing-cup'))
  assert.ok(s.ingredients.some((i) => i.id === 'ing-plastik'))
  assert.equal(s.batches[0].unitsSold, 10)
})
