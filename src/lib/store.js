// ── JualanKu — penyimpanan lokal (localStorage, tanpa cloud) ──
import { defaultState } from './demo.js'

export const STATE_KEY = 'jualanku.v1'

export function loadState() {
  try {
    const raw = localStorage.getItem(STATE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.ingredients) && Array.isArray(parsed.batches)) {
        return parsed
      }
    }
  } catch { /* abaikan, pakai data default */ }
  return defaultState()
}

export function saveState(state) {
  localStorage.setItem(STATE_KEY, JSON.stringify(state))
}

export function resetDemo() {
  const s = defaultState()
  saveState(s)
  return s
}

export function clearAll() {
  localStorage.removeItem(STATE_KEY)
  return { products: [], ingredients: [], batches: [] }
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
    const modal = (b.usage || []).reduce((sum, u) => {
      const ing = state.ingredients.find((x) => x.id === u.ingredientId)
      return sum + (Number(u.qty) || 0) * (ing ? Number(ing.buyPrice) || 0 : 0)
    }, 0)
    const hasil = (Number(b.unitsSold) || 0) * (Number(b.price) || 0)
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
