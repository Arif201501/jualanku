// ── JualanKu v2 — Engine Agen (eksekusi + jawaban dari data nyata) ────
// Menjalankan perintah hasil parser.js ke STORE yang sama dengan aplikasi
// lewat fasad resmi store.js (recordSale / recordPurchase / recordBatch /
// getTodayProfit / getReadyUnits / getLowStock — lihat README.md proyek
// bagian "Store API"). Semua saran dihitung dari state nyata, BUKAN
// template kosong. Tidak pernah mengarang angka/stok.
//
// UNIVERSAL (keputusan bos 22:02 WIB): semua nama produk/bahan/satuan
// dibaca dari state (via buildCatalog). Tidak ada nama usaha/produk yang
// di-hardcode di sini — preset kembang tahu bekerja karena datanya ada
// di state, bukan karena engine menghafalnya.
//
// Alur konfirmasi (Keenable brief aturan 10): perintah TULIS (jual/beli/
// produksi/hapus) TIDAK langsung dieksekusi. handleAgentMessage()
// mengembalikan `pending` + pratinjau; AgenTab menampilkan pratinjau +
// chip "Ya, simpan" / "Batal". confirmPending() yang mengeksekusi.
// Perintah BACA (laba/stok/ringkasan) dijawab langsung.
//
// Catatan: recordSale store adalah PRIMITIF SATU BATCH (menolak bila
// jumlah melebihi sisa satu batch) — engine memakai recordSaleFifo
// (loop lintas batch, atomik) supaya "jual 12 cup" tetap tercatat walau
// batch tertua hanya sisa 4 cup. Total eksplisit ("Jual 3 cup 10 ribu")
// diteruskan apa adanya supaya tercatat Rp10.000, bukan Rp9.999.

import {
  dailyProfit, dailyRevenue, fmtRp, fmtStock, formatUnitCounts,
  ingredientById, last7Days, lowStock, productById, rangeSummary, readyUnitsByUnit,
  remainingUnits, scaleRecipe, todayStr, unrecoveredCost,
  unitsSoldByUnit, unitsSoldByUnitInRange,
} from '../lib/calc.js'
import { deleteSale } from '../lib/ops.js'
import {
  getBusinessProfile, getLowStock, getReadyUnits, getTodayProfit,
  getTodayRevenue, getTodayUnits, recordBatch, recordPurchase, recordSaleFifo,
} from '../lib/store.js'
import { buildCatalog, buildExamples, parseMessage } from './parser.js'

export const WRITE_KINDS = new Set(['sale', 'purchase', 'produce', 'delete_last_sale'])

// ── Hitungan dari state nyata ─────────────────────────────────────────
export function mainProduct(state) {
  return (state.products || [])[0] || null
}

export function productOf(state, productId) {
  return productById(state, productId) || mainProduct(state)
}

/** Harga jual produk (dari store — bukan angka mati). */
export function sellPrice(state, productId) {
  const p = productOf(state, productId)
  return p ? Number(p.price) || 0 : 0
}

/** Unit siap jual untuk satu produk. */
export function readyCupsOf(state, productId) {
  return getReadyUnits(state, productId)
}

/** Batch terbuka paling lama untuk satu produk (FIFO per produk). */
export function oldestOpenBatch(state, productId) {
  return [...(state.batches || [])]
    .filter((b) => b.productId === productId && remainingUnits(b) > 0)
    .sort((a, b) => (a.date + a.id).localeCompare(b.date + b.id))[0] || null
}

/** Takaran per 1 batch penuh (skala resep — baris 'perUnit' × batchSize). */
export function usagePerBatch(state, productId) {
  const p = productOf(state, productId)
  if (!p) return []
  const size = Number(p.batchSize) || 1
  return scaleRecipe(p.recipe || [], size, size).usage
}

/** Berapa batch penuh produk ini yang bisa diproduksi dari stok sekarang. */
export function batchesPossible(state, productId) {
  const usage = usagePerBatch(state, productId)
  if (usage.length === 0) return 0
  let min = Infinity
  for (const r of usage) {
    const ing = ingredientById(state, r.ingredientId)
    if (!ing) return 0
    min = Math.min(min, Math.floor(Number(ing.stock) / (Number(r.qty) || 1)))
  }
  return min === Infinity ? 0 : Math.max(0, min)
}

/** Berapa batch yang bisa dibuat dari SATU bahan ini saja (produk pertama yang memakainya). */
export function batchesFromIngredient(state, ingredientId) {
  const p = (state.products || []).find((x) =>
    (x.recipe || []).some((r) => r.ingredientId === ingredientId),
  )
  if (!p) return null
  const row = usagePerBatch(state, p.id).find((r) => r.ingredientId === ingredientId)
  const ing = ingredientById(state, ingredientId)
  if (!ing || !row) return null
  return Math.floor(Number(ing.stock) / (Number(row.qty) || 1))
}

/** Modal satu batch produk dari harga beli saat ini (untuk pratinjau). */
export function currentBatchCost(state, productId) {
  const usage = usagePerBatch(state, productId)
  return Math.round(
    usage.reduce((s, r) => {
      const ing = ingredientById(state, r.ingredientId)
      return s + (Number(r.qty) || 0) * (ing ? Number(ing.buyPrice) || 0 : 0)
    }, 0),
  )
}

/** Penjualan terakhir di semua batch. Dibandingkan NUMERIK sebagai
 *  (tanggal, createdAt, indeks ledger) — bukan string "tanggal|indeks"
 *  (dulu "…|9" >= "…|10" sehingga penjualan ke-10 kalah dari ke-9).
 *  Penjualan baru membawa createdAt (timestamp); penjualan lama tanpa
 *  createdAt fallback ke (tanggal, indeks). */
export function findLastSale(state) {
  let best = null
  ;(state.batches || []).forEach((b, batchIndex) => {
    ;(b.sales || []).forEach((s, i) => {
      const date = s.date || b.date || ''
      const created = Number(s.createdAt) || 0
      const cand = { batch: b, batchId: b.id, batchIndex, saleIndex: i, sale: s }
      if (!best) {
        best = cand
        return
      }
      const bDate = best.sale.date || best.batch.date || ''
      const bCreated = Number(best.sale.createdAt) || 0
      // Urutan: tanggal, lalu createdAt, lalu posisi batch (batch yang
      // dibuat belakangan menang), lalu indeks di dalam batch. Indeks
      // saja TIDAK cukup: penjualan pertama batch ke-2 (indeks 0) bisa
      // terjadi SETELAH penjualan ke-10 batch ke-1 (indeks 9), apalagi
      // bila createdAt sama karena dibuat dalam milidetik yang sama.
      if (
        date > bDate ||
        (date === bDate && created > bCreated) ||
        (date === bDate && created === bCreated && batchIndex > best.batchIndex) ||
        (date === bDate && created === bCreated && batchIndex === best.batchIndex && i > best.saleIndex)
      ) {
        best = cand
      }
    })
  })
  return best
}

/** Bahan paling boros: total modal bahan yang sudah terpakai di semua batch (dari snapshot). */
export function mostWasteful(state, topN = 3) {
  const totals = new Map()
  for (const b of state.batches || []) {
    for (const u of b.usage || []) {
      const cur = totals.get(u.ingredientId) || 0
      totals.set(u.ingredientId, cur + (Number(u.qty) || 0) * (Number(u.buyPrice) || 0))
    }
  }
  return [...totals.entries()]
    .map(([id, cost]) => ({ ingredient: ingredientById(state, id), cost: Math.round(cost) }))
    .filter((x) => x.ingredient)
    .sort((a, b) => b.cost - a.cost)
    .slice(0, topN)
}

/** Label hitungan penjualan satu tanggal, PER SATUAN (MINOR-1 r6):
 *  satu satuan → "3 cup", tercampur → "3 cup + 2 pcs". */
function unitsLabelOnDate(state, date) {
  return formatUnitCounts(unitsSoldByUnit(state, date))
}

/** Label hitungan penjualan hari ini, per satuan. */
function todayUnitsLabel(state) {
  return unitsLabelOnDate(state, todayStr())
}

/** Label hitungan penjualan satu rentang tanggal, per satuan. */
function unitsLabelInRange(state, startDate, endDate) {
  return formatUnitCounts(unitsSoldByUnitInRange(state, startDate, endDate))
}

/** Tanggal 'YYYY-MM-DD' dari objek Date. */
function isoDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** "21 Nov" dari tanggal ISO — untuk rentang "Minggu lalu (21–27 Nov)". */
function shortDayMonth(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number)
  if (!y || !m || !d) return iso
  return new Date(y, m - 1, d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })
}

// ── Ringkasan & pengingat (asisten ringan dari data lokal, nol biaya) ─
/** Ringkasan harian singkat — B1: berbahasa awam ("Hari ini untung
 *  Rp… dari … cup"), bukan sekadar angka. */
export function dailySummary(state) {
  const units = getTodayUnits(state)
  const revenue = getTodayRevenue(state)
  const profit = getTodayProfit(state)
  const label = todayUnitsLabel(state)
  if (units <= 0) return 'Hari ini belum ada penjualan.'
  if (profit >= 0) return `Hari ini untung ${fmtRp(profit)} dari ${label} (omzet ${fmtRp(revenue)}).`
  return `Hari ini rugi ${fmtRp(-profit)} dari ${label} (omzet ${fmtRp(revenue)}).`
}

/** Ringkasan lengkap saat tab dibuka / perintah "ringkasan hari ini". */
export function fullDailySummary(state) {
  const today = todayStr()
  const lines = [dailySummary(state)]
  const madeToday = (state.batches || []).filter((b) => b.date === today)
  const madeUnits = madeToday.reduce((s, b) => s + (Number(b.unitsMade) || 0), 0)
  if (madeUnits > 0) {
    // Produksi lintas produk hari ini ditampilkan per satuan (MINOR-1 r6).
    const madeMap = new Map()
    for (const b of madeToday) {
      const unit = productById(state, b.productId)?.unit || 'unit'
      madeMap.set(unit, (madeMap.get(unit) || 0) + (Number(b.unitsMade) || 0))
    }
    const madeLabel = formatUnitCounts([...madeMap.entries()].map(([unit, count]) => ({ unit, count })))
    lines.push(`Produksi hari ini: ${madeLabel} (${madeToday.length} batch).`)
  }
  // Siap jual lintas produk ditampilkan per satuan (MINOR-1 r7):
  // "11 cup + 8 pcs" bila tercampur, "11 cup" bila seragam — sama
  // seperti Beranda dan buildContextSummary, bukan hanya produk utama.
  lines.push(`Siap jual: ${formatUnitCounts(readyUnitsByUnit(state))}.`)
  const unrec = unrecoveredCost(state, today)
  if (unrec > 0) {
    lines.push(`Modal ${fmtRp(unrec)} masih jadi stok (belum kembali), bukan rugi.`)
  }
  // B5 — pengingat tutup hari (pakai riwayat tutup hari W1).
  const closedToday = (state.dayCloses || []).some((d) => d.date === today)
  if (!closedToday && getTodayUnits(state) > 0) {
    lines.push('Belum tutup hari — cocokkan uang laci di tab Laba sebelum tidur.')
  }
  const reminders = stockReminders(state)
  if (reminders.length > 0) lines.push(...reminders)
  return lines.join('\n')
}

/** Pengingat stok berbasis ambang (minStock): habis + menipis. */
export function stockReminders(state) {
  const out = []
  const low = getLowStock(state)
  const empty = low.filter((i) => Number(i.stock) <= 0)
  const thin = low.filter((i) => Number(i.stock) > 0)
  if (empty.length > 0) {
    out.push(`Habis: ${empty.map((i) => i.name).join(', ')} — beli dulu sebelum produksi.`)
  }
  for (const i of thin) {
    const b = batchesFromIngredient(state, i.id)
    const extra = b !== null ? ` — cukup ~${b} batch` : ''
    out.push(`${i.name} sisa ${fmtStock(i.stock, i.unit)}${extra}.`)
  }
  return out
}

/** Ringkasan konteks untuk LLM (lapis C) — hanya angka nyata, tanpa data mentah berlebih. */
export function buildContextSummary(state) {
  const today = todayStr()
  const p = mainProduct(state)
  const lines = []
  if (p) {
    lines.push(
      `Toko menjual ${p.name} — harga ${fmtRp(p.price)}/${p.unit}, resep per batch = ${p.batchSize} ${p.unit}.`,
    )
  }
  lines.push(dailySummary(state))
  // Siap jual lintas produk ditampilkan per satuan (MINOR-1 r6).
  lines.push(`Siap jual: ${formatUnitCounts(readyUnitsByUnit(state))}. Batch yang bisa diproduksi dari stok: ${p ? batchesPossible(state, p.id) : 0} batch.`)
  const low = lowStock(state)
  lines.push(
    low.length > 0
      ? `Stok menipis/habis: ${low.map((i) => `${i.name} ${fmtStock(i.stock, i.unit)}`).join(', ')}.`
      : 'Semua stok di atas ambang minimum.',
  )
  const week = last7Days(state)
  const wRev = week.reduce((s, d) => s + d.revenue, 0)
  const wProfit = week.reduce((s, d) => s + d.profit, 0)
  lines.push(`7 hari terakhir: jual ${unitsLabelInRange(state, todayStr(-6), today)}, omzet ${fmtRp(wRev)}, laba ${fmtRp(wProfit)}.`)
  return lines.join('\n')
}

/** Chip contoh untuk AgenTab — dibangun dari produk/bahan di state (bukan hardcode). */
export function buildChips(state) {
  const p = mainProduct(state)
  const unit = p?.unit || 'item'
  const ing = (state.ingredients || [])[0]
  return [
    `Jual 4 ${unit}`,
    'Laba hari ini',
    'Ringkasan hari ini',
    'Stok menipis',
    'Produksi 1 batch',
    ing ? `${ing.name} sisa?` : 'Stok habis apa saja?',
  ]
}

// ── Validasi entry tulis SEBELUM pratinjau/eksekusi (S-H, S-I) ───────
// Mengembalikan pesan error Bahasa Indonesia, atau '' bila entry sah.
// Parser sudah menolak qty <= 0, tapi guard ini menangkap entry yang
// dibangun langsung (bukan lewat parser) + toko tanpa produk.
export function validateWriteEntry(state, entry) {
  switch (entry.kind) {
    case 'sale': {
      if (!productOf(state, entry.productId)) return 'Belum ada produk. Tambah produk dulu di Pengaturan.'
      if (!(Number(entry.units) > 0)) return 'Jumlah yang dijual harus lebih dari 0.'
      return ''
    }
    case 'purchase': {
      if (!(Number(entry.qty) > 0)) return 'Jumlah yang dibeli harus lebih dari 0.'
      return ''
    }
    case 'produce': {
      if (!productOf(state, entry.productId)) return 'Belum ada produk. Tambah produk dulu di Pengaturan.'
      if (!(Number(entry.batches) > 0)) return 'Jumlah batch harus lebih dari 0.'
      return ''
    }
    default:
      return ''
  }
}

// ── Pratinjau perintah tulis (sebelum konfirmasi) ─────────────────────
export function previewEntry(state, entry) {
  const guard = validateWriteEntry(state, entry)
  if (guard) return null
  switch (entry.kind) {
    case 'sale': {
      const p = productOf(state, entry.productId)
      // Total yang disebut pengguna dicatat PERSIS (S-J): "Jual 3 cup
      // 10 ribu" → tercatat Rp10.000, bukan 3 × Rp3.333 = Rp9.999.
      if (entry.money) {
        const name = p ? ` ${p.name}` : ''
        const perUnit = Math.round(entry.money / entry.units)
        return `Catat penjualan: ${entry.units} ${p?.unit || 'item'}${name} — total ${fmtRp(entry.money)} (±${fmtRp(perUnit)}/${p?.unit || 'item'})?`
      }
      const price = entry.packagingPrice || sellPrice(state, entry.productId)
      const total = entry.units * price
      const name = p ? ` ${p.name}` : ''
      const pkg = entry.packagingName ? ` kemasan ${entry.packagingName}` : ''
      return `Catat penjualan: ${entry.units} ${p?.unit || 'item'}${name}${pkg} × ${fmtRp(price)} = ${fmtRp(total)}?`
    }
    case 'purchase': {
      const ing = ingredientById(state, entry.ingredientId)
      const oldPrice = ing ? Number(ing.buyPrice) || 0 : 0
      let s = `Beli ${entry.ingredientName} ${fmtStock(entry.qty, entry.unit)}`
      if (entry.money) s += ` seharga ${fmtRp(entry.money)}`
      s += '?'
      if (entry.money && entry.qty > 0) {
        const newPrice = Math.round((entry.money / entry.qty) * 100) / 100
        s += `\nHarga beli jadi Rp${String(newPrice).replace('.', ',')}/${entry.unit} (sebelumnya Rp${String(oldPrice).replace('.', ',')}).`
      }
      return s
    }
    case 'produce': {
      const p = productOf(state, entry.productId)
      const modal = currentBatchCost(state, entry.productId) * entry.batches
      const size = p?.batchSize || 1
      const units = entry.batches * size
      let s = `Produksi ${entry.batches} batch${p ? ` ${p.name}` : ''} (${units} ${p?.unit || 'item'}), modal ±${fmtRp(modal)}?`
      if (entry.requestedUnits && entry.requestedUnits % size !== 0) {
        s += `\n(${entry.requestedUnits} ${p?.unit || 'item'} dibulatkan ke ${units} — resep dibuat per ${size} ${p?.unit || 'item'}.)`
      }
      return s
    }
    case 'delete_last_sale': {
      const last = findLastSale(state)
      if (!last) return null
      const total = (Number(last.sale.units) || 0) * (Number(last.sale.price) || 0)
      const p = productById(state, last.batch.productId)
      return `Hapus penjualan terakhir: ${last.sale.units} ${p?.unit || 'item'} = ${fmtRp(total)} (${last.sale.date || last.batch.date})?`
    }
    default:
      return null
  }
}

// ── Eksekusi satu entry ───────────────────────────────────────────────
function executeWrite(state, entry) {
  const guard = validateWriteEntry(state, entry)
  if (guard) return { state, reply: guard }
  switch (entry.kind) {
    case 'sale': {
      const p = productOf(state, entry.productId)
      // Total eksplisit (S-J) diteruskan ke recordSaleFifo supaya total
      // tercatat = total yang disebut pengguna, bukan hasil pembulatan
      // harga/unit. recordSaleFifo memecah lintas batch (FIFO) secara atomik.
      const r = recordSaleFifo(state, {
        productId: p.id, units: entry.units,
        total: entry.money || null,
        packagingId: entry.packagingId || null,
      })
      if (r.error) return { state, reply: r.error }
      const nextState = r.state
      const total = r.total
      const ready = readyCupsOf(nextState, p.id)
      let reply = `Sudah dicatat: jual ${entry.units} ${entry.packagingName ? entry.packagingName.toLowerCase() + ' ' : ''}${p.unit} = ${fmtRp(total)}. Sisa ${p.name} siap jual ${ready} ${p.unit}.`
      if (ready > 0 && ready <= 10) reply += ' Stok siap jual menipis — produksi lagi yuk?'
      if (ready === 0) reply += ' Siap jual habis — produksi dulu sebelum jualan lagi.'
      return { state: nextState, reply }
    }
    case 'purchase': {
      const r = recordPurchase(state, entry.ingredientId, entry.qty, entry.money)
      if (r.error) return { state, reply: r.error }
      const ing = ingredientById(r.state, entry.ingredientId)
      const b = batchesFromIngredient(r.state, entry.ingredientId)
      let reply = `Sudah dicatat: beli ${entry.ingredientName} ${fmtStock(entry.qty, entry.unit)}`
      if (entry.money) reply += ` seharga ${fmtRp(entry.money)}`
      reply += `. Stok ${entry.ingredientName} sekarang ${fmtStock(ing.stock, ing.unit)}`
      if (b !== null) reply += ` — cukup untuk ~${b} batch`
      reply += '.'
      return { state: r.state, reply }
    }
    case 'produce': {
      const p = productOf(state, entry.productId)
      const r = recordBatch(state, p ? p.id : null, entry.batches)
      if (r.error) return { state, reply: r.error }
      const left = readyCupsOf(r.state, p.id)
      let reply = `Sudah dicatat: produksi ${entry.batches} batch (${entry.batches * (p?.batchSize || 1)} ${p?.unit || 'item'}), modal ${fmtRp(r.modal)}. Siap jual sekarang ${left} ${p?.unit || 'item'}.`
      if (r.warnings && r.warnings.length > 0) reply += `\nCatatan takaran: ${r.warnings.join(' ')}`
      const thin = stockReminders(r.state)
      if (thin.length > 0) reply += '\n' + thin.join('\n')
      return { state: r.state, reply }
    }
    case 'delete_last_sale': {
      const last = findLastSale(state)
      if (!last) return { state, reply: 'Belum ada penjualan yang bisa dihapus.' }
      const r = deleteSale(state, last.batchId, last.saleIndex)
      if (r.error) return { state, reply: r.error }
      const total = (Number(last.sale.units) || 0) * (Number(last.sale.price) || 0)
      const p = productById(state, last.batch.productId)
      return { state: r.state, reply: `Sudah dihapus: penjualan ${last.sale.units} ${p?.unit || 'item'} (${fmtRp(total)}). Siap jual kembali ${formatUnitCounts(readyUnitsByUnit(r.state))}.` }
    }
    default:
      return { state, reply: '' }
  }
}

function answerQuery(state, entry, catalog) {
  const today = todayStr()
  switch (entry.kind) {
    case 'profit_today': {
      const revenue = getTodayRevenue(state)
      const profit = getTodayProfit(state)
      let reply = `Hari ini: jual ${todayUnitsLabel(state)}, omzet ${fmtRp(revenue)}, laba ${fmtRp(profit)}.`
      const unrec = unrecoveredCost(state, today)
      if (unrec > 0) reply += `\nModal ${fmtRp(unrec)} masih jadi stok (belum kembali), bukan rugi.`
      return reply
    }
    // Rujukan waktu relatif — hitung dari TANGGAL PENJUALAN pada hari/
    // rentang yang diminta (salesOnDate / rangeSummary), bukan hari ini.
    case 'profit_yesterday': {
      const date = todayStr(-1)
      const revenue = dailyRevenue(state, date)
      const profit = dailyProfit(state, date)
      return `Kemarin: jual ${unitsLabelOnDate(state, date)}, omzet ${fmtRp(revenue)}, laba ${fmtRp(profit)}.`
    }
    case 'profit_last_week': {
      // Rolling 7 hari (bukan minggu kalender) — rentang tanggal SELALU
      // ditampilkan supaya label "Minggu lalu" tidak menyesatkan (S-P).
      const start = todayStr(-7)
      const end = todayStr(-1)
      const s = rangeSummary(state, start, end)
      const range = `${shortDayMonth(start)}–${shortDayMonth(end)}`
      return `Minggu lalu (7 hari lalu, ${range}): jual ${unitsLabelInRange(state, start, end)}, omzet ${fmtRp(s.revenue)}, laba ${fmtRp(s.profit)}.`
    }
    case 'profit_month': {
      const start = `${today.slice(0, 8)}01`
      const s = rangeSummary(state, start, today)
      return `Bulan ini: jual ${unitsLabelInRange(state, start, today)}, omzet ${fmtRp(s.revenue)}, laba ${fmtRp(s.profit)}.`
    }
    case 'profit_last_month': {
      const now = new Date()
      const first = new Date(now.getFullYear(), now.getMonth() - 1, 1)
      const last = new Date(now.getFullYear(), now.getMonth(), 0)
      const s = rangeSummary(state, isoDate(first), isoDate(last))
      return `Bulan lalu: jual ${unitsLabelInRange(state, isoDate(first), isoDate(last))}, omzet ${fmtRp(s.revenue)}, laba ${fmtRp(s.profit)}.`
    }
    case 'ready': {
      const p = productOf(state, entry.productId)
      if (!p) return 'Belum ada produk di toko.'
      const n = readyCupsOf(state, p.id)
      if (n <= 0) return `${p.name} belum ada yang siap jual. Produksi dulu — coba "Produksi 1 batch".`
      return `${p.name} siap jual ${n} ${p.unit}.`
    }
    case 'summary_today':
      return fullDailySummary(state)
    case 'profit_week': {
      const week = last7Days(state)
      const rev = week.reduce((s, d) => s + d.revenue, 0)
      const profit = week.reduce((s, d) => s + d.profit, 0)
      const units = week.reduce((s, d) => s + d.unitsSold, 0)
      const best = [...week].sort((a, b) => b.profit - a.profit)[0]
      let reply = `7 hari terakhir: jual ${unitsLabelInRange(state, todayStr(-6), today)}, omzet ${fmtRp(rev)}, laba ${fmtRp(profit)}.`
      if (units > 0 && best) reply += `\nHari terbaik: ${best.label} (laba ${fmtRp(best.profit)}).`
      return reply
    }
    case 'stock': {
      const ing = ingredientById(state, entry.ingredientId)
      if (!ing) return 'Bahan itu tidak ada di Stok.'
      if (Number(ing.stock) <= 0) return `${ing.name} habis — beli dulu sebelum produksi.`
      const b = batchesFromIngredient(state, ing.id)
      let reply = `${ing.name} sisa ${fmtStock(ing.stock, ing.unit)}`
      if (b !== null) reply += ` — cukup untuk ~${b} batch`
      reply += '.'
      if (Number(ing.stock) <= Number(ing.minStock)) reply += ' Stok sudah di bawah ambang minimum.'
      return reply
    }
    case 'stock_low': {
      const low = getLowStock(state)
      if (low.length === 0) return 'Semua stok aman — tidak ada yang habis atau menipis.'
      const empty = low.filter((i) => Number(i.stock) <= 0)
      const thin = low.filter((i) => Number(i.stock) > 0)
      const parts = []
      if (empty.length > 0) parts.push(`Habis: ${empty.map((i) => i.name).join(', ')}`)
      if (thin.length > 0) {
        parts.push(`Menipis: ${thin.map((i) => `${i.name} (${fmtStock(i.stock, i.unit)})`).join(', ')}`)
      }
      return parts.join('\n') + '.'
    }
    case 'stock_all': {
      const list = (state.ingredients || []).map((i) => `• ${i.name}: ${fmtStock(i.stock, i.unit)}`).join('\n')
      return list || 'Belum ada bahan di Stok.'
    }
    case 'unsold': {
      const open = (state.batches || []).filter((b) => remainingUnits(b) > 0)
      if (open.length === 0) return 'Tidak ada yang siap jual. Produksi dulu — coba "Produksi 1 batch".'
      const lines = open.map((b) => {
        const bp = productById(state, b.productId)
        return `• Batch ${b.date}${bp ? ` (${bp.name})` : ''}: sisa ${remainingUnits(b)} ${bp?.unit || 'item'}`
      })
      return `Batch yang belum habis terjual:\n${lines.join('\n')}\nTotal siap jual: ${formatUnitCounts(readyUnitsByUnit(state))}.`
    }
    case 'wasteful': {
      const top = mostWasteful(state, 3)
      if (top.length === 0) return 'Belum ada produksi yang tercatat, jadi aku belum bisa menghitung bahan paling boros.'
      const lines = top.map((x, i) => `${i + 1}. ${x.ingredient.name} — ${fmtRp(x.cost)}`)
      return `Bahan paling boros (total modal yang sudah terpakai di semua batch):\n${lines.join('\n')}`
    }
    case 'clarify': {
      const what = entry.field === 'product' ? 'produk' : 'bahan'
      return (
        `Maksudmu ${what} yang mana?\n` +
        entry.options.map((o) => `• ${o.name}`).join('\n') +
        '\n(Tulis lagi dengan nama lengkapnya.)'
      )
    }
    case 'help': {
      const ex = buildExamples(catalog)
      return (
        'Aku bisa bantu ini:\n' +
        ex.map((e) => `• "${e}"`).join('\n')
      )
    }
    case 'greeting': {
      const profile = getBusinessProfile(state)
      return `Halo! Aku Agen — asisten jualan${profile?.name ? ` ${profile.name}` : ''}.\n${dailySummary(state)}\nCoba ketik "Laba hari ini berapa?" atau ketuk chip contoh di bawah.`
    }
    default:
      return ''
  }
}

// ── Titik masuk utama ─────────────────────────────────────────────────
/**
 * Proses satu pesan pengguna.
 * @returns {{ state, messages: string[], pending: Array|null }}
 *   messages — balasan bot yang langsung ditampilkan (teks saja).
 *   pending — entry tulis yang menunggu konfirmasi ("Ya, simpan" di AgenTab).
 *   state — TIDAK berubah kalau masih ada pending; berubah kalau hanya ada
 *   perintah baca / eksekusi langsung.
 */
export function handleAgentMessage(state, text) {
  const catalog = buildCatalog(state)
  const { entries, unknowns } = parseMessage(text, catalog)
  const messages = []
  const nextState = state
  const pending = []

  for (const e of entries) {
    if (WRITE_KINDS.has(e.kind)) {
      const guard = validateWriteEntry(nextState, e)
      if (guard) {
        messages.push(guard)
        continue
      }
      const preview = previewEntry(nextState, e)
      if (preview === null && e.kind === 'delete_last_sale') {
        messages.push('Belum ada penjualan yang bisa dihapus.')
      } else if (preview) {
        pending.push(e)
        messages.push(preview)
      }
    } else {
      messages.push(answerQuery(nextState, e, catalog))
    }
  }

  for (const u of unknowns) {
    messages.push(
      `Maaf, aku belum paham "${u.raw}".${u.reason ? ` ${u.reason}` : ''}\nCoba salah satu ini:\n• ${buildExamples(catalog).slice(0, 3).join('\n• ')}`,
    )
  }

  if (entries.length === 0 && unknowns.length === 0) {
    messages.push(
      `Maaf, aku belum paham.\nCoba salah satu ini:\n• ${buildExamples(catalog).slice(0, 3).join('\n• ')}`,
    )
  }

  return { state: nextState, messages, pending: pending.length > 0 ? pending : null }
}

/** Eksekusi entry yang sudah dikonfirmasi pengguna ("Ya, simpan"). */
export function confirmPending(state, pendingEntries) {
  const messages = []
  let nextState = state
  for (const e of pendingEntries || []) {
    const r = executeWrite(nextState, e)
    nextState = r.state
    if (r.reply) messages.push(r.reply)
  }
  return { state: nextState, messages }
}
