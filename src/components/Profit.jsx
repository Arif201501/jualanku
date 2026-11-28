import { fmtRp, last7Days, productById, batchProfit, fmtDate, remainingUnits } from '../lib/calc.js'
import { Btn, Card, DemoBanner, NextStep } from './ui.jsx'

export default function Profit({ state, go, onDeleteBatch }) {
  const days = last7Days(state)
  const totalLaba = days.reduce((s, d) => s + d.profit, 0)
  const totalHasil = days.reduce((s, d) => s + d.revenue, 0)
  const totalUnit = days.reduce((s, d) => s + d.unitsSold, 0)
  const maxProfit = Math.max(1, ...days.map((d) => Math.abs(d.profit)))
  const best = [...days].sort((a, b) => b.profit - a.profit)[0]
  // Catatan modal penuh hanya relevan kalau ada batch yang belum habis.
  const anyRemaining = state.batches.some((b) => remainingUnits(b) > 0)
  const sortedBatches = [...state.batches].sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id))

  return (
    <div className="space-y-4">
      {state.demo === true && <DemoBanner />}
      <h1 className="text-xl font-bold">Laba</h1>
      <p className="text-sm text-ink-soft">Ringkasan 7 hari terakhir di atas. Daftar di bawah menampilkan semua batch sejak awal.</p>
      <div className="grid grid-cols-3 gap-3">
        <Card><p className="text-xs text-ink-soft">Laba 7 hari</p><p className="money text-lg text-ink">{fmtRp(totalLaba)}</p></Card>
        <Card><p className="text-xs text-ink-soft">Hasil 7 hari</p><p className="money text-lg text-ink">{fmtRp(totalHasil)}</p></Card>
        <Card><p className="text-xs text-ink-soft">Cup terjual</p><p className="money text-lg text-ink">{totalUnit}</p></Card>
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
          Rata-rata laba/hari: <b className="money text-ink">{fmtRp(totalLaba / 7)}</b>
        </p>
        {best && best.profit > 0 && (
          <p className="mt-1 text-sm text-ink-soft">
            Hari paling untung: <b className="text-ink">{best.label} ({fmtRp(best.profit)})</b>
          </p>
        )}
        <div className="mt-4 flex items-end gap-2" style={{ height: 140 }}>
          {days.map((d) => (
            <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
              <span className={`money text-xs ${d.profit >= 0 ? 'text-money-good' : 'text-money-bad'}`}>
                {d.profit === 0 ? '0' : fmtRp(d.profit).replace('Rp', '')}
              </span>
              <div className={`w-full rounded-t-lg ${d.profit >= 0 ? 'bg-leaf' : 'bg-danger'}`}
                style={{ height: `${Math.max(d.profit === 0 ? 2 : 8, (Math.abs(d.profit) / maxProfit) * 90)}px` }} />
              <span className="text-xs text-ink-soft">{d.label}</span>
            </div>
          ))}
        </div>
      </Card>
      <Card>
        <p className="font-semibold">Rincian per hari — 7 hari terakhir</p>
        <ul className="mt-2 divide-y divide-border text-sm">
          {[...days].reverse().map((d) => (
            <li key={d.date} className="flex justify-between py-2">
              <span>{d.label} · {d.batches} batch · {d.unitsSold} terjual</span>
              <span className={`money ${d.profit >= 0 ? 'text-money-good' : 'text-money-bad'}`}>{fmtRp(d.profit)}</span>
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <p className="font-semibold">Semua batch (sejak awal, bukan cuma 7 hari)</p>
        {anyRemaining && (
          <p className="mt-1 text-xs text-ink-soft">Laba batch memakai modal penuh batch — yang belum terjual masih stok, bukan rugi.</p>
        )}
        {state.batches.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">Belum ada batch.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border text-sm">
            {sortedBatches.map((b) => {
              const p = productById(state, b.productId)
              const sisa = remainingUnits(b)
              const sold = Number(b.unitsSold) || 0
              return (
                <li key={b.id} className="py-2">
                  <div className="flex justify-between gap-2">
                    <span className="font-medium">{p?.name ?? '?'} — {fmtDate(b.date)}</span>
                    <span className={`money shrink-0 ${batchProfit(b, state) >= 0 ? 'text-money-good' : 'text-money-bad'}`}>{fmtRp(batchProfit(b, state))}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-ink-soft">
                      {b.unitsMade} dibuat · {sold} terjual{sisa > 0 ? ` · ${sisa} ${p?.unit ?? 'cup'} masih stok` : ''}
                    </p>
                    <Btn variant="danger" onClick={() => {
                      if (sold > 0) {
                        if (!window.confirm(`Batch ini sudah terjual ${sold} ${p?.unit ?? 'cup'}. Hapus dulu penjualannya di Jualan, baru batch bisa dihapus.`)) return
                        go('jualan')
                        return
                      }
                      if (!window.confirm(`Hapus batch ${p?.name ?? ''} ${fmtDate(b.date)}? Bahan yang dipakai dikembalikan ke stok.`)) return
                      onDeleteBatch(b.id)
                    }}>
                      Hapus batch
                    </Btn>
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
