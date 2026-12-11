// ── JualanKu v2 — shell aplikasi (7 tab, 1 ketukan) ───────────────────
// Navigasi bawah 7 tab — semua terjangkau 1 ketukan (keputusan 1).
// Slot tab "Agen" dibaca lewat import.meta.glob: kalau file
// ./components/AgenTab.jsx BELUM ADA (Builder 2 belum mengisinya),
// tab menampilkan "Agen segera hadir" dan build tetap jalan.
// Begitu Builder 2 membuat file itu (default export komponen React),
// tab Agen langsung hidup tanpa perubahan apa pun di file ini.

import { useState } from 'react'
import { loadState, needsOnboarding, saveState } from './lib/store.js'
import { getBusiness } from './lib/data.js'
import { defaultUnit } from './lib/calc.js'
import Home from './components/Home.jsx'
import Onboarding from './components/Onboarding.jsx'
import Produce from './components/Produce.jsx'
import Sell from './components/Sell.jsx'
import Stock from './components/Stock.jsx'
import Profit from './components/Profit.jsx'
import Settings from './components/Settings.jsx'
import InstallButton from './components/InstallButton.jsx'
import { Card } from './components/ui.jsx'

// Slot Agen (milik Builder 2). Glob yang tidak cocok apa pun = {} —
// build tidak gagal kalau file-nya belum ada.
const agenModules = import.meta.glob('./components/AgenTab.jsx', { eager: true })
const AgenTab = agenModules['./components/AgenTab.jsx']?.default ?? null

function AgenSoon({ state }) {
  const unit = defaultUnit(state)
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Agen</h1>
      <Card>
        <p className="font-bold">Agen segera hadir</p>
        <p className="mt-1 text-sm text-ink-soft">
          Asisten chat sedang disiapkan — nanti kamu bisa ketik “Jual 4 {unit}” atau “Laba hari ini berapa?”
          dan Agen mencatatnya langsung. Sementara itu, pakai tab Jualan, Produksi, dan Laba di bawah.
        </p>
      </Card>
    </div>
  )
}

const TABS = [
  { id: 'beranda', label: 'Beranda', icon: 'M3 11.5 12 3l9 8.5M5 10v10h14V10' },
  { id: 'produksi', label: 'Produksi', icon: 'M4 10h16M5 10a7 7 0 0 0 14 0M9 20h6M12 10v3' },
  { id: 'jualan', label: 'Jualan', icon: 'M3 4h2l2.4 12.2a2 2 0 0 0 2 1.8h7.9a2 2 0 0 0 2-1.8L21 8H6M9 20a1.5 1.5 0 1 0 0-.01M17 20a1.5 1.5 0 1 0 0-.01' },
  { id: 'stok', label: 'Stok', icon: 'M21 8 12 3 3 8v11a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V8ZM3 8l9 5 9-5M12 13v7' },
  { id: 'laba', label: 'Laba', icon: 'M4 20V10M10 20V4M16 20v-8M22 20H2' },
  { id: 'pengaturan', label: 'Pengaturan', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z' },
  { id: 'agen', label: 'Agen', icon: 'M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5ZM8 11h.01M12 11h.01M16 11h.01' },
]

function NavIcon({ d }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

const ONBOARD_KEY = 'jualanku.v2.onboarded'

export default function App() {
  const [state, setStateRaw] = useState(() => loadState())
  const [tab, setTab] = useState('beranda')
  // M5 — wizard pertama buka: tampil bila state kosong (belum ada batch)
  // dan flag onboarded belum tersimpan. Setelah selesai → tab Jualan.
  const [showOnboarding, setShowOnboarding] = useState(() => {
    try {
      return !localStorage.getItem(ONBOARD_KEY) && needsOnboarding(loadState())
    } catch {
      return false
    }
  })

  function finishOnboarding() {
    try {
      localStorage.setItem(ONBOARD_KEY, '1')
    } catch {
      // Penyimpanan penuh/diblokir — wizard tetap ditutup untuk sesi ini.
    }
    setShowOnboarding(false)
    setTab('jualan')
  }

  function update(next) {
    setStateRaw(next)
    saveState(next)
  }

  const business = getBusiness(state)

  return (
    <div className="mx-auto flex h-dvh w-full max-w-xl flex-col bg-cream">
      {/* Header tipis: nama usaha (font tulisan tangan, hanya di logo) + badge offline. */}
      <header className="shrink-0 border-b-2 border-line bg-cream px-4 pb-2 pt-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-hand text-2xl font-bold leading-tight text-ginger-deep">{business.name}</p>
            <p className="text-xs font-bold text-ink-soft">{business.tagline}</p>
          </div>
          <span className="mt-1 shrink-0 rounded-full bg-leaf-soft px-2.5 py-1 text-[11px] font-bold text-leaf">
            Tersimpan di HP
          </span>
        </div>
      </header>

      <InstallButton />

      <main className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {showOnboarding ? (
          <Onboarding state={state} onSave={update} onDone={finishOnboarding} />
        ) : (
          <>
            {tab === 'beranda' && <Home state={state} go={setTab} />}
            {tab === 'produksi' && <Produce state={state} onSave={update} go={setTab} />}
            {tab === 'jualan' && <Sell state={state} onSave={update} go={setTab} />}
            {tab === 'stok' && <Stock state={state} onSave={update} />}
            {tab === 'laba' && <Profit state={state} onSave={update} />}
            {tab === 'pengaturan' && <Settings state={state} onSave={update} />}
            {tab === 'agen' && (AgenTab ? <AgenTab state={state} onSave={update} go={setTab} /> : <AgenSoon state={state} />)}
          </>
        )}
      </main>

      {/* Navigasi bawah 7 tab — 1 ketukan ke mana pun. */}
      <nav className="grid shrink-0 grid-cols-7 border-t-2 border-line bg-card pb-[env(safe-area-inset-bottom)]" aria-label="Navigasi utama">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            aria-current={tab === t.id ? 'page' : undefined}
            className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 text-[10px] font-bold leading-none ${
              tab === t.id ? 'text-ginger' : 'text-ink-soft'
            }`}
          >
            <NavIcon d={t.icon} />
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  )
}
