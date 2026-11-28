// ── JualanKu — Agen chat (DETERMINISTIK, offline, tanpa API key) ──
// Pola meniru WarungKu AI (parser.js + engine.js): aturan + kamus, tanpa
// model bahasa. Semua angka di jawaban berasal dari store yang SAMA dengan
// tab lain — tidak pernah dikarang.
//
// Aturan parser (riset Keenable, Query 4 — pola intent + fallback):
//  - Intent enum TERTUTUP (jual, beli, stok, tanya, unknown) + skor
//    confidence 0–1 pada tiap hasil parse.
//  - Confidence < 0,7 → tanya klarifikasi SEKALI (balas pertanyaan +
//    contoh format yang benar), tanpa mencatat apa pun. Kalau sesudah
//    klarifikasi itu masih tidak paham → fallback `unknown`.
//  - JANGAN PERNAH menebak nama barang/produk atau mencatat dari parse
//    yang tidak yakin. Nama yang ambigu ("gula" saja) → klarifikasi.
//  - Angka terbilang Indonesia dikenali, termasuk untuk uang:
//    "empat puluh dua ribu" = Rp42.000.
// Kata-kata polos, satu angka uang sekali, gaya bos: modal vs hasil vs
// sisa uang (bukan abstraksi per-kg).
import {
  batchCost, dailyCost, dailyProfit, dailyRevenue, dailyUnitsSold,
  fmtRp, ingredientById, lowStock, remainingUnits, snapshotUsage, todayStr, uid,
} from './calc.js'

export const EXAMPLE_PROMPTS = [
  'Jual 4 cup',
  'Laba hari ini berapa?',
  'Kedelai sisa berapa?',
  'Beli kedelai 1 kg 25 ribu',
  'Produksi 1 batch',
  'Cup siap jual berapa?',
  'Apa yang menipis?',
]

export const HELP_TEXT =
  'Aku bisa bantu catat dan jawab dari data jualanmu. Contoh:\n' +
  '• "Jual 4 cup" — catat penjualan\n' +
  '• "Beli kedelai 1 kg 25 ribu" — catat belanja bahan\n' +
  '• "Produksi 1 batch" — catat 1 batch (10 cup)\n' +
  '• "Laba hari ini berapa?" — lihat laba hari ini\n' +
  '• "Kedelai sisa berapa?" — cek stok bahan\n' +
  '• "Cup siap jual berapa?" — cek kembang tahu yang sudah jadi'

// ── Angka ────────────────────────────────────────────────────────────

const ONES = {
  satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7,
  delapan: 8, sembilan: 9, sepuluh: 10, sebelas: 11,
}
const TENS = { dua: 20, tiga: 30, empat: 40, lima: 50, enam: 60, tujuh: 70, delapan: 80, sembilan: 90 }

function parseWordNumber(tokens, i) {
  const t = tokens[i]
  if (t === 'setengah') return { value: 0.5, used: 1 }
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

/** Jumlahkan deret angka terbilang: "empat puluh dua" → 42. */
function parseNumberWords(tokens, i, end) {
  let total = 0
  let used = 0
  let any = false
  while (i + used < end) {
    const n = parseWordNumber(tokens, i + used)
    if (!n) break
    total += n.value
    used += n.used
    any = true
  }
  return any ? { value: total, used } : null
}

function normalize(raw) {
  return raw
    .toLowerCase()
    .replace(/[“”"]/g, '')
    .replace(/(\d),(\d)/g, '$1.$2') // "1,5 kg" → "1.5 kg" (koma desimal)
    .replace(/[.](?=\d{3}\b)/g, '') // "25.000" → "25000" (pemisah ribuan)
    .replace(/,/g, ' ')
    .replace(/[:;!?]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function tokenize(text) {
  return normalize(text).split(' ').filter(Boolean)
}

function readNumber(tokens, i) {
  const t = tokens[i]
  if (/^\d+(\.\d+)?$/.test(t)) return { value: parseFloat(t), used: 1 }
  return parseWordNumber(tokens, i)
}

// ── Satuan ───────────────────────────────────────────────────────────

const UNIT_TO = {
  kg: { to: 'gram', factor: 1000 }, kilo: { to: 'gram', factor: 1000 }, kilogram: { to: 'gram', factor: 1000 },
  gram: { to: 'gram', factor: 1 }, gr: { to: 'gram', factor: 1 }, g: { to: 'gram', factor: 1 },
  sdm: { to: 'sdm', factor: 1 }, sendok: { to: 'sdm', factor: 1 },
  lembar: { to: 'lembar', factor: 1 }, lbr: { to: 'lembar', factor: 1 },
  batch: { to: 'batch', factor: 1 },
  cup: { to: 'cup', factor: 1 },
}

const SE_UNIT = /^se(kg|kilo|gram|gr|sdm|lembar|lbr|batch|cup)$/

// ── Nama bahan & produk ──────────────────────────────────────────────

function ingredientAliases(state) {
  const extra = {
    'ing-kedelai': ['kedelai'],
    'ing-gdl': ['gdl'],
    'ing-maizena': ['maizena'],
    'ing-gula-merah': ['gula merah'],
    'ing-gula-pasir': ['gula pasir'],
    'ing-jahe': ['jahe'],
    'ing-pandan': ['pandan', 'daun pandan'],
    'ing-gas': ['gas'],
    'ing-cup': ['cup'],
  }
  const list = []
  for (const ing of state.ingredients) {
    const names = [ing.name.toLowerCase(), ...(extra[ing.id] || [])]
    for (const n of names) list.push({ name: n, id: ing.id })
  }
  // Nama TERPANJANG dulu supaya "gula merah" menang atas "gula".
  list.sort((a, b) => b.name.length - a.name.length)
  return list
}

function matchIngredient(text, state) {
  const t = ` ${normalize(text)} `
  for (const { name, id } of ingredientAliases(state)) {
    if (t.includes(` ${name} `) || t.endsWith(` ${name}`) || t.startsWith(`${name} `)) return id
  }
  return null
}

/** Produk yang disebut namanya; null kalau tidak disebut (pemanggil yang
 *  memutuskan: 1 produk → pakai itu, >1 produk → klarifikasi). */
function matchProductNamed(text, state) {
  const t = normalize(text)
  for (const p of state.products) {
    if (t.includes(p.name.toLowerCase())) return p
  }
  return null
}

function isBareGula(text) {
  const t = ` ${normalize(text)} `
  return /\bgula\b/.test(t) && !t.includes('gula merah') && !t.includes('gula pasir')
}

// ── Uang ("25 ribu", "1,5 juta", "Rp 50000", "empat puluh dua ribu") ──

function readMoney(text) {
  let rest = normalize(text)
  const m = rest.match(/(\d+(?:\.\d+)?)\s*(ribu|rb|juta|jt)\b/)
  if (m) {
    const mult = m[2] === 'juta' || m[2] === 'jt' ? 1_000_000 : 1000
    return { money: Math.round(parseFloat(m[1]) * mult), rest: rest.replace(m[0], ' ') }
  }
  // Angka terbilang + ribu/juta: "empat puluh dua ribu" → 42000.
  const toks = tokenize(rest)
  const mi = toks.findIndex((t) => t === 'ribu' || t === 'rb' || t === 'juta' || t === 'jt')
  if (mi > 0) {
    for (let start = Math.max(0, mi - 4); start < mi; start++) {
      const n = parseNumberWords(toks, start, mi)
      if (n && start + n.used === mi) {
        const mult = toks[mi] === 'juta' || toks[mi] === 'jt' ? 1_000_000 : 1000
        const phrase = toks.slice(start, mi + 1).join(' ')
        return { money: Math.round(n.value * mult), rest: rest.replace(phrase, ' ') }
      }
    }
  }
  const rp = rest.match(/\brp\s*(\d[\d.]*)\b/) || rest.match(/\b(\d[\d.]*)\s*rupiah\b/)
  if (rp) {
    return { money: Math.round(parseFloat(rp[1].replace(/\./g, ''))), rest: rest.replace(rp[0], ' ') }
  }
  return { money: null, rest }
}

// ── Format stok (gram besar → kg, koma Indonesia) ─────────────────────

export function fmtStock(qty, unit) {
  const q = Number(qty) || 0
  if (unit === 'gram' && q >= 1000) {
    const kg = q / 1000
    return `${String(kg).replace('.', ',')} kg`
  }
  return `${String(q).replace('.', ',')} ${unit}`
}

// ── Parser ───────────────────────────────────────────────────────────

/**
 * Urai satu pesan jadi intent tertutup + confidence 0–1. Tidak mengubah state.
 * @param {boolean} alreadyClarified — true kalau pesan sebelumnya sudah
 *   berupa klarifikasi dan pengguna menjawabnya: parse yang masih < 0,7
 *   langsung jadi `unknown` (tanya ulang SEKALI saja, lalu fallback).
 */
export function parseAgentMessage(text, state, alreadyClarified = false) {
  const raw = (text || '').trim()
  const low = (intent) => {
    if (alreadyClarified) return { ...intent, kind: 'unknown', confidence: 0, reason: 'masih belum jelas sesudah klarifikasi' }
    return { ...intent, kind: 'clarify', confidence: intent.confidence }
  }
  if (!raw) return { kind: 'unknown', raw, confidence: 0, reason: 'kosong' }
  const t = normalize(raw)
  const tokens = tokenize(raw)

  // Sapaan / minta bantuan.
  if (/^(halo|hai|hi|pagi|siang|sore|malam|selamat)\b/.test(t) || t.includes('bisa apa') || t.includes('tolong bantu') || t === 'bantuan' || t === 'help') {
    return { kind: 'help', raw, confidence: 1 }
  }

  const hasQuestion = t.includes('berapa') || t.includes('?')

  // ── Pertanyaan ──
  if (hasQuestion || /\b(sisa|tinggal|stok|stock|menipis|habis)\b/.test(t)) {
    if (/\b(laba|untung|rugi)\b/.test(t)) {
      if (t.includes('kemarin') || t.includes('kemaren')) return { kind: 'ask-profit', when: 'yesterday', raw, confidence: 0.95 }
      if (t.includes('7 hari') || t.includes('seminggu') || t.includes('minggu ini')) return { kind: 'ask-profit', when: 'week', raw, confidence: 0.95 }
      return { kind: 'ask-profit', when: 'today', raw, confidence: 0.95 }
    }
    if (/\bhasil\b/.test(t) && !/\b(laba|untung)\b/.test(t)) {
      return { kind: 'ask-revenue', when: t.includes('kemarin') ? 'yesterday' : 'today', raw, confidence: 0.95 }
    }
    if (/\b(terjual|laku)\b/.test(t)) {
      return { kind: 'ask-sold', when: t.includes('kemarin') ? 'yesterday' : 'today', raw, confidence: 0.95 }
    }
    if (/\bmenipis\b/.test(t) || t.includes('yang habis') || t.includes('apa yang habis') || t.includes('harus beli')) {
      return { kind: 'ask-lowstock', raw, confidence: 0.95 }
    }
    if (/\bcup\b/.test(t) && /\b(sisa|berapa|siap|tinggal|ada)\b/.test(t)) {
      return { kind: 'ask-cups', raw, confidence: 0.95 }
    }
    const ingId = matchIngredient(raw, state)
    // "Kedelai sisa berapa?" = tanya; "Stok kedelai 500 gram" = catat stok
    // (ada angka + tanpa "berapa") — jangan sampai perintah catat dibaca
    // sebagai pertanyaan.
    if (ingId && (hasQuestion || !findQtyUnit(tokens))) return { kind: 'ask-stock', ingredientId: ingId, raw, confidence: 0.95 }
    if (isBareGula(raw)) {
      return low({ kind: 'clarify', raw, confidence: 0.45, question: 'Gula yang mana — gula merah atau gula pasir?', example: '"Gula merah sisa berapa?"' })
    }
    if (/\b(sisa|tinggal|stok|stock)\b/.test(t) && hasQuestion) {
      return low({ kind: 'clarify', raw, confidence: 0.5, question: 'Bahan apa yang mau dicek stoknya?', example: '"Kedelai sisa berapa?"' })
    }
  }

  // ── Perintah: produksi ──
  if (/\b(produksi|buat|bikin|masak)\b/.test(t)) {
    const n = findQtyUnit(tokens)
    if (!n) {
      return low({ kind: 'clarify', raw, confidence: 0.5, question: 'Berapa batch yang dibuat? 1 batch = 10 cup.', example: '"Produksi 1 batch"' })
    }
    if (n.unitKey === 'batch') return { kind: 'produce', batches: n.qty, raw, confidence: 1 }
    if (n.unitKey === 'cup' || !n.unitKey) return { kind: 'produce-cups', cups: n.qty, raw, confidence: 0.95 }
    return low({ kind: 'clarify', raw, confidence: 0.5, question: 'Produksi dihitung per batch (10 cup). Berapa batch?', example: '"Produksi 1 batch"' })
  }

  // ── Perintah: jual ──
  if (/\b(jual|jualin|jualkan|laku|terjual)\b/.test(t)) {
    const { money, rest } = readMoney(raw)
    const toks = tokenize(rest)
    const n = findQtyUnit(toks)
    if (!n) {
      return low({ kind: 'clarify', raw, confidence: 0.5, question: 'Berapa cup yang terjual?', example: '"Jual 4 cup"' })
    }
    // Kalau ada >1 produk dan namanya tidak disebut → jangan menebak.
    const named = matchProductNamed(raw, state)
    if (!named && state.products.length > 1) {
      return low({ kind: 'clarify', raw, confidence: 0.55, question: `Produk apa yang terjual? Ada: ${state.products.map((p) => p.name).join(', ')}.`, example: `"Jual 4 cup ${state.products[0].name}"` })
    }
    let pricePerUnit = null
    if (money !== null) {
      // Uang >= Rp10.000 dianggap total bayaran; di bawah itu harga per cup.
      pricePerUnit = money >= 10000 ? Math.round(money / n.qty) : money
    }
    return { kind: 'sell', units: n.qty, pricePerUnit, productId: named?.id, raw, confidence: n.unitKey === 'cup' ? 1 : 0.9 }
  }

  // ── Perintah: beli bahan ──
  if (/\b(beli|belanja|kulak|borong)\b/.test(t)) {
    if (isBareGula(raw)) {
      return low({ kind: 'clarify', raw, confidence: 0.45, question: 'Gula yang mana — gula merah atau gula pasir?', example: '"Beli gula merah 1 kg 25 ribu"' })
    }
    const ingId = matchIngredient(raw, state)
    if (!ingId) {
      return { kind: 'unknown', raw, confidence: 0.3, reason: 'bahan apa yang dibeli? (kedelai, GDL, maizena, gula merah, gula pasir, jahe, pandan, gas, cup)' }
    }
    const { money, rest } = readMoney(raw)
    const toks = tokenize(rest)
    const n = findQtyUnit(toks)
    if (!n) {
      return low({ kind: 'clarify', raw, confidence: 0.5, question: `Berapa banyak ${ingredientById(state, ingId)?.name ?? 'bahan'} yang dibeli?`, example: `"Beli ${ingredientById(state, ingId)?.name ?? 'kedelai'} 1 kg"` })
    }
    return { kind: 'buy', ingredientId: ingId, qty: n.qty, unitKey: n.unitKey, money, raw, confidence: n.unitKey ? 1 : 0.85 }
  }

  // ── Perintah: catat stok ("Stok kedelai 500 gram") ──
  if (/\b(stok|stock|sisa)\b/.test(t) && !hasQuestion) {
    const ingId = matchIngredient(raw, state)
    const n = findQtyUnit(tokens)
    if (ingId && n) return { kind: 'set-stock', ingredientId: ingId, qty: n.qty, unitKey: n.unitKey, raw, confidence: 0.9 }
  }

  // ── Angka + cup tanpa kata kerja ("4 cup") → anggap jualan. ──
  if (/^\d/.test(t) || /^(satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh)\b/.test(t)) {
    const n = findQtyUnit(tokens)
    if (n && (n.unitKey === 'cup' || !n.unitKey)) {
      return { kind: 'sell', units: n.qty, pricePerUnit: null, raw, confidence: 0.85 }
    }
    if (n) {
      return low({ kind: 'clarify', raw, confidence: 0.55, question: 'Maksudnya jual, beli, atau produksi?', example: '"Jual 4 cup" atau "Beli kedelai 1 kg"' })
    }
  }

  return { kind: 'unknown', raw, confidence: 0, reason: 'kalimat belum dikenali' }
}

/** Cari angka + satuan pertama di token: "1 kg", "2kg", "sekilo", "4 cup", "1 batch". */
function findQtyUnit(tokens) {
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]
    const se = tok.match(SE_UNIT)
    if (se) return { qty: 1, unitKey: se[1] === 'kilo' ? 'kg' : se[1], used: 1 }
    const glued = tok.match(/^(\d+(?:\.\d+)?)(kg|gram|gr|g|sdm|lembar|lbr|batch|cup)$/)
    if (glued) return { qty: parseFloat(glued[1]), unitKey: glued[2], used: 1 }
    const n = readNumber(tokens, i)
    if (n) {
      const u = tokens[i + n.used]
      const unitKey = u && UNIT_TO[u] ? (u === 'kilo' ? 'kg' : u) : null
      return { qty: n.value, unitKey, used: n.used + (unitKey ? 1 : 0) }
    }
  }
  return null
}

// ── Terapkan intent ke state (pure — kembalikan state baru + balasan) ──

function lowStockNote(state) {
  const low = lowStock(state)
  if (low.length === 0) return ''
  return '\nHati-hati, stok menipis: ' + low.map((i) => `${i.name} sisa ${fmtStock(i.stock, i.unit)}`).join(', ') + '.'
}

export function applyAgentIntent(state, intent) {
  const today = todayStr()

  if (intent.kind === 'help') {
    return { state, reply: HELP_TEXT }
  }

  if (intent.kind === 'clarify') {
    return {
      state,
      reply: `${intent.question}\nAku belum mencatat apa-apa dulu — jawab dulu ya. Contoh: ${intent.example}`,
      isClarify: true,
    }
  }

  if (intent.kind === 'unknown') {
    return {
      state,
      reply: `Aku belum paham: "${intent.raw}" (${intent.reason}).\nCoba salah satu contoh ini:\n• "Jual 4 cup"\n• "Beli kedelai 1 kg 25 ribu"\n• "Produksi 1 batch"\n• "Laba hari ini berapa?"`,
      needsLlm: true,
    }
  }

  // ── Tanya: laba ──
  if (intent.kind === 'ask-profit') {
    if (intent.when === 'week') {
      let profit = 0, revenue = 0, units = 0
      for (let i = 0; i < 7; i++) {
        const d = todayStr(-i)
        profit += dailyProfit(state, d)
        revenue += dailyRevenue(state, d)
        units += dailyUnitsSold(state, d)
      }
      if (units === 0) return { state, reply: 'Belum ada penjualan 7 hari terakhir, jadi laba masih Rp0. Catat dulu di "Jual 4 cup".' }
      return { state, reply: `Laba 7 hari terakhir: ${fmtRp(profit)}.\nHasil jualan: ${fmtRp(revenue)}.\nModal cup yang terjual: ${fmtRp(revenue - profit)}.\nTerjual: ${units} cup.` }
    }
    const date = intent.when === 'yesterday' ? todayStr(-1) : today
    const when = intent.when === 'yesterday' ? 'kemarin' : 'hari ini'
    const profit = dailyProfit(state, date)
    const revenue = dailyRevenue(state, date)
    const units = dailyUnitsSold(state, date)
    if (units === 0) return { state, reply: `Belum ada penjualan ${when}, jadi laba masih Rp0. Kalau ada yang laku, catat "Jual 4 cup".` }
    return {
      state,
      reply: `Laba ${when}: ${fmtRp(profit)}.\nHasil jualan: ${fmtRp(revenue)}.\nModal cup yang terjual: ${fmtRp(Math.round(dailyCost(state, date)))}.\nTerjual: ${units} cup.`,
    }
  }

  if (intent.kind === 'ask-revenue') {
    const date = intent.when === 'yesterday' ? todayStr(-1) : today
    const when = intent.when === 'yesterday' ? 'kemarin' : 'hari ini'
    const revenue = dailyRevenue(state, date)
    const units = dailyUnitsSold(state, date)
    return { state, reply: units === 0 ? `Belum ada hasil ${when} — belum ada yang terjual.` : `Hasil jualan ${when}: ${fmtRp(revenue)} dari ${units} cup.` }
  }

  if (intent.kind === 'ask-sold') {
    const date = intent.when === 'yesterday' ? todayStr(-1) : today
    const when = intent.when === 'yesterday' ? 'kemarin' : 'hari ini'
    const units = dailyUnitsSold(state, date)
    return { state, reply: `Terjual ${when}: ${units} cup (hasil ${fmtRp(dailyRevenue(state, date))}).` }
  }

  if (intent.kind === 'ask-stock') {
    const ing = ingredientById(state, intent.ingredientId)
    if (!ing) return { state, reply: 'Bahan itu tidak ada di Stok.' }
    const low = Number(ing.stock) <= Number(ing.minStock)
    return {
      state,
      reply: `${ing.name} sisa ${fmtStock(ing.stock, ing.unit)}.${low ? ' Sudah menipis — waktunya beli lagi.' : ` Beli lagi kalau sisa ${fmtStock(ing.minStock, ing.unit)}.`}`,
    }
  }

  if (intent.kind === 'ask-cups') {
    const ready = state.batches.reduce((s, b) => s + remainingUnits(b), 0)
    const cupIng = state.ingredients.find((i) => i.id === 'ing-cup')
    const cupStock = cupIng ? fmtStock(cupIng.stock, cupIng.unit) : '—'
    if (ready === 0) {
      return { state, reply: `Belum ada kembang tahu siap jual. Cup kemasan sisa ${cupStock}. Catat dulu "Produksi 1 batch" (10 cup).` }
    }
    return { state, reply: `Kembang tahu siap jual: ${ready} cup.\nCup kemasan sisa ${cupStock}.` }
  }

  if (intent.kind === 'ask-lowstock') {
    const low = lowStock(state)
    if (low.length === 0) return { state, reply: 'Semua stok masih aman, tidak ada yang menipis.' }
    return { state, reply: 'Yang menipis:\n' + low.map((i) => `• ${i.name}: sisa ${fmtStock(i.stock, i.unit)}`).join('\n') }
  }

  // ── Catat: jual (FIFO — batch paling lama dulu) ──
  if (intent.kind === 'sell') {
    const product = intent.productId
      ? state.products.find((p) => p.id === intent.productId)
      : state.products[0]
    if (!product) return { state, reply: 'Belum ada produk. Tambah produk dulu di Pengaturan.' }
    const price = intent.pricePerUnit || product.price
    if (price <= 0) return { state, reply: 'Harga jual belum diatur. Atur dulu di Pengaturan.' }
    const units = intent.units
    const sellable = [...state.batches]
      .filter((b) => b.productId === product.id)
      .sort((a, b) => (a.date + a.id).localeCompare(b.date + b.id))
    const totalReady = sellable.reduce((s, b) => s + remainingUnits(b), 0)
    if (totalReady === 0) {
      return { state, reply: 'Belum ada kembang tahu siap jual. Catat dulu "Produksi 1 batch" (10 cup), baru jual.' }
    }
    if (units > totalReady) {
      return { state, reply: `Sisa siap jual cuma ${totalReady} cup, kurang dari ${units} cup. Catat produksi dulu atau jual ${totalReady} cup saja.` }
    }
    let left = units
    const batches = state.batches.map((b) => ({ ...b, sales: [...(b.sales || [])] }))
    for (const b of batches.filter((x) => x.productId === product.id).sort((a, b) => (a.date + a.id).localeCompare(b.date + b.id))) {
      if (left <= 0) break
      const sisa = remainingUnits(b)
      if (sisa <= 0) continue
      const take = Math.min(sisa, left)
      b.sales.push({ units: take, price, date: today })
      b.unitsSold = (Number(b.unitsSold) || 0) + take
      left -= take
    }
    const newState = { ...state, batches }
    const hasil = units * price
    const readyAfter = totalReady - units
    return {
      state: newState,
      reply: `Tercatat: jual ${units} cup × ${fmtRp(price)} = ${fmtRp(hasil)}.\nHasil hari ini: ${fmtRp(dailyRevenue(newState, today))}\nLaba hari ini: ${fmtRp(dailyProfit(newState, today))}\nSisa siap jual: ${readyAfter} cup.${lowStockNote(newState)}`,
    }
  }

  // ── Catat: beli bahan ──
  if (intent.kind === 'buy') {
    const ing = ingredientById(state, intent.ingredientId)
    if (!ing) return { state, reply: 'Bahan itu tidak ada di Stok.' }
    const conv = intent.unitKey ? UNIT_TO[intent.unitKey] : null
    if (!conv) {
      return { state, reply: `Aku belum paham satuannya. ${ing.name} dihitung per ${ing.unit} — contoh: "Beli ${ing.name} 1 ${ing.unit === 'gram' ? 'kg' : ing.unit}".`, isClarify: true }
    }
    if (conv.to !== ing.unit) {
      return { state, reply: `${ing.name} dihitung per ${ing.unit}, bukan per ${conv.to}. Contoh: "Beli ${ing.name} 1 ${ing.unit === 'gram' ? 'kg' : ing.unit}".`, isClarify: true }
    }
    const qtyInUnit = intent.qty * conv.factor
    const newPrice = intent.money !== null && qtyInUnit > 0
      ? Math.round((intent.money / qtyInUnit) * 100) / 100
      : ing.buyPrice
    const ingredients = state.ingredients.map((i) =>
      i.id === ing.id ? { ...i, stock: Number(i.stock) + qtyInUnit, buyPrice: newPrice } : i,
    )
    const newState = { ...state, ingredients }
    const moneyPart = intent.money !== null ? ` Uang keluar ${fmtRp(intent.money)}.` : ''
    const pricePart = intent.money !== null ? ` Harga beli jadi ${fmtRp(newPrice)} per ${ing.unit}.` : ''
    return {
      state: newState,
      reply: `Tercatat: beli ${ing.name} ${fmtStock(qtyInUnit, ing.unit)}.${moneyPart}${pricePart} Sekarang stok ${ing.name} ${fmtStock(Number(ing.stock) + qtyInUnit, ing.unit)}.`,
    }
  }

  // ── Catat: atur stok ──
  if (intent.kind === 'set-stock') {
    const ing = ingredientById(state, intent.ingredientId)
    if (!ing) return { state, reply: 'Bahan itu tidak ada di Stok.' }
    const conv = intent.unitKey ? UNIT_TO[intent.unitKey] : null
    if (!conv || conv.to !== ing.unit) {
      return { state, reply: `${ing.name} dihitung per ${ing.unit}. Contoh: "Stok ${ing.name} 500 ${ing.unit === 'gram' ? 'gram' : ing.unit}".`, isClarify: true }
    }
    const qtyInUnit = intent.qty * conv.factor
    const ingredients = state.ingredients.map((i) => (i.id === ing.id ? { ...i, stock: qtyInUnit } : i))
    return { state: { ...state, ingredients }, reply: `Tercatat: stok ${ing.name} sekarang ${fmtStock(qtyInUnit, ing.unit)}.` }
  }

  // ── Catat: produksi (batch utuh) ──
  if (intent.kind === 'produce' || intent.kind === 'produce-cups') {
    const product = state.products[0]
    if (!product) return { state, reply: 'Belum ada produk. Tambah produk dulu di Pengaturan.' }
    const size = product.batchSize || 10
    let batches
    if (intent.kind === 'produce') {
      batches = intent.batches
    } else {
      if (intent.cups % size !== 0) {
        const near = Math.max(1, Math.round(intent.cups / size))
        return {
          state,
          reply: `Resep ini dibuat per ${size} cup (1 batch penuh). ${intent.cups} cup bukan kelipatan ${size} — paling dekat ${near * size} cup (${near} batch). Coba "Produksi ${near} batch". Gas dihitung 1 per batch dan GDL ditimbang per batch supaya takarannya pas.`,
          isClarify: true,
        }
      }
      batches = intent.cups / size
    }
    if (!batches || batches <= 0) return { state, reply: 'Berapa batch yang dibuat? Contoh: "Produksi 1 batch".', isClarify: true }
    const usage = (product.recipe || []).map((r) => ({ ingredientId: r.ingredientId, qty: r.qty * batches }))
    const kurang = usage.filter((u) => {
      const ing = ingredientById(state, u.ingredientId)
      return ing && (Number(u.qty) || 0) > Number(ing.stock)
    })
    if (kurang.length > 0) {
      const lines = kurang.map((u) => {
        const ing = ingredientById(state, u.ingredientId)
        return `• ${ing.name}: butuh ${fmtStock(u.qty, ing.unit)}, sisa ${fmtStock(ing.stock, ing.unit)}`
      })
      return { state, reply: `Stok tidak cukup untuk ${batches} batch:\n${lines.join('\n')}\nBeli dulu bahannya, contoh: "Beli kedelai 1 kg".` }
    }
    const batch = {
      id: uid(),
      productId: product.id,
      date: today,
      usage: snapshotUsage(usage, state),
      unitsMade: batches * size,
      unitsSold: 0,
      price: product.price,
      sales: [],
    }
    const ingredients = state.ingredients.map((ing) => {
      const used = usage.find((u) => u.ingredientId === ing.id)
      return used ? { ...ing, stock: Math.max(0, Number(ing.stock) - Number(used.qty)) } : ing
    })
    const newState = { ...state, ingredients, batches: [...state.batches, batch] }
    const modal = batchCost(batch, newState)
    const hasil = batch.unitsMade * product.price
    return {
      state: newState,
      reply: `Tercatat: produksi ${batches} batch (${batch.unitsMade} cup).\nModal batch ini: ${fmtRp(modal)}\nKalau laku semua, hasilnya: ${fmtRp(hasil)} — sisanya: ${fmtRp(hasil - modal)}.${lowStockNote(newState)}`,
    }
  }

  return { state, reply: 'Aku belum paham kalimat itu. Coba contoh: "Jual 4 cup" atau "Laba hari ini berapa?"', needsLlm: true }
}

// ── Ringkasan untuk LLM (hanya angka nyata dari store) ───────────────

export function buildContextSummary(state) {
  const today = todayStr()
  const product = state.products[0]
  const ready = state.batches.reduce((s, b) => s + remainingUnits(b), 0)
  const lines = [
    `Produk: ${product ? `${product.name}, harga ${fmtRp(product.price)} per ${product.unit}, resep per ${product.batchSize} ${product.unit}` : 'belum ada'}.`,
    `Hari ini (${today}): terjual ${dailyUnitsSold(state, today)} cup, hasil ${fmtRp(dailyRevenue(state, today))}, laba ${fmtRp(dailyProfit(state, today))}.`,
    `Kembang tahu siap jual: ${ready} cup.`,
    'Stok bahan:',
    ...state.ingredients.map((i) => `- ${i.name}: ${fmtStock(i.stock, i.unit)} (beli lagi kalau sisa ${fmtStock(i.minStock, i.unit)})`),
  ]
  const low = lowStock(state)
  if (low.length > 0) lines.push(`Stok menipis: ${low.map((i) => i.name).join(', ')}.`)
  return lines.join('\n')
}
