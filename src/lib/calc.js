// ── JualanKu — hitungan modal / hasil / laba (deterministik, tanpa server) ──

export function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function todayStr(offsetDays = 0) {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function fmtDate(iso) {
  if (!iso) return '—'
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('id-ID', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  })
}

export function fmtRp(n) {
  return `Rp${(Math.round(Number(n) || 0)).toLocaleString('id-ID')}`
}

/** Rupiah tanpa pembulatan (untuk harga beli per satuan, mis. Rp24,4/gram). */
export function fmtRpExact(n) {
  const v = Number(n) || 0
  return `Rp${v.toLocaleString('id-ID', { maximumFractionDigits: 2 })}`
}

export function ingredientById(state, id) {
  return state.ingredients.find((i) => i.id === id)
}

export function productById(state, id) {
  return state.products.find((p) => p.id === id)
}

/** Modal satu batch = Σ usage.qty × ingredient.buyPrice. */
export function batchCost(batch, state) {
  return (batch.usage || []).reduce((sum, u) => {
    const ing = ingredientById(state, u.ingredientId)
    return sum + (Number(u.qty) || 0) * (ing ? Number(ing.buyPrice) || 0 : 0)
  }, 0)
}

/** Hasil jualan satu batch = Σ penjualan (sales ledger).
 *  Satu batch bisa terjual bertahap dengan harga berbeda — karena itu setiap
 *  penjualan dicatat (units × price) dan dijumlahkan, BUKAN unitsSold × harga
 *  terakhir (itu akan menghitung ulang penjualan lama dengan harga baru). */
export function batchRevenue(batch) {
  if (Array.isArray(batch.sales) && batch.sales.length > 0) {
    return batch.sales.reduce((s, sale) => s + (Number(sale.units) || 0) * (Number(sale.price) || 0), 0)
  }
  return (Number(batch.unitsSold) || 0) * (Number(batch.price) || 0)
}

/** Sisa uang satu batch = hasil jualan − modal. */
export function batchProfit(batch, state) {
  return batchRevenue(batch) - batchCost(batch, state)
}

export function batchesOn(state, dateStr) {
  return state.batches.filter((b) => b.date === dateStr)
}

export function dailyProfit(state, dateStr) {
  return batchesOn(state, dateStr).reduce((s, b) => s + batchProfit(b, state), 0)
}

export function dailyRevenue(state, dateStr) {
  return batchesOn(state, dateStr).reduce((s, b) => s + batchRevenue(b), 0)
}

export function dailyUnitsSold(state, dateStr) {
  return batchesOn(state, dateStr).reduce((s, b) => s + (Number(b.unitsSold) || 0), 0)
}

/** Ringkasan 7 hari terakhir (termasuk hari ini), urut tanggal naik. */
export function last7Days(state) {
  const out = []
  for (let i = 6; i >= 0; i--) {
    const date = todayStr(-i)
    out.push({
      date,
      label: new Date(`${date}T00:00:00`).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' }),
      profit: dailyProfit(state, date),
      revenue: dailyRevenue(state, date),
      unitsSold: dailyUnitsSold(state, date),
      batches: batchesOn(state, date).length,
    })
  }
  return out
}

/** Bahan yang belum ada di resep — dipakai editor produk supaya dropdown
 *  "tambah bahan" tidak pernah kosong tanpa penjelasan (MINOR-2). */
export function availableIngredients(ingredients, recipe) {
  return (ingredients || []).filter((i) => !(recipe || []).some((r) => r.ingredientId === i.id))
}

/** Bahan yang stoknya menipis: stock <= minStock. */
export function lowStock(state) {
  return state.ingredients.filter((i) => Number(i.stock) <= Number(i.minStock))
}

export function remainingUnits(batch) {
  return Math.max(0, (Number(batch.unitsMade) || 0) - (Number(batch.unitsSold) || 0))
}
