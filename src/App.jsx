import { useEffect, useState } from 'react'
import { loadState, saveState } from './lib/store.js'
import Home from './components/Home.jsx'
import Produce from './components/Produce.jsx'
import Sell from './components/Sell.jsx'
import Stock from './components/Stock.jsx'
import Profit from './components/Profit.jsx'
import Agent from './components/Agent.jsx'
import Settings from './components/Settings.jsx'
import NavIcon from './components/NavIcon.jsx'

const TABS = [
  { id: 'beranda', label: 'Beranda' },
  { id: 'produksi', label: 'Produksi' },
  { id: 'jualan', label: 'Jualan' },
  { id: 'stok', label: 'Stok' },
  { id: 'laba', label: 'Laba' },
  { id: 'agen', label: 'Agen' },
  { id: 'pengaturan', label: 'Setelan' },
]

export default function App() {
  const [state, setState] = useState(loadState)
  const [tab, setTab] = useState('beranda')
  const [toast, setToast] = useState('')

  useEffect(() => { saveState(state) }, [state])

  // MINOR-1: reset scroll ke atas setiap ganti tab — posisi scroll dari tab
  // sebelumnya (mis. Pengaturan yang di-scroll) tidak boleh terbawa, supaya
  // banner DATA DEMO di Beranda/Laba selalu terlihat penuh, tidak tertutup
  // header lengket.
  useEffect(() => { window.scrollTo(0, 0) }, [tab])

  function flash(msg) {
    setToast(msg)
    window.setTimeout(() => setToast(''), 4000)
  }

  function addBatch(batch) {
    // Kurangi stok bahan sesuai usage batch.
    const ingredients = state.ingredients.map((ing) => {
      const used = batch.usage.find((u) => u.ingredientId === ing.id)
      return used ? { ...ing, stock: Math.max(0, Number(ing.stock) - Number(used.qty)) } : ing
    })
    setState({ ...state, ingredients, batches: [...state.batches, batch] })
    flash('Batch tersimpan — stok bahan sudah berkurang.')
    setTab('beranda')
  }

  function updateBatch(updated) {
    setState({ ...state, batches: state.batches.map((b) => (b.id === updated.id ? updated : b)) })
  }

  // Hapus satu penjualan dari riwayat batch (salah ketik bisa dikoreksi):
  // unit terjual berkurang sejumlah penjualan itu.
  function deleteSale(batchId, saleIndex) {
    const batch = state.batches.find((b) => b.id === batchId)
    if (!batch || !Array.isArray(batch.sales)) return
    const sale = batch.sales[saleIndex]
    if (!sale) return
    const sales = batch.sales.filter((_, i) => i !== saleIndex)
    setState({
      ...state,
      batches: state.batches.map((b) => (b.id === batchId
        ? { ...b, sales, unitsSold: Math.max(0, (Number(b.unitsSold) || 0) - (Number(sale.units) || 0)) }
        : b)),
    })
    flash('Penjualan dihapus — unit terjual sudah dikurangi.')
  }

  // Hapus batch: hanya kalau belum ada yang terjual (kalau sudah laku,
  // hapus dulu penjualannya di Jualan). Bahan yang dipakai dikembalikan
  // ke stok karena batch ini dianggap tidak pernah dibuat.
  function deleteBatch(batchId) {
    const batch = state.batches.find((b) => b.id === batchId)
    if (!batch) return
    if ((Number(batch.unitsSold) || 0) > 0) {
      flash('Batch ini sudah ada yang terjual — hapus dulu penjualannya di Jualan, baru batch bisa dihapus.')
      return
    }
    const ingredients = state.ingredients.map((ing) => {
      const used = (batch.usage || []).find((u) => u.ingredientId === ing.id)
      return used ? { ...ing, stock: Number(ing.stock) + Number(used.qty) } : ing
    })
    setState({ ...state, ingredients, batches: state.batches.filter((b) => b.id !== batchId) })
    flash('Batch dihapus — bahan yang dipakai sudah dikembalikan ke stok.')
  }

  return (
    <div className="mx-auto min-h-screen w-full max-w-xl bg-bg pb-24">
      <header className="sticky top-0 z-10 bg-primary px-4 py-3 text-white shadow">
        <h1 className="text-lg font-bold leading-tight">JualanKu</h1>
        <p className="text-xs text-amber-100">Produksi · Jualan · Stok · Laba · Agen — offline, data di HP</p>
      </header>

      {toast && (
        <div className="mx-4 mt-3 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white shadow">
          {toast}
        </div>
      )}

      <main className="px-4 pt-4">
        {tab === 'beranda' && <Home state={state} go={setTab} />}
        {tab === 'produksi' && <Produce state={state} onSave={addBatch} go={setTab} />}
        {tab === 'jualan' && <Sell state={state} go={setTab} onSave={(b) => { updateBatch(b); flash('Penjualan tercatat.') }} onDeleteSale={deleteSale} />}
        {tab === 'stok' && <Stock state={state} onSave={(s) => { setState(s); flash('Stok tersimpan.') }} />}
        {tab === 'laba' && <Profit state={state} go={setTab} onDeleteBatch={deleteBatch} />}
        {tab === 'agen' && <Agent state={state} onSave={setState} go={setTab} />}
        {tab === 'pengaturan' && <Settings state={state} onSave={(s) => { setState(s); flash('Pengaturan tersimpan.') }} />}
      </main>

      <nav className="fixed bottom-0 left-1/2 z-10 w-full max-w-xl -translate-x-1/2 border-t border-border bg-surface shadow-[0_-2px_10px_rgba(59,42,26,0.08)]">
        <div className="grid grid-cols-7">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}
              className={`flex min-w-0 flex-col items-center justify-center gap-0 py-2 text-[10px] font-semibold leading-tight ${tab === t.id ? 'text-primary' : 'text-ink-soft'}`}>
              <NavIcon id={t.id} />
              <span className="min-w-0 max-w-full truncate px-0.5">{t.label}</span>
              {tab === t.id && <span className="h-1 w-1 rounded-full bg-primary" aria-hidden="true" />}
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}
