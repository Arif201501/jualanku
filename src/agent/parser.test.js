// ── JualanKu v2 — Tes parser Agen (node:test, zero-dependency) ────────
// Jalankan: node --test src/agent/parser.test.js
// Programer 2 menjalankan semua test; file ini harus lolos mandiri.
//
// UNIVERSAL: parser menerima katalog dari state (buildCatalog) — semua
// tes memakai katalog yang dibangun dari state nyata (defaultState =
// preset kembang tahu) + satu katalog toko lain (es kopi) sebagai bukti
// parser tidak menghafal nama kembang tahu.

import test from 'node:test'
import assert from 'node:assert/strict'
import { buildCatalog, parseMessage } from './parser.js'
import { defaultState } from '../lib/data.js'

const catalog = buildCatalog(defaultState())

// Katalog toko lain — bukti parser universal (bukan hafalan kembang tahu).
const kopiCatalog = buildCatalog({
  products: [
    { id: 'prod-es-kopi', name: 'Es Kopi', unit: 'gelas', price: 8000, batchSize: 20, recipe: [] },
    { id: 'prod-es-teh', name: 'Es Teh', unit: 'gelas', price: 5000, batchSize: 20, recipe: [] },
  ],
  ingredients: [
    { id: 'ing-kopi', name: 'Kopi', unit: 'gram' },
    { id: 'ing-gula', name: 'Gula', unit: 'gram' },
    { id: 'ing-es', name: 'Es Batu', unit: 'kg' },
    { id: 'ing-susu', name: 'Susu', unit: 'liter' },
  ],
})

function one(text, cat = catalog) {
  return parseMessage(text, cat)
}

// ── 1. Kasus paham — preset kembang tahu (≥10) ────────────────────────
test('paham: jual 4 cup', () => {
  const { entries, unknowns } = one('Jual 4 cup')
  assert.equal(unknowns.length, 0)
  assert.equal(entries[0].kind, 'sale')
  assert.equal(entries[0].units, 4)
  assert.equal(entries[0].productId, 'prod-kembang-tahu')
})

test('paham: jual 4 (tanpa kata cup)', () => {
  const { entries } = one('jual 4')
  assert.equal(entries[0].kind, 'sale')
  assert.equal(entries[0].units, 4)
})

test('paham: jual 4 cup ya (pengisi diabaikan)', () => {
  const { entries } = one('jual 4 cup ya')
  assert.equal(entries[0].kind, 'sale')
  assert.equal(entries[0].units, 4)
})

test('paham: laku 5 cup (kata kerja lain)', () => {
  const { entries } = one('laku 5 cup')
  assert.equal(entries[0].kind, 'sale')
  assert.equal(entries[0].units, 5)
})

test('paham: beli kedelai 1 kg 25 ribu', () => {
  const { entries } = one('Beli kedelai 1 kg 25 ribu')
  assert.equal(entries[0].kind, 'purchase')
  assert.equal(entries[0].ingredientId, 'ing-kedelai')
  assert.equal(entries[0].qty, 1000)
  assert.equal(entries[0].unit, 'gram')
  assert.equal(entries[0].money, 25000)
})

test('paham: beli gula merah 2 kg (tanpa uang)', () => {
  const { entries } = one('Beli gula merah 2 kg')
  assert.equal(entries[0].kind, 'purchase')
  assert.equal(entries[0].ingredientId, 'ing-gula-merah')
  assert.equal(entries[0].qty, 2000)
  assert.equal(entries[0].money, null)
})

test('paham: produksi 1 batch', () => {
  const { entries } = one('Produksi 1 batch')
  assert.equal(entries[0].kind, 'produce')
  assert.equal(entries[0].batches, 1)
})

test('paham: masak 2 batch', () => {
  const { entries } = one('masak 2 batch')
  assert.equal(entries[0].kind, 'produce')
  assert.equal(entries[0].batches, 2)
})

test('paham: produksi 10 cup = 1 batch (batchSize dari produk)', () => {
  const { entries } = one('produksi 10 cup')
  assert.equal(entries[0].kind, 'produce')
  assert.equal(entries[0].batches, 1)
})

test('paham: laba hari ini berapa?', () => {
  const { entries } = one('Laba hari ini berapa?')
  assert.equal(entries[0].kind, 'profit_today')
})

test('paham: kedelai sisa berapa?', () => {
  const { entries } = one('Kedelai sisa berapa?')
  assert.equal(entries[0].kind, 'stock')
  assert.equal(entries[0].ingredientId, 'ing-kedelai')
})

test('paham: kedelai sisa brp (slang)', () => {
  const { entries } = one('kedelai sisa brp?')
  assert.equal(entries[0].kind, 'stock')
  assert.equal(entries[0].ingredientId, 'ing-kedelai')
})

test('paham: stok habis apa saja?', () => {
  const { entries } = one('Stok habis apa saja?')
  assert.equal(entries[0].kind, 'stock_low')
})

test('paham: stok menipis apa saja?', () => {
  const { entries } = one('stok menipis apa saja?')
  assert.equal(entries[0].kind, 'stock_low')
})

test('paham: hapus penjualan terakhir', () => {
  const { entries } = one('Hapus penjualan terakhir')
  assert.equal(entries[0].kind, 'delete_last_sale')
})

test('paham: bantuan / contoh', () => {
  assert.equal(one('bantuan').entries[0].kind, 'help')
  assert.equal(one('contoh').entries[0].kind, 'help')
})

test('paham: ringkasan hari ini', () => {
  const { entries } = one('ringkasan hari ini')
  assert.equal(entries[0].kind, 'summary_today')
})

test('paham: laba minggu ini berapa?', () => {
  const { entries } = one('laba minggu ini berapa?')
  assert.equal(entries[0].kind, 'profit_week')
})

// ── 1b. Rujukan waktu relatif (CELAH-1) ───────────────────────────────
test('paham: laba kemarin berapa? → profit_yesterday (bukan profit_today)', () => {
  const { entries } = one('Laba kemarin berapa?')
  assert.equal(entries[0].kind, 'profit_yesterday')
})

test('paham: omzet kemarin berapa? → profit_yesterday', () => {
  const { entries } = one('omzet kemarin berapa?')
  assert.equal(entries[0].kind, 'profit_yesterday')
})

test('paham: kemarin laku berapa? → profit_yesterday', () => {
  const { entries } = one('kemarin laku berapa?')
  assert.equal(entries[0].kind, 'profit_yesterday')
})

test('paham: laba minggu lalu berapa? → profit_last_week', () => {
  const { entries } = one('laba minggu lalu berapa?')
  assert.equal(entries[0].kind, 'profit_last_week')
})

test('paham: laba bulan ini berapa? → profit_month', () => {
  const { entries } = one('laba bulan ini berapa?')
  assert.equal(entries[0].kind, 'profit_month')
})

test('paham: laba bulan lalu berapa? → profit_last_month', () => {
  const { entries } = one('laba bulan lalu berapa?')
  assert.equal(entries[0].kind, 'profit_last_month')
})

// ── 1c. Unit siap jual produk (CELAH-2) — bukan stok bahan kemasan ─────
test('paham: cup siap jual berapa? → ready, produk default', () => {
  const { entries } = one('Cup siap jual berapa?')
  assert.equal(entries[0].kind, 'ready')
  assert.equal(entries[0].productId, 'prod-kembang-tahu')
})

test('paham: kembang tahu siap jual berapa? → ready produk itu', () => {
  const { entries } = one('Kembang tahu siap jual berapa?')
  assert.equal(entries[0].kind, 'ready')
  assert.equal(entries[0].productId, 'prod-kembang-tahu')
})

test('paham: berapa cup yang siap dijual? → ready', () => {
  const { entries } = one('Berapa cup yang siap dijual?')
  assert.equal(entries[0].kind, 'ready')
  assert.equal(entries[0].productId, 'prod-kembang-tahu')
})

test('tetap stok: cup pp sisa berapa? → stock bahan, bukan ready', () => {
  const { entries } = one('Cup PP sisa berapa?')
  assert.equal(entries[0].kind, 'stock')
  assert.equal(entries[0].ingredientId, 'ing-cup')
})

test('tetap stok: kedelai tersedia berapa? → stock bahan', () => {
  const { entries } = one('Kedelai tersedia berapa?')
  assert.equal(entries[0].kind, 'stock')
  assert.equal(entries[0].ingredientId, 'ing-kedelai')
})

test('universal: es kopi siap jual berapa? → ready es kopi', () => {
  const { entries } = one('Es kopi siap jual berapa?', kopiCatalog)
  assert.equal(entries[0].kind, 'ready')
  assert.equal(entries[0].productId, 'prod-es-kopi')
})

test('universal: gelas siap jual berapa? → ready produk default toko kopi', () => {
  const { entries } = one('Gelas siap jual berapa?', kopiCatalog)
  assert.equal(entries[0].kind, 'ready')
  assert.equal(entries[0].productId, 'prod-es-kopi')
})

test('paham: batch mana yang belum laku?', () => {
  const { entries } = one('batch mana yang belum laku?')
  assert.equal(entries[0].kind, 'unsold')
})

test('paham: bahan apa yang paling boros?', () => {
  const { entries } = one('bahan apa yang paling boros?')
  assert.equal(entries[0].kind, 'wasteful')
})

test('paham: dua klausa sekaligus', () => {
  const { entries, unknowns } = one('jual 4 cup, beli kedelai 1 kg')
  assert.equal(unknowns.length, 0)
  assert.equal(entries.length, 2)
  assert.equal(entries[0].kind, 'sale')
  assert.equal(entries[1].kind, 'purchase')
})

test('paham: jual empat cup (kata bilangan)', () => {
  const { entries } = one('jual empat cup')
  assert.equal(entries[0].kind, 'sale')
  assert.equal(entries[0].units, 4)
})

// ── 2. Bukti universal — toko es kopi (bukan kembang tahu) ─────────────
test('universal: jual 2 es kopi', () => {
  const { entries } = one('Jual 2 es kopi', kopiCatalog)
  assert.equal(entries[0].kind, 'sale')
  assert.equal(entries[0].units, 2)
  assert.equal(entries[0].productId, 'prod-es-kopi')
})

test('universal: beli kopi 500 gram', () => {
  const { entries } = one('Beli kopi 500 gram', kopiCatalog)
  assert.equal(entries[0].kind, 'purchase')
  assert.equal(entries[0].ingredientId, 'ing-kopi')
  assert.equal(entries[0].qty, 500)
})

test('universal: beli es batu 2 kg (satuan stok kg)', () => {
  const { entries } = one('Beli es batu 2 kg', kopiCatalog)
  assert.equal(entries[0].kind, 'purchase')
  assert.equal(entries[0].ingredientId, 'ing-es')
  assert.equal(entries[0].qty, 2)
  assert.equal(entries[0].unit, 'kg')
})

test('universal: beli susu 500 ml → 0,5 liter', () => {
  const { entries } = one('Beli susu 500 ml', kopiCatalog)
  assert.equal(entries[0].kind, 'purchase')
  assert.equal(entries[0].ingredientId, 'ing-susu')
  assert.equal(entries[0].qty, 0.5)
})

test('universal: produksi 1 batch es kopi', () => {
  const { entries } = one('Produksi 1 batch es kopi', kopiCatalog)
  assert.equal(entries[0].kind, 'produce')
  assert.equal(entries[0].batches, 1)
  assert.equal(entries[0].productId, 'prod-es-kopi')
})

test('universal: kopi sisa berapa?', () => {
  const { entries } = one('Kopi sisa berapa?', kopiCatalog)
  assert.equal(entries[0].kind, 'stock')
  assert.equal(entries[0].ingredientId, 'ing-kopi')
})

test('universal: jual 2 kopi (nama pendek produk) dan jual 2 es teh', () => {
  const a = one('Jual 2 kopi', kopiCatalog)
  assert.equal(a.entries[0].kind, 'sale')
  assert.equal(a.entries[0].productId, 'prod-es-kopi')
  const b = one('Jual 2 es teh', kopiCatalog)
  assert.equal(b.entries[0].productId, 'prod-es-teh')
})

test('universal: beli gula 1 kg tak-ambigu bila hanya ada satu gula', () => {
  const { entries } = one('Beli gula 1 kg', kopiCatalog)
  assert.equal(entries[0].kind, 'purchase')
  assert.equal(entries[0].ingredientId, 'ing-gula')
  assert.equal(entries[0].qty, 1000)
})

// ── 3. Ambigu — jangan tebak, minta klarifikasi ────────────────────────
test('ambigu: beli gula 1 kg (ada gula merah + gula pasir) → clarify', () => {
  const { entries, unknowns } = one('beli gula 1 kg')
  assert.equal(unknowns.length, 0)
  assert.equal(entries[0].kind, 'clarify')
  assert.equal(entries[0].field, 'ingredient')
  assert.deepEqual(
    entries[0].options.map((o) => o.id).sort(),
    ['ing-gula-merah', 'ing-gula-pasir'],
  )
})

test('ambigu: gula merah tetap tegas (nama lengkap menang)', () => {
  const { entries } = one('beli gula merah 1 kg')
  assert.equal(entries[0].kind, 'purchase')
  assert.equal(entries[0].ingredientId, 'ing-gula-merah')
})

// ── 4. Kasus TIDAK paham (≥5) — harus jujur "unknown", bukan mengarang ─
test('tidak paham: cuaca hari ini gimana?', () => {
  const { entries, unknowns } = one('cuaca hari ini gimana?')
  assert.equal(entries.length, 0)
  assert.equal(unknowns.length, 1)
})

test('tidak paham: berapa harga emas?', () => {
  const { entries, unknowns } = one('berapa harga emas?')
  assert.equal(entries.length, 0)
  assert.equal(unknowns.length, 1)
})

test('tidak paham: tolong buatkan puisi', () => {
  const { entries, unknowns } = one('tolong buatkan puisi')
  assert.equal(entries.length, 0)
  assert.equal(unknowns.length, 1)
})

test('tidak paham: jual (tanpa jumlah)', () => {
  const { entries, unknowns } = one('jual')
  assert.equal(entries.length, 0)
  assert.equal(unknowns.length, 1)
  assert.match(unknowns[0].reason, /jumlah/)
})

test('tidak paham: beli unicorn 2 kg (bahan tidak dikenal)', () => {
  const { entries, unknowns } = one('beli unicorn 2 kg')
  assert.equal(entries.length, 0)
  assert.equal(unknowns.length, 1)
})

test('tidak paham: beli kedelai 25 ribu (uang ada, jumlah tidak ada)', () => {
  const { entries, unknowns } = one('beli kedelai 25 ribu')
  assert.equal(entries.length, 0)
  assert.equal(unknowns.length, 1)
})

test('tidak paham: beli gula pasir 1 kg (satuan beda dimensi — tidak ditebak)', () => {
  const { entries, unknowns } = one('beli gula pasir 1 kg')
  assert.equal(entries.length, 0)
  assert.equal(unknowns.length, 1)
  assert.match(unknowns[0].reason, /tidak cocok/)
})

// ── 5. Normalisasi angka (≥5) ─────────────────────────────────────────
test('angka: 25 ribu = 25000', () => {
  const { entries } = one('beli kedelai 1 kg 25 ribu')
  assert.equal(entries[0].money, 25000)
})

test('angka: 25rb = 25000', () => {
  const { entries } = one('beli kedelai 1 kg 25rb')
  assert.equal(entries[0].money, 25000)
})

test('angka: 1,5 kg = 1500 gram', () => {
  const { entries } = one('beli kedelai 1,5 kg')
  assert.equal(entries[0].qty, 1500)
})

test('angka: setengah kilo = 500 gram', () => {
  const { entries } = one('beli kedelai setengah kilo')
  assert.equal(entries[0].qty, 500)
})

test('angka: sekilo = 1000 gram', () => {
  const { entries } = one('beli kedelai sekilo')
  assert.equal(entries[0].qty, 1000)
})

test('angka: 1 lusin cup = 12 cup', () => {
  const { entries } = one('beli cup 1 lusin')
  assert.equal(entries[0].qty, 12)
  assert.equal(entries[0].ingredientId, 'ing-cup')
})

test('angka: dua puluh cup = 20', () => {
  const { entries } = one('jual dua puluh cup')
  assert.equal(entries[0].units, 20)
})

test('angka: 1,5 juta = 1500000', () => {
  const { entries } = one('beli kedelai 10 kg 1,5 juta')
  assert.equal(entries[0].money, 1500000)
})

test('angka: 2kg menempel = 2000 gram', () => {
  const { entries } = one('beli jahe 2kg')
  assert.equal(entries[0].qty, 2000)
})

test('angka: 500 gram tetap 500', () => {
  const { entries } = one('beli jahe 500 gram')
  assert.equal(entries[0].qty, 500)
})
