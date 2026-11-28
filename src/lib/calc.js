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

/** Modal satu batch = Σ usage.qty × harga beli SNAPSHOT batch itu.
 *  Setiap baris usage menyimpan `buyPrice` saat batch diproduksi (lihat
 *  Produce.jsx + migrateState di store.js). Harga beli live di Stok HANYA
 *  dipakai sebagai fallback untuk batch lama yang belum punya snapshot —
 *  jadi edit harga beli / hapus bahan TIDAK PERNAH mengubah modal batch
 *  yang sudah ada (KRITIS-1 review ronde 2). */
export function batchCost(batch, state) {
  return (batch.usage || []).reduce((sum, u) => {
    const snapshot = Number(u.buyPrice)
    const price = Number.isFinite(snapshot) && snapshot >= 0
      ? snapshot
      : (() => {
        const ing = ingredientById(state, u.ingredientId)
        return ing ? Number(ing.buyPrice) || 0 : 0
      })()
    return sum + (Number(u.qty) || 0) * price
  }, 0)
}

/** Modal per unit jadi satu batch (dari snapshot) — dipakai laba harian:
 *  modal hari itu = modal per unit × unit terjual hari itu. */
export function batchUnitCost(batch, state) {
  const made = Number(batch.unitsMade) || 0
  if (made <= 0) return 0
  return batchCost(batch, state) / made
}

/** Baris usage + harga beli snapshot untuk batch baru (dipakai Produce.jsx). */
export function snapshotUsage(usage, state) {
  return (usage || []).map((u) => {
    const ing = ingredientById(state, u.ingredientId)
    return { ingredientId: u.ingredientId, qty: Number(u.qty) || 0, buyPrice: ing ? Number(ing.buyPrice) || 0 : 0 }
  })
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

/** Penjualan yang terjadi pada tanggal tertentu (KRITIS-2 review ronde 2).
 *  Setiap penjualan punya `date` sendiri; penjualan lama tanpa date memakai
 *  tanggal batch-nya (fallback, lihat migrateState di store.js). Batch lama
 *  tanpa ledger penjualan (hanya unitsSold) juga diatribusikan ke tanggal
 *  batch-nya. Mengembalikan [{ batch, units, price }]. */
export function salesOnDate(state, dateStr) {
  const out = []
  for (const b of state.batches) {
    if (Array.isArray(b.sales) && b.sales.length > 0) {
      for (const s of b.sales) {
        if ((s.date || b.date) === dateStr) {
          out.push({ batch: b, units: Number(s.units) || 0, price: Number(s.price) || 0 })
        }
      }
    } else if ((Number(b.unitsSold) || 0) > 0 && b.date === dateStr) {
      out.push({ batch: b, units: Number(b.unitsSold), price: Number(b.price) || 0 })
    }
  }
  return out
}

/** Laba hari itu = hasil penjualan hari itu − modal unit terjual hari itu.
 *  Modal per unit = modal batch (snapshot, KRITIS-1) ÷ unit dibuat.
 *  Batch yang dibuat tapi belum terjual TIDAK membebani laba hari itu. */
export function dailyProfit(state, dateStr) {
  const sales = salesOnDate(state, dateStr)
  const revenue = sales.reduce((s, e) => s + e.units * e.price, 0)
  const cost = sales.reduce((s, e) => s + e.units * batchUnitCost(e.batch, state), 0)
  return Math.round(revenue - cost)
}

export function dailyRevenue(state, dateStr) {
  return salesOnDate(state, dateStr).reduce((s, e) => s + e.units * e.price, 0)
}

export function dailyUnitsSold(state, dateStr) {
  return salesOnDate(state, dateStr).reduce((s, e) => s + e.units, 0)
}

/** Modal (snapshot) dari unit yang terjual pada tanggal tertentu. */
export function dailyCost(state, dateStr) {
  return salesOnDate(state, dateStr).reduce((s, e) => s + e.units * batchUnitCost(e.batch, state), 0)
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
      // Jumlah batch yang ADA PENJUALAN pada tanggal itu (bukan batch dibuat
      // tanggal itu) — konsisten dengan hitungan harian berbasis tanggal jual.
      batches: new Set(salesOnDate(state, date).map((e) => e.batch.id)).size,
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

/** Clamp angka ke >= 0 (angka bukan-angka / negatif → 0). Dipakai di semua
 *  input angka supaya stok / harga / takaran tidak pernah negatif
 *  (Number(-5) || 0 = -5 adalah bug lama — nilai negatif itu truthy). */
export function nonNeg(v) {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : 0
}

/** Skala resep per BATCH UTUH (bukan linear mentah).
 *  Produksi hanya dalam kelipatan ukuran batch resep (10 cup): 1 batch =
 *  resep penuh, 2 batch = 2× resep. Gas selalu bilangan bulat per batch
 *  (tidak pernah 0,1 batch), GDL selalu kelipatan 4 g (tidak pernah 0,4 g
 *  yang tak bisa ditimbang).
 *  @returns {{ batches, unitsMade, usage, error }} — error berisi pesan
 *  polos kalau jumlah cup bukan kelipatan batch (mis. 5 cup). */
export function scaleRecipe(recipe, unitsMade, batchSize) {
  const size = Number(batchSize) || 1
  const units = Number(unitsMade) || 0
  if (units <= 0) return { batches: 0, unitsMade: 0, usage: [], error: 'Jumlah cup harus lebih dari 0.' }
  if (units % size !== 0) {
    const batches = Math.max(1, Math.round(units / size))
    return {
      batches, unitsMade: batches * size,
      usage: (recipe || []).map((r) => ({ ingredientId: r.ingredientId, qty: r.qty * batches })),
      error: `Resep ini dibuat per ${size} cup (1 batch penuh). ${units} cup bukan kelipatan ${size} — paling dekat ${batches * size} cup (${batches} batch). Gas dihitung 1 per batch dan GDL ditimbang per batch supaya takarannya pas.`,
    }
  }
  const batches = units / size
  return {
    batches, unitsMade: units,
    usage: (recipe || []).map((r) => ({ ingredientId: r.ingredientId, qty: r.qty * batches })),
    error: '',
  }
}

/** Validasi takaran bahan yang diubah manual di Produksi: tidak negatif,
 *  gas harus bilangan bulat (per batch penuh), GDL kalau dipakai minimal
 *  1 gram (di bawah itu tidak bisa ditimbang dan berisiko gagal). */
export function validateUsage(usage, state) {
  for (const u of usage || []) {
    const ing = ingredientById(state, u.ingredientId)
    if (!ing) continue
    const qty = Number(u.qty) || 0
    if (qty < 0) return `Takaran ${ing.name} tidak boleh minus.`
    if (/gas/i.test(ing.name) && !Number.isInteger(qty)) return 'Gas dihitung per batch penuh (1, 2, 3…) — tidak bisa setengah batch.'
    if (/gdl/i.test(ing.name) && qty > 0 && qty < 1) return 'GDL kurang dari 1 gram susah ditimbang dan bisa bikin kembang tahu gagal — pakai minimal 1 batch penuh (4 gram).'
  }
  return ''
}
