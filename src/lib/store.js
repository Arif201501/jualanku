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
    // Riwayat chat Agen: state lama belum punya → mulai kosong.
    chat: Array.isArray(state.chat) ? state.chat.slice(-100) : [],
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
  // Bagian 1 — per batch: total hasil/modal/laba. TIDAK ada kolom
  // "harga_per_unit" di sini karena satu batch bisa terjual dengan harga
  // berbeda — harga per penjualan ada di bagian 2, per penjualan.
  const head = 'tanggal;produk;unit_dibuat;unit_terjual;hasil_rp;modal_rp;laba_rp'
  const rows = state.batches.map((b) => {
    const p = state.products.find((x) => x.id === b.productId)
    const modal = batchCost(b, state)
    const hasil = batchRevenue(b)
    return [
      b.date, esc(p ? p.name : b.productId), b.unitsMade, b.unitsSold,
      hasil, modal, hasil - modal,
    ].join(';')
  })
  // Bagian 2 — per penjualan: tiap baris membawa harga SAAT penjualan itu.
  const headSales = '\n\ntanggal_penjualan;produk;unit_terjual;harga_per_unit_rp;total_penjualan_rp'
  const rowsSales = []
  for (const b of state.batches) {
    const p = state.products.find((x) => x.id === b.productId)
    if (Array.isArray(b.sales) && b.sales.length > 0) {
      for (const s of b.sales) {
        rowsSales.push([s.date || b.date, esc(p ? p.name : b.productId), s.units, s.price, (Number(s.units) || 0) * (Number(s.price) || 0)].join(';'))
      }
    } else if ((Number(b.unitsSold) || 0) > 0) {
      rowsSales.push([b.date, esc(p ? p.name : b.productId), b.unitsSold, b.price, (Number(b.unitsSold) || 0) * (Number(b.price) || 0)].join(';'))
    }
  }
  const head2 = '\n\nbahan;satuan;stok;stok_minimum;harga_beli_rp'
  const rows2 = state.ingredients.map((i) =>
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
