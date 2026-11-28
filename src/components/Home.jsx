import { batchProfit, dailyProfit, dailyRevenue, dailyUnitsSold, fmtDate, fmtRp, lowStock, productById, todayStr } from '../lib/calc.js'
import { Card, DemoBanner, NextStep } from './ui.jsx'

export default function Home({ state, go }) {
  const today = todayStr()
  const laba = dailyProfit(state, today)
  const hasil = dailyRevenue(state, today)
  const terjual = dailyUnitsSold(state, today)
  const batchHariIni = state.batches.filter((b) => b.date === today).length
  const menipis = lowStock(state)
  const recent = [...state.batches].sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id)).slice(0, 5)

  return (
    <div className="space-y-4">
      {state.demo === true && <DemoBanner />}
      <h1 className="text-xl font-bold">Hari ini — {fmtDate(today)}</h1>

      {state.batches.length === 0 ? (
        <NextStep
          title="Belum ada batch — mulai dari Produksi"
          text="Langkahnya: 1) Catat batch di Produksi, 2) catat yang terjual di Jualan, 3) lihat laba di Laba. Stok bahan awal sudah terisi."
          actionLabel="Catat produksi"
          onAction={() => go('produksi')}
        />
      ) : terjual === 0 ? (
        <NextStep
          title="Belum ada penjualan hari ini"
          text="Batch sudah ada. Kalau ada yang laku, catat di Jualan supaya laba kehitung."
          actionLabel="Catat penjualan"
          onAction={() => go('jualan')}
        />
      ) : null}

      <div className="grid grid-cols-2 gap-3">
        <Card className="!bg-primary !ring-primary text-white">
          <p className="text-sm text-amber-100">Laba hari ini</p>
          <p className="text-2xl font-bold">{fmtRp(laba)}</p>
        </Card>
        <Card>
          <p className="text-sm text-ink-soft">Hasil hari ini</p>
          <p className="text-2xl font-bold">{fmtRp(hasil)}</p>
        </Card>
      </div>
      <p className="text-sm text-ink-soft">Terjual hari ini: <b className="text-ink">{terjual} {state.products[0]?.unit ?? 'cup'}</b> · {batchHariIni} batch hari ini</p>

      {menipis.length > 0 && (
        <Card className="!bg-warn-soft !ring-warn-soft">
          <p className="font-semibold text-warn">Stok menipis — segera beli</p>
          <ul className="mt-2 space-y-1 text-sm text-warn">
            {menipis.map((i) => (
              <li key={i.id}>
                {i.name}: sisa {i.stock} {i.unit} (beli lagi kalau sisa {i.minStock} {i.unit})
              </li>
            ))}
          </ul>
          <button onClick={() => go('stok')} className="mt-3 text-sm font-semibold text-warn underline">
            Lihat stok →
          </button>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3">
        <button onClick={() => go('produksi')} className="rounded-2xl bg-primary p-4 text-left text-white shadow-sm">
          <p className="text-lg font-bold">Produksi</p>
          <p className="text-sm text-amber-100">Catat batch baru</p>
        </button>
        <button onClick={() => go('jualan')} className="rounded-2xl bg-accent p-4 text-left text-ink shadow-sm">
          <p className="text-lg font-bold">Jualan</p>
          <p className="text-sm text-ink/70">Catat penjualan</p>
        </button>
      </div>

      <Card>
        <p className="font-semibold">Batch terakhir</p>
        {recent.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">Belum ada batch. Mulai dari Produksi.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border text-sm">
            {recent.map((b) => {
              const p = productById(state, b.productId)
              return (
                <li key={b.id} className="flex items-center justify-between gap-2 py-2">
                  <div>
                    <p className="font-medium">{p ? p.name : 'Produk dihapus'}</p>
                    <p className="text-xs text-ink-soft">
                      {fmtDate(b.date)} · {b.unitsMade} {p?.unit ?? ''} dibuat · {b.unitsSold} terjual
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={`font-semibold ${batchProfit(b, state) >= 0 ? 'text-primary' : 'text-danger'}`}>
                      laba {fmtRp(batchProfit(b, state))}
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </div>
  )
}
