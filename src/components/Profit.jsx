import { fmtRp, last7Days, productById, batchProfit, fmtDate, remainingUnits } from '../lib/calc.js'
import { Card, DemoBanner, NextStep } from './ui.jsx'

export default function Profit({ state, go }) {
  const days = last7Days(state)
  const totalLaba = days.reduce((s, d) => s + d.profit, 0)
  const totalHasil = days.reduce((s, d) => s + d.revenue, 0)
  const totalUnit = days.reduce((s, d) => s + d.unitsSold, 0)
  const maxProfit = Math.max(1, ...days.map((d) => Math.abs(d.profit)))
  const best = [...days].sort((a, b) => b.profit - a.profit)[0]

  return (
    <div className="space-y-4">
      {state.demo === true && <DemoBanner />}
      <h1 className="text-xl font-bold">Laba — 7 hari terakhir</h1>
      <div className="grid grid-cols-3 gap-3">
        <Card><p className="text-xs text-ink-soft">Laba 7 hari</p><p className="text-lg font-bold">{fmtRp(totalLaba)}</p></Card>
        <Card><p className="text-xs text-ink-soft">Hasil 7 hari</p><p className="text-lg font-bold">{fmtRp(totalHasil)}</p></Card>
        <Card><p className="text-xs text-ink-soft">Cup terjual</p><p className="text-lg font-bold">{totalUnit}</p></Card>
      </div>
      {state.batches.length === 0 && (
        <NextStep
          title="Belum ada batch — belum ada laba yang bisa dihitung"
          text="Catat dulu batch di Produksi, lalu catat yang terjual di Jualan. Laba muncul di sini."
          actionLabel="Catat produksi"
          onAction={() => go('produksi')}
        />
      )}
      <Card>
        <p className="font-semibold">Rata-rata per hari</p>
        <p className="mt-1 text-sm text-ink-soft">
          Rata-rata laba/hari: <b className="text-ink">{fmtRp(totalLaba / 7)}</b>
        </p>
        {best && best.profit > 0 && (
          <p className="mt-1 text-sm text-ink-soft">
            Hari paling untung: <b className="text-ink">{best.label} ({fmtRp(best.profit)})</b>
          </p>
        )}
        <div className="mt-4 flex items-end gap-2" style={{ height: 140 }}>
          {days.map((d) => (
            <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
              <span className={`text-[11px] font-semibold ${d.profit >= 0 ? 'text-primary' : 'text-danger'}`}>
                {d.profit === 0 ? '0' : fmtRp(d.profit).replace('Rp', '')}
              </span>
              <div className={`w-full rounded-t-lg ${d.profit >= 0 ? 'bg-leaf' : 'bg-danger'}`}
                style={{ height: `${Math.max(d.profit === 0 ? 2 : 8, (Math.abs(d.profit) / maxProfit) * 90)}px` }} />
              <span className="text-[11px] text-ink-soft">{d.label}</span>
            </div>
          ))}
        </div>
      </Card>
      <Card>
        <p className="font-semibold">Rincian per hari</p>
        <ul className="mt-2 divide-y divide-border text-sm">
          {[...days].reverse().map((d) => (
            <li key={d.date} className="flex justify-between py-2">
              <span>{d.label} · {d.batches} batch · {d.unitsSold} terjual</span>
              <span className={`font-semibold ${d.profit >= 0 ? 'text-primary' : 'text-danger'}`}>{fmtRp(d.profit)}</span>
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <p className="font-semibold">Semua batch</p>
        {/* MINOR-1 (review ronde 3): angka di bawah ini memakai modal PENUH
            batch — cup yang belum terjual masih stok, bukan rugi. Laba
            harian di atas hanya memakai modal cup yang terjual hari itu. */}
        <p className="mt-1 text-xs text-ink-soft">Laba batch memakai modal penuh batch — yang belum terjual masih stok, bukan rugi.</p>
        {state.batches.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">Belum ada batch.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border text-sm">
            {[...state.batches].sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id)).map((b) => {
              const p = productById(state, b.productId)
              const sisa = remainingUnits(b)
              return (
                <li key={b.id} className="py-2">
                  <div className="flex justify-between">
                    <span className="font-medium">{p?.name ?? '?'} — {fmtDate(b.date)}</span>
                    <span className={`font-semibold ${batchProfit(b, state) >= 0 ? 'text-primary' : 'text-danger'}`}>{fmtRp(batchProfit(b, state))}</span>
                  </div>
                  <p className="text-xs text-ink-soft">
                    {b.unitsMade} dibuat · {b.unitsSold} terjual{sisa > 0 ? ` · ${sisa} ${p?.unit ?? 'cup'} masih stok` : ''}
                  </p>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </div>
  )
}
