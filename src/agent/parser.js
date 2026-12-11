// ── JualanKu v2 — Parser Bahasa Indonesia (DETERMINISTIK, offline) ────
// Lapis A arsitektur Agen: parser aturan + kamus, tanpa API, tanpa
// internet, tanpa dependensi. Selalu jalan — dasar yang tidak pernah mati.
//
// UNIVERSAL (keputusan bos 22:02 WIB): parser TIDAK menghafal nama
// produk/bahan apa pun ("kedelai", "cup", "kembang tahu" TIDAK ADA di
// kode ini). Semua nama dibaca dari KATALOG yang dibangun dari STATE
// (lihat buildCatalog) — preset default kembang tahu dikenali karena
// presetnya berisi produk/bahan itu, bukan karena parser menghafalnya.
// Ganti usaha jadi es kopi / gorengan → parser ikut tanpa diubah.
//
// Pola diadaptasi dari WarungKu AI (src/lib/parser.js).
//
// Aturan kejujuran: yang tidak dimengerti → kind 'unknown' + reason;
// yang ambigu (mis. "gula" padahal ada gula merah + gula pasir) → kind
// 'clarify' + pilihan, bukan tebak-tebakan. TIDAK PERNAH mengarang
// angka/stok — itu tugas engine (data nyata store).

// ── Kata bilangan ────────────────────────────────────────────────────
const ONES = {
  satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7,
  delapan: 8, sembilan: 9, sepuluh: 10, sebelas: 11,
}
const TENS = {
  dua: 20, tiga: 30, empat: 40, lima: 50,
  enam: 60, tujuh: 70, delapan: 80, sembilan: 90,
}

/** Ubah token kata bilangan ("dua puluh tiga") jadi angka. { value, used } atau null. */
function parseWordNumber(tokens, i) {
  const t = tokens[i]
  if (t === 'setengah') return { value: 0.5, used: 1 }
  if (t === 'seperempat') return { value: 0.25, used: 1 }
  if (t === 'se' || t === 'satu') return { value: 1, used: 1 }
  if (t === 'belas' || t === 'puluh') return null
  if (ONES[t] !== undefined) {
    const next = tokens[i + 1]
    if (next === 'belas') return { value: ONES[t] + 10, used: 2 }
    if (next === 'puluh') {
      const third = tokens[i + 2]
      if (third && ONES[third] !== undefined) return { value: TENS[t] + ONES[third], used: 3 }
      return { value: TENS[t], used: 2 }
    }
    return { value: ONES[t], used: 1 }
  }
  return null
}

// ── Katalog dari state ────────────────────────────────────────────────
/**
 * Bangun katalog pencocokan dari state aplikasi.
 * @param {object} state — state JualanKu ({ products[], ingredients[] })
 * @returns {{ products: Array, ingredients: Array }}
 *   Tiap item: { id, name, unit, price?, batchSize? } (apa adanya dari state).
 */
export function buildCatalog(state) {
  const products = (state?.products || []).map((p) => ({
    id: p.id, name: String(p.name || ''), unit: String(p.unit || ''),
    price: Number(p.price) || 0, batchSize: Number(p.batchSize) || 1,
    packagings: (p.packagings || []).map((pk) => ({
      id: pk.id, name: String(pk.name || pk.id), price: Number(pk.price) || 0,
    })),
  }))
  const ingredients = (state?.ingredients || []).map((i) => ({
    id: i.id, name: String(i.name || ''), unit: String(i.unit || ''),
  }))
  return { products, ingredients }
}

// Kata yang TIDAK dipakai sebagai kunci satu-kata (satuan / kode di nama).
const STOP_WORDS = new Set([
  'pp', 'ml', 'gr', 'kg', 'sdm', 'sdt', 'pcs', 'lbr', 'ltr', 'g', 'l',
  '300', '500', '250', '100', '200',
])

function nameWords(name) {
  return normalize(name)
    .split(' ')
    .filter((w) => /^[a-z]+$/.test(w) && w.length >= 2 && !STOP_WORDS.has(w))
}

/**
 * Cari item katalog dari teks.
 *  1) Nama lengkap muncul utuh ("gula merah", "es kopi") — paling kuat.
 *  2) Satu kata nama muncul ("kedelai", "pandan", "kopi").
 * @returns {{ item }} bila tepat satu, {{ ambiguous: [...] }} bila >1, {{}} bila tidak ada.
 */
export function matchCatalogItem(items, text) {
  const padded = ` ${normalize(text)} `
  const tokens = new Set(padded.trim().split(' ').filter(Boolean))
  // 1) Nama lengkap, yang terpanjang dulu.
  const byFull = [...(items || [])]
    .filter((it) => it.name && padded.includes(` ${normalize(it.name)} `))
    .sort((a, b) => b.name.length - a.name.length)
  if (byFull.length === 1) return { item: byFull[0] }
  if (byFull.length > 1) return { ambiguous: byFull }
  // 2) Satu kata.
  const byWord = (items || []).filter((it) => nameWords(it.name).some((w) => tokens.has(w)))
  if (byWord.length === 1) return { item: byWord[0] }
  if (byWord.length > 1) return { ambiguous: byWord }
  return {}
}

// ── Satuan + konversi (eksak saja — tanpa tebakan) ─────────────────────
// Dimensi: massa (gram), volume (ml), hitung (1), sendok (sdm/sdt),
// lembar, batch. Konversi hanya dalam dimensi yang sama:
//   1 kg = 1.000 g · 1 ons = 100 g · 1 liter = 1.000 ml · 1 lusin = 12.
// Beda dimensi (mis. kg → sdm) TIDAK ditebak — parser mengembalikan
// unknown dengan alasan yang jelas, supaya pengguna menulis satuannya.
const UNIT_DIM = {
  kg: ['mass', 1000], kilo: ['mass', 1000], kilogram: ['mass', 1000],
  gram: ['mass', 1], gr: ['mass', 1], g: ['mass', 1], ons: ['mass', 100],
  liter: ['vol', 1000], ltr: ['vol', 1000], l: ['vol', 1000],
  ml: ['vol', 1], mililiter: ['vol', 1],
  pcs: ['count', 1], biji: ['count', 1], buah: ['count', 1],
  cup: ['count', 1], gelas: ['count', 1], porsi: ['count', 1],
  bungkus: ['count', 1], lusin: ['count', 12],
  sdm: ['spoon', 1], sendok: ['spoon', 1],
  sdt: ['teaspoon', 1],
  lembar: ['sheet', 1], lbr: ['sheet', 1], helai: ['sheet', 1],
  batch: ['batch', 1], tabung: ['batch', 1],
}
const UNIT_WORDS = Object.keys(UNIT_DIM)

/** Dimensi + faktor satuan stok (mis. unit 'gram' → ['mass', 1]). */
function stockUnitDim(unit) {
  const u = String(unit || '').toLowerCase().trim()
  if (UNIT_DIM[u]) return UNIT_DIM[u]
  // Satuan yang tidak dikenal → anggap dimensi sendiri (hanya cocok persis).
  return [u, 1]
}

/**
 * Konversi jumlah dari satuan yang diucapkan ke satuan stok.
 * @returns {{ qty, ok: true } | { ok: false, note }}
 */
export function convertToStockUnit(stockUnit, qty, unitWord) {
  if (!unitWord) return { qty, ok: true }
  const [dim, factor] = UNIT_DIM[unitWord] || [null, 1]
  const [stockDim, stockFactor] = stockUnitDim(stockUnit)
  if (dim === null || dim !== stockDim) {
    return {
      ok: false,
      note: `satuan "${unitWord}" tidak cocok (satuan stok: ${stockUnit})`,
    }
  }
  return { qty: (qty * factor) / stockFactor, ok: true }
}

// ── Normalisasi teks ──────────────────────────────────────────────────
const SLANG = { brp: 'berapa', gmn: 'gimana', yg: 'yang', dgn: 'dengan', sdh: 'sudah', blm: 'belum' }

export function normalize(raw) {
  const s = String(raw || '')
    .toLowerCase()
    .replace(/[“”"]/g, '')
    .replace(/(\d),(\d)/g, '$1.$2') // "1,5 kg" → "1.5 kg" (koma desimal)
    .replace(/[.](?=\d{3}\b)/g, '') // "25.000" → "25000" (pemisah ribuan)
    .replace(/,/g, ' ')
    .replace(/[:;!?]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return s.split(' ').map((t) => SLANG[t] || t).join(' ')
}

function tokenize(text) {
  return normalize(text).split(' ').filter(Boolean)
}

/** Baca angka dari token ke-i: digit ("20", "2.5") atau kata ("dua puluh"). */
function readNumber(tokens, i) {
  const t = tokens[i]
  if (/^\d+(\.\d+)?$/.test(t)) return { value: parseFloat(t), used: 1 }
  return parseWordNumber(tokens, i)
}

/** Uang: "25 ribu" / "25rb" / "1,5 juta" / "rp 25000" / "25000 rupiah". */
function readMoney(text) {
  const m = text.match(/(\d+(?:\.\d+)?)\s*(ribu|rb|juta|jt)\b/)
  if (m) {
    const mult = m[2] === 'juta' || m[2] === 'jt' ? 1_000_000 : 1000
    return { money: Math.round(parseFloat(m[1]) * mult), rest: text.replace(m[0], ' ') }
  }
  const rp = text.match(/\brp\s*(\d[\d.]*)\b/) || text.match(/\b(\d[\d.]*)\s*rupiah\b/)
  if (rp) {
    return { money: Math.round(parseFloat(rp[1].replace(/\./g, ''))), rest: text.replace(rp[0], ' ') }
  }
  return { money: null, rest: text }
}

// ── Pola pertanyaan (generik — tidak menyebut produk/bahan) ───────────
const SALE_VERBS = ['jual', 'jualin', 'laku', 'terjual', 'dijual', 'jualkan']
const BUY_VERBS = ['beli', 'belanja', 'kulak', 'dibeli', 'belikan', 'borong']
const PRODUCE_VERBS = ['produksi', 'masak', 'buat', 'bikin', 'produksin']

const HELP_RE = /\b(bantuan|bantu|contoh|bisa apa|perintah apa|gimana cara|gimana pakai|panduan)\b/
const GREETING_RE = /^(halo|hai|hi|pagi|siang|sore|malam|assalamualaikum|selamat (pagi|siang|sore|malam))\b/
const DELETE_LAST_RE = /\b(hapus|batalkan|batalin|hapuskan)\b.*\b(penjualan|jualan|transaksi)\b.*\b(terakhir|tadi|barusan)\b/
const PROFIT_WEEK_RE = /\b(laba|untung|omzet|omset)\b.*\b(minggu|seminggu|7 hari|sepekan)\b|\b(minggu|seminggu|7 hari|sepekan)\b.*\b(laba|untung|omzet|omset)\b/
// Rujukan waktu relatif — dicek SEBELUM PROFIT_WEEK_RE / PROFIT_TODAY_RE
// (keduanya cocok dengan kata "laba" saja, jadi "laba kemarin" akan salah
// dijawab sebagai laba hari ini kalau tidak dicek dulu).
const PROFIT_YESTERDAY_RE = /\b(laba|untung|omzet|omset)\b.*\bkemarin\b|\bkemarin\b.*\b(laba|untung|omzet|omset)\b|\b(jualan|laku|terjual)\b.*\bkemarin\b|\bkemarin\b.*\b(laku|terjual|jualan)\b/
const PROFIT_LAST_WEEK_RE = /\b(laba|untung|omzet|omset)\b.*\b(minggu lalu|seminggu lalu|pekan lalu)\b|\b(minggu lalu|seminggu lalu|pekan lalu)\b.*\b(laba|untung|omzet|omset)\b/
const PROFIT_MONTH_RE = /\b(laba|untung|omzet|omset)\b.*\b(bulan ini|sebulan)\b|\b(bulan ini|sebulan)\b.*\b(laba|untung|omzet|omset)\b/
const PROFIT_LAST_MONTH_RE = /\b(laba|untung|omzet|omset)\b.*\b(bulan lalu)\b|\b(bulan lalu)\b.*\b(laba|untung|omzet|omset)\b/
const SUMMARY_RE = /\b(ringkasan|rekap)\b/
// Rujukan waktu relatif untuk ringkasan — dicek SEBELUM SUMMARY_RE:
// "ringkasan minggu lalu" harus jadi profit_last_week, bukan
// summary_today (S-O). Urutan: waktu relatif dulu, ringkasan umum belakangan.
const SUMMARY_TIME_KINDS = [
  [/\b(minggu lalu|seminggu lalu|pekan lalu)\b/, 'profit_last_week'],
  [/\bkemarin\b/, 'profit_yesterday'],
  [/\b(bulan lalu)\b/, 'profit_last_month'],
  [/\b(bulan ini|sebulan)\b/, 'profit_month'],
  [/\b(minggu ini|seminggu|7 hari|sepekan)\b/, 'profit_week'],
]
const PROFIT_TODAY_RE = /\b(laba|untung|omzet|omset)\b|\b(jualan|jual|laku|terjual)\b.*\bhari ini\b|\bhari ini\b.*\b(laku|terjual|jualan)\b/
const STOCK_LOW_RE = /\b(stok|bahan)\b.*\b(habis|menipis|kosong|abis)\b|\bapa (saja|sja|aja) (yang )?(habis|menipis|kosong)\b|\b(yang )?(habis|menipis)\b.*\b(apa|saja)\b/
const STOCK_ALL_RE = /^stok\b|^(lihat|cek|tampilkan|tunjukin) stok|stok semua|semua stok|daftar stok/
const WASTEFUL_RE = /\b(paling boros|boros|paling banyak (kepakai|dipakai|terpakai|habis))\b/

function unknown(raw, reason) {
  return { kind: 'unknown', raw, reason }
}

function clarify(raw, field, options) {
  return {
    kind: 'clarify',
    field,
    options: options.map((o) => ({ id: o.id, name: o.name })),
    raw,
  }
}

/** "sisa {unit}" / "{unit} sisa" / "{nama produk} sisa" / "belum laku" → tanya cup siap jual. */
function isUnsoldQuery(text, catalog) {
  if (/\b(belum laku|belum terjual|sisa jualan)\b/.test(text)) return true
  const units = new Set((catalog?.products || []).map((p) => p.unit.toLowerCase()).filter(Boolean))
  const tokens = text.split(' ')
  for (const u of units) {
    if (!u) continue
    const i = tokens.indexOf(u)
    if (i !== -1 && (tokens[i - 1] === 'sisa' || tokens[i + 1] === 'sisa')) return true
  }
  for (const p of catalog?.products || []) {
    if (p.name && text.includes(`${normalize(p.name)} sisa`)) return true
  }
  return false
}

/**
 * "X siap jual berapa?" / "siap dijual" / "X tersedia berapa?" → tanya
 * jumlah unit SIAP JUAL produk (dari batch), BUKAN stok bahan kemasan.
 * Kata "cup" di sini = satuan produk — jangan dicocokkan ke bahan
 * "Cup PP 300 ml" (itu urusan cabang tanya stok di bawah).
 * Produk disebut → produk itu; tidak disebut → produk default (pertama).
 * "tersedia" untuk bahan yang disebut NAMA LENGKAPNYA (mis. "Gula merah
 * tersedia berapa?") tetap jatuh ke tanya stok bahan — kembalikan null.
 * @returns entry { kind:'ready'|'clarify', ... } atau null (bukan query siap jual).
 */
function readyQuery(text, catalog, raw) {
  const hasReadyPhrase = /\b(siap jual|siap dijual)\b/.test(text)
  const hasTersedia = /\btersedia\b/.test(text)
  if (!hasReadyPhrase && !hasTersedia) return null
  const mProd = matchCatalogItem(catalog.products, text)
  if (mProd.ambiguous) return clarify(raw, 'product', mProd.ambiguous)
  if (mProd.item) {
    return { kind: 'ready', productId: mProd.item.id, productName: mProd.item.name, raw }
  }
  if (hasTersedia && !hasReadyPhrase) {
    const padded = ` ${text} `
    const fullIng = (catalog.ingredients || []).some(
      (i) => i.name && padded.includes(` ${normalize(i.name)} `),
    )
    if (fullIng) return null
  }
  const def = (catalog.products || [])[0]
  return { kind: 'ready', productId: def?.id || null, productName: def?.name || '', raw }
}

// ── Parser per klausa ─────────────────────────────────────────────────
/**
 * Urai satu klausa, mis. "jual 4 cup" atau "beli kedelai 1 kg 25 ribu".
 * @param {string} clause
 * @param {{ products: Array, ingredients: Array }} catalog — dari buildCatalog(state)
 * @returns entry terstruktur, atau { kind:'unknown'|'clarify', ... }
 */
export function parseClause(clause, catalog = { products: [], ingredients: [] }) {
  const text = normalize(clause)
  if (!text) return unknown(clause, 'kosong')
  const tokens = text.split(' ').filter(Boolean)

  // 0. Sapaan / bantuan / hapus penjualan terakhir / pertanyaan — cek dulu.
  if (GREETING_RE.test(text)) return { kind: 'greeting', raw: clause }
  if (HELP_RE.test(text)) return { kind: 'help', raw: clause }
  if (DELETE_LAST_RE.test(text)) return { kind: 'delete_last_sale', raw: clause }
  if (PROFIT_YESTERDAY_RE.test(text)) return { kind: 'profit_yesterday', raw: clause }
  if (PROFIT_LAST_WEEK_RE.test(text)) return { kind: 'profit_last_week', raw: clause }
  if (PROFIT_MONTH_RE.test(text)) return { kind: 'profit_month', raw: clause }
  if (PROFIT_LAST_MONTH_RE.test(text)) return { kind: 'profit_last_month', raw: clause }
  if (PROFIT_WEEK_RE.test(text)) return { kind: 'profit_week', raw: clause }
  if (SUMMARY_RE.test(text)) {
    for (const [re, kind] of SUMMARY_TIME_KINDS) {
      if (re.test(text)) return { kind, raw: clause }
    }
    return { kind: 'summary_today', raw: clause }
  }
  if (PROFIT_TODAY_RE.test(text)) return { kind: 'profit_today', raw: clause }
  if (WASTEFUL_RE.test(text)) return { kind: 'wasteful', raw: clause }
  if (isUnsoldQuery(text, catalog)) return { kind: 'unsold', raw: clause }
  const ready = readyQuery(text, catalog, clause)
  if (ready) return ready
  if (STOCK_LOW_RE.test(text)) return { kind: 'stock_low', raw: clause }
  if (STOCK_ALL_RE.test(text)) return { kind: 'stock_all', raw: clause }

  // 1. Tanya stok satu bahan: "[bahan] sisa berapa?" / "stok [bahan]"
  if (/\b(sisa|stok|tinggal|ada|berapa)\b/.test(text) && !BUY_VERBS.some((v) => tokens.includes(v))) {
    const m = matchCatalogItem(catalog.ingredients, text)
    if (m.item) {
      return { kind: 'stock', ingredientId: m.item.id, ingredientName: m.item.name, raw: clause }
    }
    if (m.ambiguous) return clarify(clause, 'ingredient', m.ambiguous)
  }

  // 2. Uang dulu ("25 ribu" dsb.) — dikeluarkan sebelum cari jumlah.
  const { money, rest } = readMoney(text)
  const toks = tokenize(rest)

  // 3. Kata kerja
  const hasVerb = (list) => toks.some((t) => list.includes(t))
  const isSale = hasVerb(SALE_VERBS)
  const isBuy = hasVerb(BUY_VERBS)
  const isProduce = hasVerb(PRODUCE_VERBS)

  // 4. Jumlah + satuan (angka pertama; "sekilo" / "2kg" / "dua puluh")
  let qty = null
  let qtyUnitWord = null
  let qtyIdx = -1
  let qtyUsed = 0
  for (let i = 0; i < toks.length; i++) {
    const seUnit = toks[i].match(/^se(kilo|kg|lusin|lembar|sdm|cup|gelas|porsi|batch|tabung|liter|pcs|bungkus)$/)
    if (seUnit) {
      qty = 1; qtyUnitWord = seUnit[1]; qtyIdx = i; qtyUsed = 1
      break
    }
    const glued = toks[i].match(/^(\d+(?:\.\d+)?)(kg|gram|gr|liter|ltr|ml|pcs|lusin|lembar|lbr|sdm|sdt|cup|gelas|porsi|batch|tabung|bungkus|ons)$/)
    if (glued) {
      qty = parseFloat(glued[1]); qtyUnitWord = glued[2]; qtyIdx = i; qtyUsed = 1
      break
    }
    const n = readNumber(toks, i)
    if (n) {
      qty = n.value; qtyIdx = i; qtyUsed = n.used
      const u = toks[i + n.used]
      if (u && UNIT_WORDS.includes(u)) qtyUnitWord = u
      break
    }
  }

  // Jumlah NOL (atau negatif) ditolak untuk SEMUA kata kerja (S-H):
  // "jual 0", "produksi 0 batch", "beli kedelai 0 kg" bukan perintah
  // yang bisa dicatat — tolak dengan pesan jelas, jangan diam-diam
  // jadi 1 batch / 0 unit / "Sudah dicatat" palsu.
  if (qty !== null && qty <= 0) {
    return unknown(clause, 'Jumlah harus lebih dari 0 — tulis jumlah yang benar (mis. "Jual 4 cup").')
  }

  // 5. Produksi: "produksi 1 batch [produk]" / "masak 10 cup" / "produksi" (= 1 batch).
  //    Ukuran batch dibaca dari produk (batchSize), bukan angka mati 10.
  if (isProduce) {
    const m = matchCatalogItem(catalog.products, text)
    if (m.ambiguous) return clarify(clause, 'product', m.ambiguous)
    const product = m.item || catalog.products[0] || null
    const batchSize = product ? product.batchSize : 1
    if (qty === null) {
      return { kind: 'produce', batches: 1, productId: product?.id || null, productName: product?.name || '', raw: clause }
    }
    if (qtyUnitWord === 'batch' || qtyUnitWord === 'tabung' || !qtyUnitWord) {
      return { kind: 'produce', batches: Math.max(1, Math.round(qty)), productId: product?.id || null, productName: product?.name || '', raw: clause }
    }
    const conv = convertToStockUnit(product?.unit || '', qty, qtyUnitWord)
    if (!conv.ok) return unknown(clause, 'jumlah produksi tidak jelas (pakai batch atau satuan produk)')
    return {
      kind: 'produce',
      batches: Math.max(1, Math.round(conv.qty / batchSize)),
      requestedUnits: conv.qty,
      productId: product?.id || null, productName: product?.name || '',
      raw: clause,
    }
  }

  // 6. Beli bahan: butuh bahan + jumlah. "beli [bahan] 1 kg 25 ribu"
  if (isBuy) {
    const m = matchCatalogItem(catalog.ingredients, text)
    if (m.ambiguous) return clarify(clause, 'ingredient', m.ambiguous)
    if (!m.item) return unknown(clause, 'bahan yang dibeli tidak dikenali')
    if (qty === null) return unknown(clause, 'jumlah beli tidak ada angkanya')
    const conv = convertToStockUnit(m.item.unit, qty, qtyUnitWord)
    if (!conv.ok) return unknown(clause, conv.note)
    return {
      kind: 'purchase',
      ingredientId: m.item.id, ingredientName: m.item.name,
      qty: conv.qty, unit: m.item.unit, money,
      raw: clause,
    }
  }

  // 7. Jual: "jual 4 [produk]" / "jual 4" / "laku 5". Harga/satuan dari produk di store;
  //    uang yang disebut dianggap TOTAL (harga/cup = total ÷ jumlah).
  if (isSale) {
    if (qty === null) return unknown(clause, 'jumlah yang dijual tidak ada angkanya')
    const m = matchCatalogItem(catalog.products, text)
    if (m.ambiguous) return clarify(clause, 'product', m.ambiguous)
    const product = m.item || catalog.products[0] || null
    if (qtyUnitWord && product) {
      const conv = convertToStockUnit(product?.unit || '', qty, qtyUnitWord)
      if (!conv.ok) return unknown(clause, `satuan "${qtyUnitWord}" tidak cocok untuk ${product?.name || 'produk ini'}`)
      qty = conv.qty
    }
    if (Math.floor(qty) <= 0) {
      return unknown(clause, 'Jumlah yang dijual harus lebih dari 0 — tulis jumlah yang benar (mis. "Jual 4 cup").')
    }
    const packaging = (product?.packagings || []).find((pk) =>
      new RegExp(`\\b${pk.name.toLowerCase()}\\b`).test(text)) || null
    return {
      kind: 'sale',
      units: Math.floor(qty), money,
      productId: product?.id || null, productName: product?.name || '',
      packagingId: packaging?.id || null, packagingName: packaging?.name || '',
      packagingPrice: packaging?.price || null,
      raw: clause,
    }
  }

  // 8. Tanpa kata kerja: tebak dari isinya.
  //    Bahan + jumlah (+ uang) → beli. Angka + satuan produk → jual.
  if (qty !== null) {
    const mIng = matchCatalogItem(catalog.ingredients, text)
    if (mIng.item) {
      const conv = convertToStockUnit(mIng.item.unit, qty, qtyUnitWord)
      if (!conv.ok) return unknown(clause, conv.note)
      return {
        kind: 'purchase',
        ingredientId: mIng.item.id, ingredientName: mIng.item.name,
        qty: conv.qty, unit: mIng.item.unit, money,
        raw: clause,
      }
    }
    if (mIng.ambiguous) return clarify(clause, 'ingredient', mIng.ambiguous)
    const mProd = matchCatalogItem(catalog.products, text)
    if (mProd.ambiguous) return clarify(clause, 'product', mProd.ambiguous)
    const product = mProd.item || catalog.products[0] || null
    if (!qtyUnitWord || !product || convertToStockUnit(product?.unit || '', qty, qtyUnitWord).ok) {
      let units = qty
      if (qtyUnitWord) units = convertToStockUnit(product?.unit || '', qty, qtyUnitWord).qty
      if (Math.floor(units) <= 0) {
        return unknown(clause, 'Jumlah yang dijual harus lebih dari 0 — tulis jumlah yang benar (mis. "Jual 4 cup").')
      }
      return {
        kind: 'sale',
        units: Math.floor(units), money,
        productId: product?.id || null, productName: product?.name || '',
        raw: clause,
      }
    }
  }

  return unknown(clause, 'perintah tidak dikenali')
}

/**
 * Urai satu pesan lengkap (bisa banyak klausa dipisah koma / "dan" / "lalu").
 * @param {string} text
 * @param {{ products: Array, ingredients: Array }} catalog — dari buildCatalog(state)
 * @returns {{ entries: Array, unknowns: Array }}
 */
export function parseMessage(text, catalog = { products: [], ingredients: [] }) {
  // Lindungi koma desimal ("1,5 kg" → "1.5 kg") SEBELUM memecah klausa
  // di koma — kalau tidak, "1,5" terbelah jadi dua klausa ("1" + "5 kg").
  // "lalu" sebagai pemisah klausa ("jual 4 lalu beli…") TIDAK boleh
  // memecah frasa waktu "minggu lalu" / "bulan lalu" / "pekan lalu" —
  // lookbehind di bawah menjaga kata itu tetap menempel pada rujukan
  // waktunya, supaya "laba minggu lalu berapa?" sampai utuh ke parser.
  const clauses = String(text || '')
    .replace(/(\d),(\d)/g, '$1.$2')
    .split(/,|\s+dan\s+|\s+terus\s+|(?<!minggu|bulan|seminggu|pekan)\s+lalu\s+|\s+kemudian\s+/i)
    .map((c) => c.trim())
    .filter(Boolean)
  const entries = []
  const unknowns = []
  for (const clause of clauses) {
    const r = parseClause(clause, catalog)
    if (r.kind === 'unknown') unknowns.push(r)
    else entries.push(r)
  }
  return { entries, unknowns }
}

// ── Contoh perintah (dibangun dari katalog — bukan hardcode) ───────────
function exampleQtyFor(unit) {
  switch (String(unit || '').toLowerCase()) {
    case 'gram': case 'gr': case 'g': return '1 kg'
    case 'kg': case 'kilo': return '2 kg'
    case 'liter': case 'ltr': case 'l': return '2 liter'
    case 'ml': return '500 ml'
    case 'sdm': return '10 sdm'
    case 'sdt': return '10 sdt'
    case 'lembar': case 'lbr': case 'helai': return '10 lembar'
    case 'cup': case 'gelas': case 'porsi': return '50'
    case 'pcs': case 'biji': case 'buah': return '12'
    case 'batch': case 'tabung': return '2'
    default: return '2'
  }
}

/** Contoh perintah yang bisa dicoba — dipakai balasan "aku belum paham". */
export function buildExamples(catalog) {
  const p = catalog?.products?.[0]
  const ing = catalog?.ingredients?.[0]
  const unit = p?.unit || 'cup'
  const out = [`Jual 4 ${unit}`]
  if (ing) out.push(`Beli ${ing.name} ${exampleQtyFor(ing.unit)} 25 ribu`)
  out.push('Produksi 1 batch', 'Laba hari ini berapa?')
  if (ing) out.push(`${ing.name} sisa berapa?`)
  out.push('Stok habis apa saja?')
  return out
}
