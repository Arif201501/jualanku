// ── JualanKu v2 — hitungan uang, modal, laba (murni, tanpa DOM) ──────
// Semua angka di sini deterministik dan diuji di tests/calc.test.js.
// GENERIK: tidak ada nama produk/bahan yang di-hardcode di sini — semua
// nama, satuan, dan harga dibaca dari state (produk/bahan/preset data.js).
//
// Aturan uang yang dikunci:
//  - Modal batch di-SNAPSH0T saat produksi: batchCost() HANYA membaca
//    buyPrice yang tersimpan di tiap baris usage batch itu. Harga beli
//    di Stok TIDAK PERNAH dipakai untuk batch yang sudah ada — jadi edit
//    harga beli atau hapus bahan tidak mengubah modal/laba batch lama.
//  - Laba harian dihitung dari unit yang TERJUAL pada tanggal itu
//    (tanggal penjualan, bukan tanggal batch). Batch yang dibuat tapi
//    belum terjual tidak membebani laba hari itu; modalnya yang belum
//    kembali tampil terpisah sebagai "modal belum kembali".
//  - Rupiah minus ditulis "−Rp4.751" (tanda minus U+2212 di DEPAN Rp),
//    bukan "Rp-4.751".
//  - Peringatan margin: HPP/unit >= 70% harga jual rata-rata (rasio,
//    bukan angka Rupiah tetap) — lihat MARGIN_WARN_RATIO + hppWarning().

export function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/** Tanggal lokal 'YYYY-MM-DD', opsional geser N hari. */
export function todayStr(offsetDays = 0) {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** Tanggal ISO 'YYYY-MM-DD' digeser N hari dari tanggal ISO yang diberi. */
export function addDaysStr(iso, days) {
  const [y, m, d] = String(iso || '').split('-').map(Number)
  if (!y || !m || !d) return iso
  const dt = new Date(y, m - 1, d + (Number(days) || 0))
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

export function fmtDate(iso) {
  if (!iso) return '—'
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return iso
  return new Date(y, m - 1, d).toLocaleDateString('id-ID', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  })
}

export function fmtDateShort(iso) {
  if (!iso) return '—'
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return iso
  return new Date(y, m - 1, d).toLocaleDateString('id-ID', {
    weekday: 'short', day: 'numeric', month: 'short',
  })
}

/** Rupiah bulat. Negatif: "−Rp4.751" — minus di depan Rp.
 *  Non-finite (Infinity/NaN, mis. pembagian nol di Agen) → "Rp0",
 *  jangan pernah "Rp∞". */
export function fmtRp(n) {
  const raw = Number(n)
  if (!Number.isFinite(raw)) return 'Rp0'
  const v = Math.round(raw)
  const abs = Math.abs(v).toLocaleString('id-ID')
  return v < 0 ? `−Rp${abs}` : `Rp${abs}`
}

/** Rupiah tanpa pembulatan (harga beli per satuan, mis. Rp24,4/gram). */
export function fmtRpExact(n) {
  const v = Number(n) || 0
  return `Rp${v.toLocaleString('id-ID', { maximumFractionDigits: 2 })}`
}

/** Angka >= 0; bukan-angka / negatif / pecahan aneh → 0. */
export function nonNeg(v) {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : 0
}

/** Clamp bilangan bulat >= 0 (jumlah cup, batch, stok). */
export function nonNegInt(v) {
  return Math.floor(nonNeg(v))
}

export function ingredientById(state, id) {
  return (state.ingredients || []).find((i) => i.id === id)
}

export function productById(state, id) {
  return (state.products || []).find((p) => p.id === id)
}

/** Produk default = produk pertama (dipakai bila productId tidak disebut). */
export function defaultProduct(state) {
  return (state.products || [])[0] || null
}

/** Satuan produk default (fallback 'unit' bila belum ada produk). */
export function defaultUnit(state) {
  return defaultProduct(state)?.unit || 'unit'
}

/**
 * Mode skala satu baris resep: 'perBatch' (qty = per 1 batch penuh) atau
 * 'perUnit' (qty = per 1 unit jual). Baris lama tanpa mode = 'perBatch'.
 */
export function recipeMode(row) {
  return row?.mode === 'perUnit' ? 'perUnit' : 'perBatch'
}

/**
 * Kelipatan timbang minimal (langkahTimbang) yang berlaku untuk satu baris
 * resep: dari baris resep dulu, lalu dari bahannya, lalu default 1.
 * Contoh preset: satu bahan punya langkahTimbang 4 (gram).
 */
export function effectiveStep(row, ingredient) {
  const fromRow = Number(row?.langkahTimbang)
  if (Number.isFinite(fromRow) && fromRow > 0) return fromRow
  const fromIng = Number(ingredient?.langkahTimbang)
  if (Number.isFinite(fromIng) && fromIng > 0) return fromIng
  return 1
}

/** Cari bahan untuk satu baris resep dari state ATAU daftar bahan mentah. */
export function ingredientForRow(row, stateOrIngredients) {
  const list = Array.isArray(stateOrIngredients)
    ? stateOrIngredients
    : stateOrIngredients?.ingredients || []
  return list.find((i) => i.id === row?.ingredientId)
}

/**
 * Modal satu batch = Σ usage.qty × usage.buyPrice (SNAPSHOT saat produksi).
 * Tidak ada fallback ke harga Stok: batch v2 selalu membawa snapshot-nya,
 * jadi hapus bahan pun tidak bisa membuat modal lama jadi Rp0.
 * Baris dengan buyPrice null (bahan tak dikenal saat snapshot — hanya
 * mungkin di state legacy/impor, karena produksi v2 menolaknya) dihitung
 * Rp0 di sini, TAPI batch-nya ditandai "modal tidak lengkap" lewat
 * isBatchCostIncomplete() — jangan pernah diam-diam menggelembungkan laba.
 */
export function batchCost(batch) {
  const sum = (batch.usage || []).reduce(
    (s, u) => s + (Number(u.qty) || 0) * (Number(u.buyPrice) || 0),
    0,
  )
  return Math.round(sum)
}

/** true bila ada baris usage yang buyPrice-nya tidak tercatat (null/
 *  undefined) — modal batch ini TIDAK LENGKAP, labanya jangan dipercaya
 *  mentah-mentah. Dipakai UI untuk menampilkan peringatan, bukan angka. */
export function isBatchCostIncomplete(batch) {
  return (batch.usage || []).some((u) => u.buyPrice === null || u.buyPrice === undefined)
}

/** Modal per unit jadi satu batch (dari snapshot). */
export function batchUnitCost(batch) {
  const made = Number(batch.unitsMade) || 0
  if (made <= 0) return 0
  return batchCost(batch) / made
}

/** Baris usage + harga beli snapshot untuk batch baru.
 *  Bahan yang TIDAK DITEMUKAN di Stok → buyPrice: null (BUKAN 0):
 *  pemanggil wajib menolak/menandai, jangan diam-diam menganggap gratis.
 *  validateUsage() menolak bahan tak dikenal sebelum snapshot dipakai
 *  produksi; isBatchCostIncomplete() menandai state legacy yang lolos. */
export function snapshotUsage(usage, state) {
  return (usage || []).map((u) => {
    const ing = ingredientById(state, u.ingredientId)
    return {
      ingredientId: u.ingredientId,
      qty: Number(u.qty) || 0,
      buyPrice: ing ? Number(ing.buyPrice) || 0 : null,
    }
  })
}

/** Kemasan produk (mis. Plastik Rp5.000 / Cup Rp7.000 dari batch sama).
 *  Produk tanpa packagings → [] (perilaku lama, satu harga). */
export function productPackagings(product) {
  return Array.isArray(product?.packagings) ? product.packagings.filter((p) => p && p.id) : []
}
export function packagingById(product, packagingId) {
  const list = productPackagings(product)
  if (!list.length) return null
  return list.find((p) => p.id === packagingId) || list[0]
}

/** Produk jual-langsung (resale): produk TANPA resep — punya stok +
 *  buyPrice sendiri, dijual tanpa produksi. Produk ber-resep bukan resale. */
export function isResaleProduct(product) {
  return Boolean(product) && (product.recipe || []).length === 0
}

/** Hasil jualan satu batch = Σ penjualan. Penjualan yang menyebut total
 *  eksplisit (s.total, dari Agen "Jual 3 cup 10 ribu") memakai total itu —
 *  bukan units × price yang dibulatkan — supaya uang tercatat = uang disebut. */
export function batchRevenue(batch) {
  if (Array.isArray(batch.sales) && batch.sales.length > 0) {
    return batch.sales.reduce(
      (s, sale) => s + (sale.total != null ? Number(sale.total) || 0 : (Number(sale.units) || 0) * (Number(sale.price) || 0)),
      0,
    )
  }
  return (Number(batch.unitsSold) || 0) * (Number(batch.price) || 0)
}

/** Laba batch penuh (hasil − modal penuh). Bukan laba harian — lihat
 *  dailyProfit: batch yang belum laku semua tetap "rugi" di sini karena
 *  modal penuh sudah keluar, tapi cup sisanya masih stok yang bisa dijual. */
export function batchProfit(batch) {
  const packagingCost = (batch.sales || []).reduce(
    (s, sale) => s + (Number(sale.units) || 0) * (Number(sale.packagingCost) || 0), 0)
  return batchRevenue(batch) - batchCost(batch) - packagingCost
}

/** Unit yang masih bisa dijual dari satu batch. */
export function remainingUnits(batch) {
  return Math.max(0, (Number(batch.unitsMade) || 0) - (Number(batch.unitsSold) || 0))
}

/** Harga rata-rata yang benar-benar diterima per cup (realized).
 *  Batch multi-harga tidak punya "harga satuan" tunggal — rata-rata
 *  inilah angka jujurnya. 0 kalau belum ada yang terjual. */
export function realizedAvgPrice(batch) {
  const sold = Number(batch.unitsSold) || 0
  if (sold <= 0) return 0
  return batchRevenue(batch) / sold
}

/**
 * Penjualan pada tanggal tertentu — dari TANGGAL PENJUALAN, bukan tanggal
 * batch. Batch dibuat kemarin dan laku hari ini masuk ke hari ini.
 * HANYA penjualan yang SUDAH DIBAYAR yang masuk (bon belum dibayar
 * dikeluarkan dari laba/omzet — lihat dailyBon/bonList). Bon yang sudah
 * dilunasi masuk pada TANGGAL PELUNASAN (paidDate), bukan tanggal jual.
 * Mengembalikan [{ batch, units, price, costPerUnit, total }].
 * Opsi { includeBon: true } menyertakan bon belum dibayar (untuk daftar
 * bon, bukan untuk hitungan laba).
 *
 * FALLBACK LEGACY (disengaja, untuk data lama): batch tanpa array `sales`
 * tapi unitsSold > 0 memakai `b.date` sebagai tanggal jual — tanggal jual
 * sebenarnya untuk data legacy itu tidak diketahui, jadi ini perkiraan
 * (tanggal batch), bukan tanggal jual yang tercatat. Semua penjualan v2
 * menulis ledger `sales` bertanggal, jadi fallback ini tidak terpicu di
 * data v2 normal.
 */
export function salesOnDate(state, dateStr, { includeBon = false } = {}) {
  const out = []
  const effectiveDate = (s, b) => s.paidDate || s.date || b.date
  for (const b of state.batches || []) {
    if (Array.isArray(b.sales) && b.sales.length > 0) {
      for (const s of b.sales) {
        if (s.bon && !includeBon) continue
        if (effectiveDate(s, b) === dateStr) {
          out.push({
            batch: b, units: Number(s.units) || 0, price: Number(s.price) || 0,
            packaging: s.packaging || null, packagingName: s.packagingName || '',
            costPerUnit: batchUnitCost(b) + (Number(s.packagingCost) || 0),
            total: s.total != null ? Number(s.total) || 0 : (Number(s.units) || 0) * (Number(s.price) || 0),
          })
        }
      }
    } else if ((Number(b.unitsSold) || 0) > 0 && b.date === dateStr) {
      out.push({ batch: b, units: Number(b.unitsSold), price: Number(b.price) || 0, costPerUnit: batchUnitCost(b), total: (Number(b.unitsSold) || 0) * (Number(b.price) || 0) })
    }
  }
  // Penjualan langsung produk resale (tanpa batch) — tercatat di
  // state.directSales, modal/unit = buyPrice produk saat penjualan.
  for (const s of state.directSales || []) {
    if (s.bon && !includeBon) continue
    if (effectiveDate(s, { date: s.date }) === dateStr) {
      const units = Number(s.units) || 0
      out.push({
        batch: { id: `direct-${s.id || ''}`, productId: s.productId, usage: [], unitsMade: units, unitsSold: units, price: Number(s.price) || 0 },
        units, price: Number(s.price) || 0, costPerUnit: Number(s.buyPrice) || 0,
        total: s.total != null ? Number(s.total) || 0 : units * (Number(s.price) || 0),
      })
    }
  }
  return out
}

/** Daftar bon (piutang) yang BELUM dibayar, urut jatuh tempo terdekat.
 *  Tiap item: { batchId, saleIndex, sale, product, total, dueDate, date,
 *  direct } — direct=true bila penjualan resale (bukan dari batch). */
export function bonList(state) {
  const out = []
  for (const b of state.batches || []) {
    ;(b.sales || []).forEach((s, i) => {
      if (!s.bon) return
      const p = productById(state, b.productId)
      out.push({
        batchId: b.id, saleIndex: i, sale: s, product: p, direct: false,
        total: s.total != null ? Number(s.total) || 0 : (Number(s.units) || 0) * (Number(s.price) || 0),
        date: s.date || b.date, dueDate: s.dueDate || null,
      })
    })
  }
  for (const s of state.directSales || []) {
    if (!s.bon) continue
    const p = productById(state, s.productId)
    out.push({
      batchId: null, saleIndex: -1, sale: s, product: p, direct: true,
      total: s.total != null ? Number(s.total) || 0 : (Number(s.units) || 0) * (Number(s.price) || 0),
      date: s.date, dueDate: s.dueDate || null,
    })
  }
  out.sort((a, b) => String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')))
  return out
}

/** Laba hari itu = hasil penjualan (YANG SUDAH DIBAYAR) hari itu −
 *  modal unit TERJUAL hari itu. Bon belum dibayar TIDAK masuk. */
export function dailyProfit(state, dateStr) {
  const sales = salesOnDate(state, dateStr)
  const revenue = sales.reduce((s, e) => s + (e.total ?? e.units * e.price), 0)
  const cost = sales.reduce((s, e) => s + e.units * (e.costPerUnit ?? batchUnitCost(e.batch)), 0)
  return Math.round(revenue - Math.round(cost))
}

export function dailyRevenue(state, dateStr) {
  return salesOnDate(state, dateStr).reduce((s, e) => s + (e.total ?? e.units * e.price), 0)
}

export function dailyUnitsSold(state, dateStr) {
  return salesOnDate(state, dateStr).reduce((s, e) => s + e.units, 0)
}

/**
 * MINOR-1 r6 (29 Nov 2026): hitungan lintas produk TIDAK BOLEH dijumlah
 * mentah lalu dilabel satu satuan ("19 cup" untuk 11 cup + 8 pcs).
 * Helper di bawah mengelompokkan hitungan PER SATUAN, lalu
 * formatUnitCounts menampilkannya: satu satuan → "11 cup", tercampur →
 * "11 cup + 8 pcs", kosong → "0 unit".
 */

/** Kelompokkan daftar penjualan (entri salesOnDate) per satuan produk.
 *  @returns {Array<{unit:string, count:number}>} urut kemunculan pertama. */
export function groupUnitsByUnit(state, entries) {
  const map = new Map()
  for (const e of entries || []) {
    const p = productById(state, e.batch?.productId)
    const unit = p?.unit || 'unit'
    map.set(unit, (map.get(unit) || 0) + (Number(e.units) || 0))
  }
  return [...map.entries()].map(([unit, count]) => ({ unit, count }))
}

/** Unit terjual per satuan pada satu tanggal. */
export function unitsSoldByUnit(state, dateStr) {
  return groupUnitsByUnit(state, salesOnDate(state, dateStr))
}

/** Unit terjual per satuan dalam satu rentang tanggal (inklusif). */
export function unitsSoldByUnitInRange(state, startDate, endDate) {
  const out = []
  const d = new Date(`${startDate}T00:00:00`)
  const end = new Date(`${endDate}T00:00:00`)
  while (d <= end) {
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    out.push(...salesOnDate(state, iso))
    d.setDate(d.getDate() + 1)
  }
  return groupUnitsByUnit(state, out)
}

/** Unit siap jual per satuan (semua produk) — cermin getReadyUnits di
 *  store.js, tapi dikelompokkan per satuan, bukan dijumlah mentah. */
export function readyUnitsByUnit(state) {
  const map = new Map()
  for (const b of state.batches || []) {
    const n = remainingUnits(b)
    if (n <= 0) continue
    const p = productById(state, b.productId)
    const unit = p?.unit || 'unit'
    map.set(unit, (map.get(unit) || 0) + n)
  }
  for (const p of state.products || []) {
    if (!isResaleProduct(p)) continue
    const n = Number(p.stock) || 0
    if (n <= 0) continue
    const unit = p?.unit || 'unit'
    map.set(unit, (map.get(unit) || 0) + n)
  }
  return [...map.entries()].map(([unit, count]) => ({ unit, count }))
}

/** "11 cup" bila satu satuan; "11 cup + 8 pcs" bila tercampur;
 *  "0 unit" bila kosong. Hanya bagian dengan count > 0 yang tampil. */
export function formatUnitCounts(parts) {
  const list = (parts || []).filter((x) => (Number(x.count) || 0) > 0)
  if (list.length === 0) return '0 unit'
  return list.map((x) => `${x.count} ${x.unit}`).join(' + ')
}

/** Modal (snapshot) dari unit yang terjual (dan sudah dibayar) pada tanggal tertentu. */
export function dailyCost(state, dateStr) {
  return salesOnDate(state, dateStr).reduce((s, e) => s + e.units * (e.costPerUnit ?? batchUnitCost(e.batch)), 0)
}

/** Nilai penjualan BON (belum dibayar) pada tanggal tertentu. */
export function dailyBon(state, dateStr) {
  let total = 0
  for (const b of state.batches || []) {
    for (const s of b.sales || []) {
      if (s.bon && (s.date || b.date) === dateStr) total += (Number(s.units) || 0) * (Number(s.price) || 0)
    }
  }
  return total
}

/**
 * Modal yang belum kembali pada tanggal itu: modal penuh batch yang DIBUAT
 * tanggal itu dikurangi modal unit yang sudah terjual (kapan pun).
 * Dipisah dari laba supaya "produksi hari ini, jual besok" tidak tampil
 * sebagai rugi. 0 kalau tidak ada batch dibuat tanggal itu.
 */
export function unrecoveredCost(state, dateStr) {
  let total = 0
  for (const b of state.batches || []) {
    if (b.date !== dateStr) continue
    const soldCost = (Number(b.unitsSold) || 0) * batchUnitCost(b)
    total += Math.max(0, batchCost(b) - soldCost)
  }
  return Math.round(total)
}

/** Ringkasan 7 hari terakhir (termasuk hari ini), urut tanggal naik. */
export function last7Days(state) {
  const out = []
  for (let i = 6; i >= 0; i--) {
    const date = todayStr(-i)
    out.push({
      date,
      label: fmtDateShort(date),
      profit: dailyProfit(state, date),
      revenue: dailyRevenue(state, date),
      unitsSold: dailyUnitsSold(state, date),
      // Batch yang ADA PENJUALAN pada tanggal itu (bukan batch dibuat
      // tanggal itu) — konsisten dengan hitungan berbasis tanggal jual.
      batches: new Set(salesOnDate(state, date).map((e) => e.batch.id)).size,
    })
  }
  return out
}

/** Agregat satu rentang tanggal (inklusif, 'YYYY-MM-DD').
 *  Strategi pembulatan (disatukan dengan summaryByProduct): modal
 *  DIBULATKAN DULU (cost = round(cost)), baru laba = revenue − cost
 *  yang sudah bulat — supaya total laba = jumlah laba per produk
 *  (selisih Rp1 antar-ringkasan tidak terjadi lagi).
 *  @returns {{ revenue, cost, profit, units, batches }} */
export function rangeSummary(state, startDate, endDate) {
  let revenue = 0, cost = 0, units = 0
  const batchIds = new Set()
  const d = new Date(`${startDate}T00:00:00`)
  const end = new Date(`${endDate}T00:00:00`)
  while (d <= end) {
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const sales = salesOnDate(state, iso)
    revenue += sales.reduce((s, e) => s + (e.total ?? e.units * e.price), 0)
    cost += sales.reduce((s, e) => s + e.units * (e.costPerUnit ?? batchUnitCost(e.batch)), 0)
    units += sales.reduce((s, e) => s + e.units, 0)
    for (const e of sales) batchIds.add(e.batch.id)
    d.setDate(d.getDate() + 1)
  }
  const costRounded = Math.round(cost)
  return { revenue, cost: costRounded, profit: revenue - costRounded, units, batches: batchIds.size }
}

/** Ringkasan N hari terakhir (termasuk hari ini), urut tanggal naik. */
export function lastNDays(state, n) {
  const out = []
  for (let i = n - 1; i >= 0; i--) {
    const date = todayStr(-i)
    out.push({
      date,
      label: fmtDateShort(date),
      profit: dailyProfit(state, date),
      revenue: dailyRevenue(state, date),
      unitsSold: dailyUnitsSold(state, date),
      batches: new Set(salesOnDate(state, date).map((e) => e.batch.id)).size,
    })
  }
  return out
}

/** HPP (modal) per cup yang terjual pada tanggal itu. 0 bila belum laku. */
export function dailyHppPerCup(state, dateStr) {
  const units = dailyUnitsSold(state, dateStr)
  if (units <= 0) return 0
  return dailyCost(state, dateStr) / units
}

/** Laba per cup yang terjual pada tanggal itu. 0 bila belum laku. */
export function dailyProfitPerCup(state, dateStr) {
  const units = dailyUnitsSold(state, dateStr)
  if (units <= 0) return 0
  return dailyProfit(state, dateStr) / units
}

/** Alias generik (nama kanonis untuk kode baru). */
export const dailyHppPerUnit = dailyHppPerCup
export const dailyProfitPerUnit = dailyProfitPerCup
// NOTE (R-G): dailyHppPerCup / dailyProfitPerCup di atas adalah alias
// DEPRECATED — tetap diekspor untuk kompatibilitas, tapi kode baru
// wajib memakai dailyHppPerUnit / dailyProfitPerUnit.

// ── Peringatan margin (generik — rasio, bukan angka Rupiah tetap) ────
// Ambang dihitung PER PRODUK dari harga jual produk itu: waspada bila
// HPP/unit >= 70% harga jual, kritis bila >= 80%. Tidak ada lagi
// konstanta Rupiah global (dulu HPP_WARN_RP = 3500 = 70% × Rp5.000
// preset) dan tidak ada lagi default harga jual — pemanggil WAJIB
// mengoper harga jual produknya; tanpa harga, tidak ada peringatan.
export const MARGIN_WARN_RATIO = 0.7
export const MARGIN_CRITICAL_RATIO = 0.8

/**
 * Takaran bahan untuk SATU unit jual (W3 — potong stok saat jualan).
 * Baris 'perUnit' = qty apa adanya; baris 'perBatch' = qty ÷ batchSize.
 * Dipakai recordSale saat produk mengaktifkan potongStokSaatJualan.
 */
export function usagePerUnit(product) {
  const size = Number(product?.batchSize) || 1
  return (product?.recipe || []).map((r) => ({
    ...r,
    qty: recipeMode(r) === 'perUnit' ? Number(r.qty) || 0 : (Number(r.qty) || 0) / size,
  }))
}

/**
 * Peringatan margin untuk satu produk: '' bila aman, string Bahasa
 * Indonesia bila HPP/unit >= 70% harga jual produk itu.
 * @param {number} unitCost HPP per unit
 * @param {number} sellPrice harga jual produk itu — WAJIB (tanpa default)
 * @param {number} [warnPct=70] ambang waspada (%) — B4, per produk
 * @param {number} [critPct=80] ambang kritis (%) — B4, per produk
 */
export function hppWarning(unitCost, sellPrice, warnPct = 70, critPct = 80) {
  const price = Number(sellPrice) || 0
  const hpp = Number(unitCost) || 0
  // B4: nilai di luar 1–100 diabaikan kembali ke default global 70%/80%.
  const warnRatio = warnPct > 0 && warnPct <= 100 ? warnPct / 100 : MARGIN_WARN_RATIO
  const critRatio = critPct > 0 && critPct <= 100 ? critPct / 100 : MARGIN_CRITICAL_RATIO
  if (price <= 0 || hpp < warnRatio * price) return ''
  const pct = Math.round((hpp / price) * 100)
  const critical = hpp >= critRatio * price
  return critical
    ? `HPP/unit sudah ${fmtRp(Math.round(hpp))} (${pct}% dari harga jual ${fmtRp(Math.round(price))}) — margin sangat tipis. Pertimbangkan tinjau harga.`
    : `HPP/unit ${fmtRp(Math.round(hpp))} sudah ${pct}% dari harga jual ${fmtRp(Math.round(price))} — margin menipis. Pertimbangkan tinjau harga.`
}

/**
 * Ringkasan per produk pada rentang tanggal (inklusif).
 * Pembulatan disatukan dengan rangeSummary: modal dibulatkan dulu,
 * baru laba = revenue − modal yang sudah bulat.
 * @returns {Object} productId → { revenue, cost, profit, units, batches,
 *   avgPrice, hppPerUnit, profitPerUnit }
 */
export function summaryByProduct(state, startDate, endDate) {
  const out = {}
  for (const p of state.products || []) {
    out[p.id] = {
      product: p, revenue: 0, cost: 0, profit: 0, units: 0, batches: 0,
      avgPrice: 0, hppPerUnit: 0, profitPerUnit: 0,
    }
  }
  const batchIds = {}
  const d = new Date(`${startDate}T00:00:00`)
  const end = new Date(`${endDate}T00:00:00`)
  while (d <= end) {
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    for (const e of salesOnDate(state, iso)) {
      const pid = e.batch.productId
      if (!out[pid]) {
        out[pid] = {
          product: productById(state, pid), revenue: 0, cost: 0, profit: 0,
          units: 0, batches: 0, avgPrice: 0, hppPerUnit: 0, profitPerUnit: 0,
        }
      }
      const row = out[pid]
      row.revenue += e.total ?? e.units * e.price
      row.cost += e.units * (e.costPerUnit ?? batchUnitCost(e.batch))
      row.units += e.units
      batchIds[pid] = batchIds[pid] || new Set()
      batchIds[pid].add(e.batch.id)
    }
    d.setDate(d.getDate() + 1)
  }
  for (const pid of Object.keys(out)) {
    const row = out[pid]
    row.cost = Math.round(row.cost)
    row.profit = Math.round(row.revenue - row.cost)
    row.batches = (batchIds[pid] || new Set()).size
    row.avgPrice = row.units > 0 ? row.revenue / row.units : 0
    row.hppPerUnit = row.units > 0 ? row.cost / row.units : 0
    row.profitPerUnit = row.units > 0 ? row.profit / row.units : 0
  }
  return out
}

/** Bahan yang stoknya menipis: stock <= minStock. */
export function lowStock(state) {
  return (state.ingredients || []).filter((i) => Number(i.stock) <= Number(i.minStock))
}

/** Bahan yang belum ada di resep — dipakai editor produk. */
export function availableIngredients(ingredients, recipe) {
  return (ingredients || []).filter(
    (i) => !(recipe || []).some((r) => r.ingredientId === i.id),
  )
}

/** Tampilkan stok dengan ramah: gram besar → kg, koma Indonesia. */
export function fmtStock(qty, unit) {
  const q = Number(qty) || 0
  if (unit === 'gram' && q >= 1000) {
    return `${String(q / 1000).replace('.', ',')} kg`
  }
  return `${String(q).replace('.', ',')} ${unit}`
}

/**
 * Skala resep HANYA per BATCH UTUH (bukan linear mentah).
 * Produksi dikunci ke kelipatan ukuran batch resep: 1 batch = resep penuh,
 * 2 batch = 2× resep. Baris 'perBatch' dikali jumlah batch; baris
 * 'perUnit' dikali jumlah unit jadi. Jadi bahan per batch (mis. bahan
 * bakar 1 per batch) tidak pernah jadi pecahan, dan bahan yang ditimbang
 * per batch tetap kelipatan langkah timbangnya.
 * @param {Array} recipe baris resep { ingredientId, qty, mode? }
 * @param {number} unitsMade jumlah unit yang diminta
 * @param {number} batchSize unit per 1 batch
 * @param {object|Array} [stateOrIngredients] opsional — untuk langkah
 *   timbang tiap bahan (peringatan bila hasil skala di bawah batas timbang)
 * @returns {{ batches, unitsMade, usage, error, warnings }}
 */
export function scaleRecipe(recipe, unitsMade, batchSize, stateOrIngredients = null) {
  const size = Number(batchSize) || 1
  const units = Number(unitsMade) || 0
  const scale = (rows, batches, made) =>
    (rows || []).map((r) => {
      const qty = Number(r.qty) || 0
      const scaled = recipeMode(r) === 'perUnit' ? qty * made : qty * batches
      return { ...r, qty: scaled }
    })
  const warningsFor = (usage) => {
    const out = []
    for (const u of usage || []) {
      const ing = ingredientForRow(u, stateOrIngredients)
      const step = effectiveStep(u, ing)
      const qty = Number(u.qty) || 0
      if (qty > 0 && qty < step) {
        out.push(
          `${ing?.name ?? 'Bahan'} hasil skala ${qty} ${ing?.unit ?? ''} — di bawah ` +
          `kelipatan timbang minimal ${step} ${ing?.unit ?? ''}.`,
        )
      } else if (qty > 0 && step > 1 && qty % step !== 0) {
        out.push(
          `${ing?.name ?? 'Bahan'} hasil skala ${qty} ${ing?.unit ?? ''} — bukan ` +
          `kelipatan ${step} ${ing?.unit ?? ''}, susah ditimbang pas.`,
        )
      }
    }
    return out
  }
  if (units <= 0) {
    return { batches: 0, unitsMade: 0, usage: [], error: 'Jumlah unit harus lebih dari 0.', warnings: [] }
  }
  if (units % size !== 0) {
    const batches = Math.max(1, Math.round(units / size))
    const usage = scale(recipe, batches, batches * size)
    return {
      batches,
      unitsMade: batches * size,
      usage,
      error:
        `Resep ini dibuat per ${size} unit (1 batch penuh). ${units} unit bukan kelipatan ${size} — ` +
        `paling dekat ${batches * size} unit (${batches} batch). Bahan per batch dihitung utuh per batch ` +
        `supaya takarannya pas.`,
      warnings: warningsFor(usage),
    }
  }
  const batches = units / size
  const usage = scale(recipe, batches, units)
  return { batches, unitsMade: units, usage, error: '', warnings: warningsFor(usage) }
}

/**
 * Validasi takaran bahan yang diubah manual di Produksi — GENERIK
 * (tidak ada nama bahan yang di-hardcode; semua dibaca dari state).
 * ERROR KERAS hanya untuk: takaran ≤ 0, bahan tak dikenal, (stok tidak
 * cukup dicek terpisah di produceBatches). Soal timbang (di bawah
 * langkahTimbang / bukan kelipatan / di bawah 1 satuan) BUKAN error —
 * itu WARNING, lihat usageWarnings(), konsisten dengan scaleRecipe yang
 * juga hanya memberi warning untuk hal yang sama. Pesan memakai satuan
 * bahan itu sendiri (gram/sdm/batch), bukan "1 batch penuh" untuk semua.
 */
export function validateUsage(usage, state) {
  for (const u of usage || []) {
    const ing = ingredientById(state, u.ingredientId)
    if (!ing) return `Bahan dengan id "${u.ingredientId}" tidak ditemukan di Stok — takaran ini tidak bisa dipakai. Tambah bahannya dulu di Stok.`
    const qty = Number(u.qty) || 0
    if (qty <= 0) return `Takaran ${ing.name} harus lebih dari 0.`
    if (qty < 0) return `Takaran ${ing.name} tidak boleh minus.`
  }
  return ''
}

/**
 * Peringatan takaran (NON-BLOKIR) untuk satu daftar usage: bahan di
 * bawah 1 satuan / bukan kelipatan langkahTimbang / bukan bilangan
 * bulat untuk satuan 'batch'. Ditampilkan di UI Produksi sebagai
 * peringatan, bukan penolakan — supaya takaran sah seperti 0,5 sdm
 * tetap bisa dipakai.
 */
export function usageWarnings(usage, state) {
  const out = []
  for (const u of usage || []) {
    const ing = ingredientById(state, u.ingredientId)
    if (!ing) continue
    const qty = Number(u.qty) || 0
    const step = effectiveStep(u, ing)
    if (qty <= 0) continue
    if (ing.unit === 'batch' && !Number.isInteger(qty)) {
      out.push(`${ing.name} dihitung per batch penuh (1, 2, 3…) — ${qty} batch susah ditimbang pas.`)
    } else if (qty > 0 && qty < 1) {
      out.push(`${ing.name} kurang dari 1 ${ing.unit} susah ditimbang dan bisa bikin hasil gagal — pakai minimal 1 ${ing.unit}.`)
    } else if (qty > 0 && step > 1 && qty % step !== 0) {
      out.push(`${ing.name} harus kelipatan ${step} ${ing.unit} supaya bisa ditimbang pas (saat ini ${qty} ${ing.unit}).`)
    }
  }
  return out
}

/** Ringkasan per kemasan pada rentang tanggal (inklusif): omzet, modal
 *  (bahan per unit + modal kemasan), laba, unit — per kemasan terjual.
 *  Penjualan lama tanpa kemasan masuk kelompok 'Tanpa kemasan'. */
export function summaryByPackaging(state, startDate, endDate) {
  const map = new Map()
  const d = new Date(`${startDate}T00:00:00`)
  const end = new Date(`${endDate}T00:00:00`)
  while (d <= end) {
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    for (const e of salesOnDate(state, iso)) {
      const key = e.packaging || 'tanpa-kemasan'
      if (!map.has(key)) map.set(key, { id: key, name: e.packagingName || 'Tanpa kemasan', revenue: 0, cost: 0, profit: 0, units: 0 })
      const row = map.get(key)
      row.revenue += e.total ?? e.units * e.price
      row.cost += e.units * (e.costPerUnit ?? batchUnitCost(e.batch))
      row.units += e.units
    }
    d.setDate(d.getDate() + 1)
  }
  for (const row of map.values()) {
    row.cost = Math.round(row.cost)
    row.profit = Math.round(row.revenue - row.cost)
  }
  return [...map.values()].sort((a, b) => b.units - a.units)
}
