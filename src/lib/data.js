// ── JualanKu v2 — data bawaan + demo ─────────────────────────────────
// APLIKASI UNIVERSAL: file ini hanya berisi PRESET DEFAULT (data), bukan
// logika. Preset default = usaha bos, "Kembang Tahu Linlin".
// Semua nama produk/bahan, harga, dan resep di bawah ini BISA DIUBAH
// pengguna lewat Pengaturan — logika di src/lib + src/components TIDAK
// boleh meng-hardcode nama apa pun dari preset ini.
//
// Preset: merek "Kembang Tahu Linlin" — "Lembut, Manis, Hangat — Bikin Nagih".
// Harga jual Rp5.000/cup. Pesan via WA 0882 0038 8730.
// Resep 10 cup, 9 bahan — kedelai dibeli mentah lalu dibuat jadi susu
// kedelai sendiri (bukan bahan susu kemasan).
//
// Modal satu batch 10 cup (hitung tangan):
//   Kedelai    250 g    × Rp24,4/g   = Rp6.100
//   GDL        4 g      × Rp350/g    = Rp1.400
//   Maizena    3 sdm    × Rp167/sdm  = Rp501
//   Gula merah 150 g    × Rp25/g     = Rp3.750
//   Gula pasir 5 sdm    × Rp260/sdm  = Rp1.300
//   Jahe       150 g    × Rp28/g     = Rp4.200
//   Daun pandan 2 lbr   × Rp250/lbr  = Rp500
//   Gas        1 batch  × Rp2.000    = Rp2.000
//   Cup PP     10 cup   × Rp500/cup  = Rp5.000
//   TOTAL = Rp24.751 → hasil 10×Rp5.000 = Rp50.000 → laba Rp25.249.
//
// Teknik (preset): rendam 6–8 jam, blender, saring, rebus, tuang 1–2 menit
// setelah mendidih (~85°C, JANGAN 10 menit), diamkan 30 menit, per cup
// 200 ml tahu + 100 ml kuah.
//
// State default KOSONG (laba Rp0). Demo HANYA lewat tombol di Pengaturan.
//
// ── Skema generik ────────────────────────────────────────────────────
// profile: { name, tagline, waDisplay, waIntl } — profil usaha
//   (disimpan di state sebagai `business`).
//   + receiptTemplate (B3, string kosong = template bawaan), autoWaAfterSale
//   (W7, default true = buka WA otomatis berisi struk setelah jualan).
// products[]: { id, name, unit, price, batchSize, technique, recipe[],
//   potongStokSaatJualan? (W3, default false), warnHppPct?/critHppPct?
//   (B4, null = default global 70%/80%), stock?, buyPrice? (resale) }.
// products[]: { id, name, unit, price, batchSize, technique, recipe[] }.
// recipe[]: { ingredientId, qty, mode } — mode 'perBatch' (qty = per 1
//   batch penuh) atau 'perUnit' (qty = per 1 unit jual).
// ingredients[]: { id, name, unit, stock, minStock, buyPrice,
//   langkahTimbang? } — langkahTimbang = kelipatan timbang minimal
//   (mis. GDL 4 g); default 1 bila tidak diisi.

import { scaleRecipe, todayStr } from './calc.js'

export const BRAND = 'Kembang Tahu Linlin'
export const TAGLINE = 'Lembut, Manis, Hangat — Bikin Nagih'
export const WA_NUMBER_DISPLAY = '0882 0038 8730'
export const WA_NUMBER_INTL = '6288200388730'
export const SELL_PRICE = 5000
export const CUP_PRICE = 7000
/** Dua kemasan dari batch yang sama (11 Des 2026): kemasan dipilih saat
 *  pembeli datang; stok + modal kemasan dipotong tiap penjualan.
 *  Harga kemasan bisa diubah di Pengaturan → Produk. */
export const PRESET_PACKAGINGS = [
  { id: 'plastik', name: 'Plastik', price: SELL_PRICE, ingredientId: 'ing-plastik' },
  { id: 'cup', name: 'Cup', price: CUP_PRICE, ingredientId: 'ing-cup' },
]

/** Profil usaha preset (dipakai sebagai business default di state). */
export const PRESET_BUSINESS = {
  name: BRAND,
  tagline: TAGLINE,
  waDisplay: WA_NUMBER_DISPLAY,
  waIntl: WA_NUMBER_INTL,
  receiptTemplate: '',
  autoWaAfterSale: true,
  danaNumber: '', // Nomor DANA usaha — diisi bos sendiri di Pengaturan.
}
/** Alias lama (kompatibilitas): profil usaha = business. */
export const PRESET_PROFILE = PRESET_BUSINESS

/** Template struk bawaan (B3). Placeholder yang didukung:
 *  {nama} = nama usaha, {tagline} = tagline, {tanggal} = tanggal struk,
 *  {item} = baris item (satu per baris), {total} = total (sudah "Rp…"),
 *  {bon} = "Status: BON (belum dibayar)" bila bon, kosong bila bukan.
 *  Tambahan (opsional): {bayar} = "Bayar (tunai): Rp…" bila ada,
 *  {kembali} = "Kembali: Rp…" bila ada, {wa} = "WA: …" bila nomor WA diisi.
 *  TIDAK ada watermark/nama aplikasi di struk — hanya nama usaha. */
export const RECEIPT_TEMPLATE_DEFAULT =
  '{nama}\n{tagline}\nStruk penjualan — {tanggal}\n------------------------------\n{item}\n------------------------------\nTotal: {total}\n{bayar}{kembali}{bon}{wa}Terima kasih sudah jajan!'

/** Isi template struk dengan data penjualan (B3). Template kosong /
 *  tidak diisi → pakai template bawaan. Placeholder tak dikenal
 *  dibiarkan apa adanya supaya pengguna sadar ada salah ketik. */
export function formatReceiptText(template, { nama = '', tagline = '', tanggal = '', item = '', total = '', bon = '', bayar = '', kembali = '', wa = '' } = {}) {
  const tpl = String(template || '').trim() ? String(template) : RECEIPT_TEMPLATE_DEFAULT
  return tpl
    .replaceAll('{nama}', String(nama))
    .replaceAll('{tagline}', String(tagline))
    .replaceAll('{tanggal}', String(tanggal))
    .replaceAll('{item}', String(item))
    .replaceAll('{total}', String(total))
    .replaceAll('{bon}', bon ? 'Status: BON (belum dibayar)\n' : '')
    .replaceAll('{bayar}', bayar ? `${bayar}\n` : '')
    .replaceAll('{kembali}', kembali ? `${kembali}\n` : '')
    .replaceAll('{wa}', wa ? `WA: ${wa}\n` : '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export const TEKNIK_KEMBANG_TAHU =
  '1) Rendam kedelai 6–8 jam, buang air rendaman, kupas kulit arinya. ' +
  '2) Blender 2 batch (tiap batch 125 g kedelai + 1.200 ml air, jar efektif 1,5 L), saring pakai kain sampai dapat ~2 L susu kedelai. ' +
  '3) Rebus susu api kecil sambil diaduk sampai mendidih, buang buih. Matikan api, tunggu 1–2 menit saja sampai tidak mendidih lagi (~85°C). JANGAN tunggu 10 menit — di bawah 70°C GDL tidak bekerja. ' +
  '4) Sementara itu larutkan GDL + maizena + 3 sdm air di mangkok kecil sampai benar-benar larut. ' +
  '5) Tuang larutan GDL ke dasar mangkok besar, lalu tuang susu dari ketinggian 30–40 cm supaya tercampur sendiri. ' +
  '6) JANGAN diaduk dan JANGAN digoyang setelah susu masuk. Diamkan 30 menit sampai mengeras. ' +
  '7) Kuah jahe: rebus gula merah, gula pasir, jahe, pandan + 1.300 ml air sampai mendidih, saring. Sajikan 200 ml tahu + 100 ml kuah per cup 300 ml. ' +
  'Catatan GDL: standar umum 2,5–3,5 g per liter susu; resep ini pakai 2 g per liter — varian yang lebih lembut untuk kembang tahu. ' +
  'Kemasan: plastik Rp5.000 / cup Rp7.000 — kuah jahe DIPISAH plastik kecil sendiri (jangan dicampur, kembang tahu gampang hancur dan cepat dingin). ' +
  'Kuah jahe tetap panas ±4 jam: pakai termos vacuum asli khusus kuah jahe, panaskan termos dulu dengan air mendidih 5–10 menit lalu buang, tuang kuah yang masih mendidih sampai penuh, jangan sering dibuka, jaga di atas 60°C.'

// Resep preset: qty perBatch = per 1 batch (10 cup); qty perUnit = per 1 cup.
// Cup PP: 1 per cup (perUnit) — sama hasilnya dengan 10 per batch.
export const RECIPE_10_CUP = [
  { ingredientId: 'ing-kedelai', qty: 250, mode: 'perBatch' },
  { ingredientId: 'ing-gdl', qty: 4, mode: 'perBatch' },
  { ingredientId: 'ing-maizena', qty: 3, mode: 'perBatch' },
  { ingredientId: 'ing-gula-merah', qty: 150, mode: 'perBatch' },
  { ingredientId: 'ing-gula-pasir', qty: 5, mode: 'perBatch' },
  { ingredientId: 'ing-jahe', qty: 150, mode: 'perBatch' },
  { ingredientId: 'ing-pandan', qty: 2, mode: 'perBatch' },
  { ingredientId: 'ing-gas', qty: 1, mode: 'perBatch' },
  // Kemasan (plastik/cup) BUKAN bahan resep — dipilih saat penjualan,
  // stok + modalnya dipotong per penjualan (lihat packagings produk).
]

export const STARTER_INGREDIENTS = [
  { id: 'ing-kedelai', name: 'Kedelai', unit: 'gram', stock: 1000, minStock: 250, buyPrice: 24.4 },
  // GDL ditimbang kelipatan 4 g (langkahTimbang) — digeneralisasi di calc.js.
  { id: 'ing-gdl', name: 'GDL', unit: 'gram', stock: 40, minStock: 4, buyPrice: 350, langkahTimbang: 4 },
  { id: 'ing-maizena', name: 'Maizena', unit: 'sdm', stock: 24, minStock: 3, buyPrice: 167 },
  { id: 'ing-gula-merah', name: 'Gula merah', unit: 'gram', stock: 600, minStock: 150, buyPrice: 25 },
  { id: 'ing-gula-pasir', name: 'Gula pasir', unit: 'sdm', stock: 40, minStock: 5, buyPrice: 260 },
  { id: 'ing-jahe', name: 'Jahe', unit: 'gram', stock: 600, minStock: 150, buyPrice: 28 },
  { id: 'ing-pandan', name: 'Daun pandan', unit: 'lembar', stock: 8, minStock: 2, buyPrice: 250 },
  { id: 'ing-gas', name: 'Gas', unit: 'batch', stock: 8, minStock: 1, buyPrice: 2000 },
  { id: 'ing-cup', name: 'Cup PP 300 ml', unit: 'cup', stock: 40, minStock: 10, buyPrice: 500 },
  { id: 'ing-plastik', name: 'Plastik kemasan', unit: 'set', stock: 40, minStock: 10, buyPrice: 200 },
]

function baseState() {
  return {
    demo: false,
    chat: [], // Riwayat chat Agen (lokal). Bukan data jualan.
    business: { ...PRESET_BUSINESS },
    products: [
      {
        id: 'prod-kembang-tahu',
        name: 'Kembang Tahu',
        unit: 'cup',
        price: SELL_PRICE,
        batchSize: 10,
        technique: TEKNIK_KEMBANG_TAHU,
        recipe: RECIPE_10_CUP.map((r) => ({ ...r })),
        packagings: PRESET_PACKAGINGS.map((p) => ({ ...p })),
      },
    ],
    ingredients: STARTER_INGREDIENTS.map((i) => ({ ...i })),
    batches: [],
    directSales: [], // Penjualan produk jual-langsung (tanpa batch).
    dayCloses: [], // Riwayat tutup hari { date, cashCounted, cashExpected, diff, revenue, profit }.
  }
}

/** State AWAL: KOSONG — tanpa batch, tanpa penjualan, laba Rp0. */
export function defaultState() {
  return baseState()
}

export function emptyState() {
  return baseState()
}

/** State preset = state awal (dipakai tombol "Kembalikan ke preset"). */
export function presetState() {
  return baseState()
}

/**
 * Data demo — HANYA lewat tombol "Muat data demo" di Pengaturan.
 * Dua batch 10 cup: kemarin laku 10, 2 hari lalu laku 6, Rp5.000/cup.
 * Laba 7 hari demo = 25.249 + 15.149 = Rp40.398; hasil Rp80.000; 16 cup.
 * Stok demo = stok awal − pemakaian kedua batch demo.
 * Batch demo membawa snapshot harga beli + tanggal penjualan supaya
 * angkanya tidak berubah kalau harga beli di Stok diedit sesudahnya.
 */
export function demoState() {
  const s = baseState()
  s.demo = true
  s.ingredients = [
    { id: 'ing-kedelai', name: 'Kedelai', unit: 'gram', stock: 500, minStock: 250, buyPrice: 24.4 },
    { id: 'ing-gdl', name: 'GDL', unit: 'gram', stock: 32, minStock: 4, buyPrice: 350, langkahTimbang: 4 },
    { id: 'ing-maizena', name: 'Maizena', unit: 'sdm', stock: 18, minStock: 3, buyPrice: 167 },
    { id: 'ing-gula-merah', name: 'Gula merah', unit: 'gram', stock: 300, minStock: 150, buyPrice: 25 },
    { id: 'ing-gula-pasir', name: 'Gula pasir', unit: 'sdm', stock: 30, minStock: 5, buyPrice: 260 },
    { id: 'ing-jahe', name: 'Jahe', unit: 'gram', stock: 300, minStock: 150, buyPrice: 28 },
    { id: 'ing-pandan', name: 'Daun pandan', unit: 'lembar', stock: 4, minStock: 2, buyPrice: 250 },
    { id: 'ing-gas', name: 'Gas', unit: 'batch', stock: 6, minStock: 1, buyPrice: 2000 },
    { id: 'ing-cup', name: 'Cup PP 300 ml', unit: 'cup', stock: 40, minStock: 10, buyPrice: 500 },
    { id: 'ing-plastik', name: 'Plastik kemasan', unit: 'set', stock: 24, minStock: 10, buyPrice: 200 },
  ]
  // Takaran per 1 batch penuh (skala resep: perUnit ikut jumlah unit).
  const snap = scaleRecipe(RECIPE_10_CUP, 10, 10).usage.map((r) => ({
    ingredientId: r.ingredientId,
    qty: r.qty,
    buyPrice: STARTER_INGREDIENTS.find((i) => i.id === r.ingredientId).buyPrice,
  }))
  s.batches = [
    {
      id: 'batch-demo-1',
      productId: 'prod-kembang-tahu',
      date: todayStr(-1),
      usage: snap.map((u) => ({ ...u })),
      unitsMade: 10,
      unitsSold: 10,
      price: SELL_PRICE,
      sales: [{ units: 10, price: SELL_PRICE, date: todayStr(-1), packaging: 'plastik', packagingName: 'Plastik', packagingCost: 200 }],
    },
    {
      id: 'batch-demo-2',
      productId: 'prod-kembang-tahu',
      date: todayStr(-2),
      usage: snap.map((u) => ({ ...u })),
      unitsMade: 10,
      unitsSold: 6,
      price: SELL_PRICE,
      sales: [{ units: 6, price: SELL_PRICE, date: todayStr(-2), packaging: 'plastik', packagingName: 'Plastik', packagingCost: 200 }],
    },
  ]
  return s
}

/** Profil usaha dari state (fallback ke preset bila state lama belum punya).
 *  State lama yang menyimpan `profile` (bukan `business`) tetap dibaca. */
export function getBusiness(state) {
  const b = state?.business || state?.profile
  if (b && typeof b.name === 'string' && b.name.trim()) return b
  return { ...PRESET_BUSINESS }
}
/** Alias: profil usaha = business. */
export const getProfile = getBusiness

/** Link WhatsApp dengan pesan siap kirim. waIntl WAJIB diisi pemanggil
 *  (dari business.waIntl di state). Bila waIntl KOSONG, kembalikan ''
 *  (string kosong) — JANGAN fallback diam-diam ke nomor preset: UI
 *  wajib menonaktifkan tombol WA / menampilkan peringatan bila
 *  hasilnya kosong, supaya pesan tidak terkirim ke nomor orang lain. */
export function waLink(text, waIntl = '') {
  const num = String(waIntl || '').replace(/\D/g, '')
  if (!num) return ''
  return `https://wa.me/${num}?text=${encodeURIComponent(text || '')}`
}
