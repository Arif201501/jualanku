import { useEffect, useState } from 'react'
import { loadState, saveState } from './lib/store.js'
import Home from './components/Home.jsx'
import Produce from './components/Produce.jsx'
import Sell from './components/Sell.jsx'
import Stock from './components/Stock.jsx'
import Profit from './components/Profit.jsx'
import Settings from './components/Settings.jsx'
import NavIcon from './components/NavIcon.jsx'

const TABS = [
  { id: 'beranda', label: 'Beranda' },
  { id: 'produksi', label: 'Produksi' },
  { id: 'jualan', label: 'Jualan' },
  { id: 'stok', label: 'Stok' },
  { id: 'laba', label: 'Laba' },
  { id: 'pengaturan', label: 'Pengaturan' },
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

  return (
    <div className="mx-auto min-h-screen w-full max-w-xl bg-bg pb-24">
      <header className="sticky top-0 z-10 bg-primary px-4 py-3 text-white shadow">
        <h1 className="text-lg font-bold leading-tight">JualanKu</h1>
        <p className="text-xs text-amber-100">Produksi · Jualan · Stok · Laba — offline, data di HP</p>
      </header>

      {toast && (
        <div className="mx-4 mt-3 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white shadow">
          {toast}
        </div>
      )}

      <main className="px-4 pt-4">
        {tab === 'beranda' && <Home state={state} go={setTab} />}
        {tab === 'produksi' && <Produce state={state} onSave={addBatch} go={setTab} />}
        {tab === 'jualan' && <Sell state={state} go={setTab} onSave={(b) => { updateBatch(b); flash('Penjualan tercatat.') }} />}
        {tab === 'stok' && <Stock state={state} onSave={(s) => { setState(s); flash('Stok tersimpan.') }} />}
        {tab === 'laba' && <Profit state={state} go={setTab} />}
        {tab === 'pengaturan' && <Settings state={state} onSave={(s) => { setState(s); flash('Pengaturan tersimpan.') }} />}
      </main>

      <nav className="fixed bottom-0 left-1/2 z-10 w-full max-w-xl -translate-x-1/2 border-t border-border bg-surface shadow-[0_-2px_10px_rgba(59,42,26,0.08)]">
        <div className="grid grid-cols-6">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-semibold ${tab === t.id ? 'text-primary' : 'text-ink-soft'}`}>
              <NavIcon id={t.id} />
              {t.label}
              {tab === t.id && <span className="h-1 w-1 rounded-full bg-primary" aria-hidden="true" />}
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}
