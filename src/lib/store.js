// ── JualanKu — penyimpanan lokal (localStorage, tanpa cloud) ──
import { defaultState, demoState } from './demo.js'
import { batchCost, batchRevenue } from './calc.js'

export const STATE_KEY = 'jualanku.v1'

// State lama (v1.0) memakai bahan "Susu" — data itu demo yang salah, jadi
// kalau masih tersimpan di perangkat, buang dan mulai kosong.
function isLegacyState(parsed) {
  if (!parsed || !Array.isArray(parsed.ingredients)) return false
  return parsed.ingredients.some((i) => i.id === 'ing-susu' || i.id === 'ing-gula')
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STATE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.ingredients) && Array.isArray(parsed.batches)) {
        if (isLegacyState(parsed)) return defaultState()
        return { ...migrateState(parsed), demo: parsed.demo === true }
      }
    }
  } catch { /* abaikan, pakai data default */ }
  return defaultState()
}

/**
 * Migrasi data lama (KRITIS-1 + KRITIS-2 review ronde 2, sekali jalan,
 * idempotent — dipanggil loadState; state yang sudah termigrasi tidak berubah):
 *  1. Batch tanpa snapshot harga beli di usage → isi `buyPrice` dari harga
 *     beli bahan SAAT MIGRASI. Kalau bahannya sudah dihapus dari Stok,
 *     harganya tidak bisa diketahui lagi → 0 (modal lama jadi Rp0 untuk
 *     komponen itu — batas migrasi yang didokumentasikan, bukan dihitung
 *     ulang sesudahnya; batch baru tidak kena ini karena snapshot-nya
 *     ditulis saat produksi).
 *  2. Penjualan tanpa `date` → pakai tanggal batch-nya.
 * Batch/produk/bahan lain tidak disentuh.
 */
export function migrateState(state) {
  const byId = new Map((state.ingredients || []).map((i) => [i.id, i]))
  return {
    ...state,
    batches: (state.batches || []).map((b) => ({
      ...b,
      usage: (b.usage || []).map((u) => {
        if (u.buyPrice !== undefined && u.buyPrice !== null) return u
        const ing = byId.get(u.ingredientId)
        return { ...u, buyPrice: ing ? Number(ing.buyPrice) || 0 : 0 }
      }),
      sales: Array.isArray(b.sales)
        ? b.sales.map((s) => (s.date ? s : { ...s, date: b.date }))
        : b.sales,
    })),
  }
}

export function saveState(state) {
  localStorage.setItem(STATE_KEY, JSON.stringify(state))
}

/** Muat data demo (dipakai tombol "Muat data demo" / "Reset data demo"). */
export function resetDemo() {
  const s = demoState()
  saveState(s)
  return s
}

/** Hapus semua batch & kembali ke state awal yang kosong (produk + bahan bawaan tetap ada). */
export function clearAll() {
  localStorage.removeItem(STATE_KEY)
  return defaultState()
}

export function exportJson(state) {
  return JSON.stringify(
    { aplikasi: 'JualanKu', diekspor: new Date().toISOString(), ...state },
    null,
    2,
  )
}

export function exportCsv(state) {
  const esc = (s) => String(s ?? '').replace(/;/g, ',').replace(/\n/g, ' ')
  const head = 'tanggal;produk;unit_dibuat;unit_terjual;harga_per_unit_rp;modal_rp;hasil_rp;laba_rp'
  const rows = state.batches.map((b) => {
    const p = state.products.find((x) => x.id === b.productId)
    const modal = batchCost(b, state)
    const hasil = batchRevenue(b)
    return [
      b.date, esc(p ? p.name : b.productId), b.unitsMade, b.unitsSold,
      b.price, modal, hasil, hasil - modal,
    ].join(';')
  })
  const head2 = '\n\nbahan;satuan;stok;stok_minimum;harga_beli_rp'
  const rows2 = state.ingredients.map((i) =>
    [esc(i.name), esc(i.unit), i.stock, i.minStock, i.buyPrice].join(';'),
  )
  return [head, ...rows, head2, ...rows2].join('\n')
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
