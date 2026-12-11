// ── JualanKu v2 — penyimpanan lokal + ekspor ─────────────────────────
// Key BARU "jualanku.v2": state v1 TIDAK diwarisi — v2 mulai dari nol.
// Tidak ada migrasi dari v1 (sengaja): data v1 tetap utuh di key lamanya.

import { defaultState, demoState, formatReceiptText, getBusiness, PRESET_BUSINESS, PRESET_PACKAGINGS, TEKNIK_KEMBANG_TAHU, waLink } from './data.js'
import { batchCost, batchRevenue, bonList, fmtDate, fmtRp, isResaleProduct, realizedAvgPrice } from './calc.js'
import {
  buyIngredient, buyProduct, closeDay, deleteBatch, deleteIngredient, deleteProduct, deleteSale, editSale,
  markBonPaid, markDirectBonPaid, produceBatches, recordSale as opsRecordSale, recordSaleFifo,
  saveBusiness, saveIngredient, saveProduct, saveProfile, setIngredientStock,
  updateBonDueDate, updateDirectBonDueDate,
} from './ops.js'
import {
  dailyBon, dailyCost, dailyHppPerCup, dailyHppPerUnit, dailyProfit, dailyProfitPerCup,
  dailyProfitPerUnit, dailyRevenue, dailyUnitsSold, ingredientById, lowStock, remainingUnits,
  todayStr as calcTodayStr,
} from './calc.js'

export const STATE_KEY = 'jualanku.v2'

/** Normalisasi state lama (mis. tersimpan sebelum profil usaha ada):
 *  lengkapi business default (state lama dengan `profile` tetap dibaca),
 *  mode resep default 'perBatch', dan langkahTimbang default 1.
 *  Tidak mengubah angka/batches yang ada. */
export function normalizeState(parsed) {
  const rawBusiness = parsed.business || parsed.profile
  const business = rawBusiness && typeof rawBusiness.name === 'string' && rawBusiness.name.trim()
    ? { ...PRESET_BUSINESS, ...rawBusiness }
    : { ...PRESET_BUSINESS }
  // Migrasi kemasan (11 Des 2026): produk preset lama belum punya
  // packagings → beri Plastik Rp5.000/Cup Rp7.000, keluarkan cup dari
  // resep (kemasan dipotong saat jualan, batch lama tidak berubah),
  // tambah bahan plastik kemasan bila belum ada. Data bos tidak diubah
  // selain kelengkapan ini.
  let ingredients = (parsed.ingredients || []).map((i) => ({
    ...i,
    langkahTimbang: Math.max(1, Number(i.langkahTimbang) || 1),
  }))
  const needsPackaging = (parsed.products || []).some(
    (p) => p.id === 'prod-kembang-tahu' && !Array.isArray(p.packagings))
  if (needsPackaging && !ingredients.some((i) => i.id === 'ing-plastik')) {
    ingredients = [...ingredients,
      { id: 'ing-plastik', name: 'Plastik kemasan', unit: 'set', stock: 40, minStock: 10, buyPrice: 200, langkahTimbang: 1 }]
  }
  return {
    ...parsed,
    demo: parsed.demo === true,
    chat: Array.isArray(parsed.chat) ? parsed.chat.slice(-100) : [],
    business,
    products: (parsed.products || []).map((p) => {
      const migrate = p.id === 'prod-kembang-tahu' && !Array.isArray(p.packagings)
      return {
        ...p,
        stock: Number(p.stock) || 0,
        buyPrice: Number(p.buyPrice) || 0,
        ...(migrate ? {
          packagings: PRESET_PACKAGINGS.map((pk) => ({ ...pk })),
          technique: String(p.technique || '').includes('termos vacuum')
            ? p.technique : TEKNIK_KEMBANG_TAHU,
        } : {}),
        recipe: (p.recipe || [])
          .filter((r) => !(migrate && r.ingredientId === 'ing-cup'))
          .map((r) => ({
            ...r,
            mode: r.mode === 'perUnit' ? 'perUnit' : 'perBatch',
          })),
      }
    }),
    ingredients,
    batches: parsed.batches || [],
    directSales: Array.isArray(parsed.directSales) ? parsed.directSales : [],
    dayCloses: Array.isArray(parsed.dayCloses) ? parsed.dayCloses : [],
  }
}

/** Validasi + normalisasi hasil IMPOR JSON (M2). Mengembalikan
 *  { state, error }: state hasil impor (dinormalisasi) atau error bila
 *  bentuk file bukan state JualanKu v2 yang valid. TIDAK menulis
 *  localStorage — pemanggil yang menyimpan sesudah konfirmasi. */
export function importJson(text) {
  let parsed
  try {
    parsed = JSON.parse(String(text || ''))
  } catch {
    return { state: null, error: 'File bukan JSON yang valid.' }
  }
  if (!parsed || typeof parsed !== 'object') {
    return { state: null, error: 'File bukan data JualanKu yang valid.' }
  }
  if (!Array.isArray(parsed.products) || !Array.isArray(parsed.ingredients) || !Array.isArray(parsed.batches)) {
    return { state: null, error: 'File ini bukan data JualanKu v2 (tidak ada daftar produk/bahan/batch).' }
  }
  if (parsed.products.some((p) => !p || typeof p.name !== 'string')) {
    return { state: null, error: 'Ada produk tanpa nama di file ini — impor dibatalkan.' }
  }
  if (parsed.ingredients.some((i) => !i || typeof i.name !== 'string')) {
    return { state: null, error: 'Ada bahan tanpa nama di file ini — impor dibatalkan.' }
  }
  return { state: normalizeState(parsed), error: '' }
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STATE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (
        parsed &&
        Array.isArray(parsed.products) &&
        Array.isArray(parsed.ingredients) &&
        Array.isArray(parsed.batches)
      ) {
        return normalizeState(parsed)
      }
    }
  } catch {
    // Rusak / tidak bisa dibaca → mulai kosong, jangan crash.
  }
  return defaultState()
}

export function saveState(state) {
  localStorage.setItem(STATE_KEY, JSON.stringify(state))
}

/** Muat data demo (MENIMPA semua data — tombolnya menulis begitu). */
export function loadDemo() {
  const s = demoState()
  saveState(s)
  return s
}

/** Kembalikan ke preset awal — MENIMPA semua data.
 *  Dipakai tombol "Kembalikan ke preset" di Pengaturan (dengan konfirmasi). */
export function loadPreset() {
  const s = defaultState()
  saveState(s)
  return s
}
export const resetToPreset = loadPreset

/** Kembali ke state awal yang kosong (produk + bahan bawaan tetap ada). */
export function clearAll() {
  localStorage.removeItem(STATE_KEY)
  return defaultState()
}

export function exportJson(state) {
  return JSON.stringify(
    { aplikasi: 'JualanKu v2', diekspor: new Date().toISOString(), ...state },
    null,
    2,
  )
}

/**
 * CSV jujur (pemisah ';' — cocok untuk Excel Indonesia).
 * Bagian 1 — per batch: hasil/modal/laba + HARGA RATA-RATA REALIZED
 * (hasil ÷ terjual). TIDAK ada kolom "harga satuan" di sini karena satu
 * batch bisa terjual dengan harga berbeda — harga per penjualan ada di
 * bagian 2, satu baris per penjualan, dengan harganya masing-masing.
 */
export function exportCsv(state) {
  const esc = (s) => String(s ?? '').replace(/;/g, ',').replace(/\n/g, ' ')
  const head = 'tanggal;produk;unit_dibuat;unit_terjual;harga_rata_rata_rp;hasil_rp;modal_rp;laba_rp'
  const rows = (state.batches || []).map((b) => {
    const p = (state.products || []).find((x) => x.id === b.productId)
    const modal = batchCost(b)
    const hasil = batchRevenue(b)
    const modalKemasan = (b.sales || []).reduce((s, sale) => s + (Number(sale.units) || 0) * (Number(sale.packagingCost) || 0), 0)
    return [
      b.date, esc(p ? p.name : b.productId), b.unitsMade, b.unitsSold,
      Math.round(realizedAvgPrice(b)), hasil, modal + modalKemasan, hasil - modal - modalKemasan,
    ].join(';')
  })
  const headSales = '\n\ntanggal_penjualan;produk;unit_terjual;harga_per_unit_rp;total_penjualan_rp'
  const rowsSales = []
  for (const b of state.batches || []) {
    const p = (state.products || []).find((x) => x.id === b.productId)
    if (Array.isArray(b.sales) && b.sales.length > 0) {
      for (const s of b.sales) {
        rowsSales.push(
          [s.date || b.date, esc(p ? p.name : b.productId), s.units, s.price, s.total != null ? s.total : (Number(s.units) || 0) * (Number(s.price) || 0)].join(';'),
        )
      }
    } else if ((Number(b.unitsSold) || 0) > 0) {
      rowsSales.push(
        [b.date, esc(p ? p.name : b.productId), b.unitsSold, b.price, (Number(b.unitsSold) || 0) * (Number(b.price) || 0)].join(';'),
      )
    }
  }
  // Penjualan langsung produk resale (tanpa batch) — barisnya sama.
  for (const s of state.directSales || []) {
    const p = (state.products || []).find((x) => x.id === s.productId)
    rowsSales.push(
      [s.date, esc(p ? p.name : s.productId), s.units, s.price, s.total != null ? s.total : (Number(s.units) || 0) * (Number(s.price) || 0)].join(';'),
    )
  }
  const head2 = '\n\nbahan;satuan;stok;stok_minimum;harga_beli_rp'
  const rows2 = (state.ingredients || []).map((i) =>
    [esc(i.name), esc(i.unit), i.stock, i.minStock, i.buyPrice].join(';'),
  )
  return [head, ...rows, headSales, ...rowsSales, head2, ...rows2].join('\n')
}

export function download(filename, content, mime = 'application/json') {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

// ── API STORE (nama mudah ditebak — dipakai tab UI + tab Agen) ────────
// Semua fungsi di sini murni: terima state, kembalikan { state, error, ... }.
// Builder 2 (Agen) membaca/menulis lewat fungsi-fungsi ini, bukan dengan
// mengutak-atik struktur state langsung.
// GENERIK: nama produk/bahan/satuan dibaca dari state (business/products/
// ingredients) — parser Agen generik memakai getBusinessProfile + productById +
// fungsi di bawah ini, bukan konstanta nama.

export { defaultState, demoState, presetState } from './data.js'
export { getBusiness, getProfile, waLink } from './data.js'

/** Profil usaha dari state (fallback preset). */
export function getBusinessProfile(state) {
  return getBusiness(state)
}

/** Catat penjualan. opts: { units, price?, total?, batchId?, productId?, date?, bon? }
 *  productId opsional — bila diisi, FIFO hanya di batch produk itu.
 *  PRIMITIF SATU BATCH: menolak bila melebihi sisa satu batch; untuk
 *  lintas batch pakai recordSaleFifo(). */
export function recordSale(state, opts) {
  return opsRecordSale(state, opts)
}

/** Catat penjualan lintas batch (FIFO) — lihat ops.recordSaleFifo. */
export function recordSaleFifoFn(state, opts) {
  return recordSaleFifo(state, opts)
}
export { recordSaleFifoFn as recordSaleFifo }

/** Tandai bon lunas (dari batch) — masuk laba/omzet tanggal pelunasan. */
export function payBon(state, batchId, saleIndex, date = null) {
  return markBonPaid(state, batchId, saleIndex, date)
}

/** Tandai bon produk jual-langsung lunas. */
export function payDirectBon(state, saleId, date = null) {
  return markDirectBonPaid(state, saleId, date)
}

/** Ubah jatuh tempo bon (dari batch / produk jual-langsung). */
export function setBonDueDate(state, batchId, saleIndex, dueDate) {
  return updateBonDueDate(state, batchId, saleIndex, dueDate)
}
export function setDirectBonDueDate(state, saleId, dueDate) {
  return updateDirectBonDueDate(state, saleId, dueDate)
}

/** Perlu wizard onboarding? true bila belum ada batch maupun penjualan
 *  langsung sama sekali (toko baru / baru reset). App memakai ini +
 *  flag localStorage 'jualanku.v2.onboarded' (sudah pernah wizard). */
export function needsOnboarding(state) {
  return (state.batches || []).length === 0 && (state.directSales || []).length === 0
}

/** Simpan tutup hari — lihat ops.closeDay. */
export function saveDayClose(state, opts) {
  return closeDay(state, opts)
}

/** Daftar bon belum dibayar (urut jatuh tempo) — lihat calc.bonList. */
export function getBonList(state) {
  return bonList(state)
}

/** Beli produk jual-langsung (tambah stok produk). */
export function buyResaleProduct(state, productId, qtyInUnit, money = null) {
  return buyProduct(state, productId, qtyInUnit, money)
}

/** Catat pembelian bahan. money = total uang yang dibayar (boleh null). */
export function recordPurchase(state, ingredientId, qtyInUnit, money = null) {
  return buyIngredient(state, ingredientId, qtyInUnit, money)
}

/** Catat produksi batch. batches = jumlah batch utuh.
 *  productId boleh null/undefined → produk default (produk pertama).
 *  usageOverride = takaran manual (sudah divalidasi) atau null = skala resep. */
export function recordBatch(state, productId, batches, usageOverride = null) {
  return produceBatches(state, productId, batches, usageOverride)
}

/** Stok satu bahan (angka) — null kalau bahan tidak ada. */
export function getStock(state, ingredientId) {
  const ing = ingredientById(state, ingredientId)
  return ing ? Number(ing.stock) || 0 : null
}

/** Satu bahan lengkap (nama, satuan, stok, stok minimum, harga beli). */
export function getIngredient(state, ingredientId) {
  return ingredientById(state, ingredientId) || null
}

/** Laba hari ini (Rp, dari unit TERJUAL hari ini saja). */
export function getTodayProfit(state) {
  return dailyProfit(state, calcTodayStr())
}

/** Omzet (hasil jualan) hari ini. */
export function getTodayRevenue(state) {
  return dailyRevenue(state, calcTodayStr())
}

/** Cup terjual hari ini. */
export function getTodayUnits(state) {
  return dailyUnitsSold(state, calcTodayStr())
}

/** Modal cup terjual hari ini. */
export function getTodayCost(state) {
  return dailyCost(state, calcTodayStr())
}

/** HPP per cup hari ini (0 bila belum ada yang laku). */
export function getTodayHppPerCup(state) {
  return dailyHppPerCup(state, calcTodayStr())
}

/** Alias generik HPP per unit hari ini. */
export function getTodayHppPerUnit(state) {
  return dailyHppPerUnit(state, calcTodayStr())
}

/** Laba per cup hari ini (0 bila belum ada yang laku). */
export function getTodayProfitPerCup(state) {
  return dailyProfitPerCup(state, calcTodayStr())
}

/** Alias generik laba per unit hari ini. */
export function getTodayProfitPerUnit(state) {
  return dailyProfitPerUnit(state, calcTodayStr())
}

/** Nilai bon (belum dibayar) hari ini. */
export function getTodayBon(state) {
  return dailyBon(state, calcTodayStr())
}

/** Unit siap jual (semua batch, semua produk) — productId opsional untuk
 *  satu produk saja. Termasuk stok produk jual-langsung (tanpa resep). */
export function getReadyUnits(state, productId = null) {
  const batchReady = (state.batches || [])
    .filter((b) => !productId || b.productId === productId)
    .reduce((s, b) => s + remainingUnits(b), 0)
  const resaleReady = (state.products || [])
    .filter((p) => (!productId || p.id === productId) && isResaleProduct(p))
    .reduce((s, p) => s + (Number(p.stock) || 0), 0)
  return batchReady + resaleReady
}

/** Unit produk default yang sudah jadi dan siap jual (semua batch).
 *  NOTE: nama lama (deprecated) — kode baru pakai getReadyUnits. */
export function getReadyCups(state) {
  return getReadyUnits(state)
}

/** Bahan yang stoknya menipis (stok <= stok minimum). */
export function getLowStock(state) {
  return lowStock(state)
}

export { buyProduct, closeDay, deleteBatch, deleteIngredient, deleteProduct, deleteSale, editSale, markBonPaid, markDirectBonPaid, saveBusiness, saveIngredient, saveProduct, saveProfile, setIngredientStock }

/**
 * Teks struk satu penjualan — GENERIK: nama usaha + tagline + nomor WA
 * dibaca dari business state, nama produk + satuan dari produk batch itu.
 * buildReceiptText(state, batchId, saleIndex) → string.
 * Bila batch belum punya ledger penjualan tapi sudah terjual, dipakai
 * agregat unitsSold × price batch.
 */
export function buildReceiptText(state, batchId, saleIndex = 0) {
  const business = getBusiness(state)
  const batch = (state.batches || []).find((b) => b.id === batchId)
  if (!batch) return ''
  const product = (state.products || []).find((p) => p.id === batch.productId)
  const sale = (batch.sales || [])[saleIndex]
  const units = sale ? Number(sale.units) || 0 : Number(batch.unitsSold) || 0
  const price = sale ? Number(sale.price) || 0 : Number(batch.price) || 0
  const total = sale?.total != null ? Number(sale.total) || 0 : units * price
  const date = sale?.date || batch.date || calcTodayStr()
  // B3: struk memakai template yang bisa diedit di Pengaturan (tanpa
  // watermark aplikasi — hanya nama usaha).
  return formatReceiptText(business.receiptTemplate, {
    nama: business.name,
    tagline: business.tagline,
    tanggal: `${date} (${fmtDate(date)})`,
    item: `${units} ${product?.unit ?? 'unit'} ${product?.name ?? ''} x ${fmtRp(price)} = ${fmtRp(total)}`,
    total: fmtRp(total),
    bon: sale?.bon ? 'Status: BON (belum dibayar)' : '',
    wa: business.waDisplay || '',
  })
}
