// ── Laba — 3 angka kunci + rumus transparan ───────────────────────────
// Omzet − Modal = Laba. Tiga angka selalu terpisah dan berlabel jelas.
// "Modal kembali RpX dari RpY" ditulis eksplisit; kata "Rugi" hanya
// muncul kalau hasil batch kurang dari modal penuh batch itu.
// GENERIK: satuan dari produk; peringatan margin berbasis RASIO —
// HPP/unit >= 70% harga jual rata-rata (kritis >= 80%), bukan angka
// Rupiah tetap (lihat calc.hppWarning). Laba dirinci per produk.

import { useState } from 'react'
import {
  batchCost, batchProfit, batchRevenue, batchUnitCost, dailyBon, dailyCost,
  dailyHppPerUnit, dailyProfit, dailyProfitPerUnit, dailyRevenue, dailyUnitsSold,
  fmtDate, fmtDateShort, fmtRp, hppWarning, isBatchCostIncomplete, last7Days,
  lastNDays, nonNeg, productById, rangeSummary, remainingUnits, salesOnDate,
  summaryByPackaging, summaryByProduct, todayStr,
} from '../lib/calc.js'
import { waLink } from '../lib/data.js'
import { deleteBatch, download, exportCsv, getBonList, payBon, payDirectBon, saveDayClose, setBonDueDate, setDirectBonDueDate } from '../lib/store.js'
import { Btn, Card, ErrorNote, Field, Num, OkNote } from './ui.jsx'

function PeriodTabs({ period, setPeriod }) {
  const tabs = [
    { id: 'hari', label: 'Hari ini' },
    { id: 'minggu', label: 'Minggu ini' },
    { id: 'bulan', label: 'Bulan ini' },
  ]
  return (
    <div className="flex gap-2" role="tablist" aria-label="Periode laporan">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={period === t.id}
          onClick={() => setPeriod(t.id)}
          className={`min-h-12 flex-1 rounded-full px-3 text-sm font-bold ${
            period === t.id ? 'bg-ginger text-white' : 'border-2 border-line bg-white text-ink'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

function BarChart({ days }) {
  const max = Math.max(1, ...days.map((d) => Math.max(0, d.profit)))
  return (
    <div>
      <div className="flex h-28 items-end gap-1.5">
        {days.map((d) => {
          const h = d.profit > 0 ? Math.max(6, Math.round((d.profit / max) * 100)) : 4
          return (
            <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
              <div
                className={`w-full rounded-t-lg ${d.profit < 0 ? 'bg-danger' : 'bg-accent'}`}
                style={{ height: `${h}%` }}
                title={`${d.label}: ${fmtRp(d.profit)}`}
              />
              <span className="text-[10px] font-bold text-ink-soft">{d.label.split(',')[0]}</span>
            </div>
          )
        })}
      </div>
      <p className="mt-1 text-center text-xs text-ink-soft">Laba per hari (batang oranye) — merah berarti hari itu rugi</p>
    </div>
  )
}

export default function Profit({ state, onSave }) {
  const [period, setPeriod] = useState('hari')
  const [cash, setCash] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  const today = todayStr()
  const days7 = last7Days(state)
  const days30 = lastNDays(state, 30)

  let summary, rows, hppPerUnit, profitPerUnit, title, startDate, endDate
  if (period === 'hari') {
    summary = {
      revenue: dailyRevenue(state, today),
      cost: Math.round(dailyCost(state, today)),
      profit: dailyProfit(state, today),
      units: dailyUnitsSold(state, today),
      batches: new Set(salesOnDate(state, today).map((e) => e.batch.id)).size,
    }
    rows = days7.filter((d) => d.date === today)
    hppPerUnit = dailyHppPerUnit(state, today)
    profitPerUnit = dailyProfitPerUnit(state, today)
    title = 'Laba — hari ini'
    startDate = today
    endDate = today
  } else if (period === 'minggu') {
    startDate = todayStr(-6)
    endDate = today
    summary = rangeSummary(state, startDate, endDate)
    rows = days7
    hppPerUnit = summary.units > 0 ? summary.cost / summary.units : 0
    profitPerUnit = summary.units > 0 ? summary.profit / summary.units : 0
    title = 'Laba — 7 hari terakhir'
  } else {
    startDate = todayStr(-29)
    endDate = today
    summary = rangeSummary(state, startDate, endDate)
    rows = days30
    hppPerUnit = summary.units > 0 ? summary.cost / summary.units : 0
    profitPerUnit = summary.units > 0 ? summary.profit / summary.units : 0
    title = 'Laba — 30 hari terakhir'
  }

  // Harga jual rata-rata yang benar-benar diterima periode ini (realized);
  // dipakai sebagai pembanding peringatan margin (rasio, bukan Rp tetap).
  const avgPrice = summary.units > 0 ? summary.revenue / summary.units : 0
  const marginNote = hppPerUnit > 0 && avgPrice > 0 ? hppWarning(hppPerUnit, avgPrice) : ''
  const byProduct = summaryByProduct(state, startDate, endDate)
  const byPackaging = summaryByPackaging(state, startDate, endDate)
  const productRows = Object.values(byProduct).filter((r) => r.units > 0)

  // Modal kembali (S-G): HANYA dari unit yang terjual DI DALAM periode
  // (ledger sales + tanggal, via salesOnDate yang paid-only). Bukan
  // unitsSold sepanjang masa batch — batch yang dibuat sebelum periode
  // tapi baru laku sebagian di periode ini tidak boleh dihitung penuh.
  // Penjualan resale (directSales) tidak punya batch — dikeluarkan dari
  // hitungan kartu ini supaya "dari RpY" tetap merujuk ke modal batch.
  const periodBatchIds = new Set()
  for (const r of rows) {
    for (const e of salesOnDate(state, r.date)) periodBatchIds.add(e.batch.id)
  }
  const periodBatches = (state.batches || []).filter((b) => periodBatchIds.has(b.id))
  const modalPenuh = periodBatches.reduce((s, b) => s + batchCost(b), 0)
  const realBatchIds = new Set(periodBatches.map((b) => b.id))
  let modalKembali = 0
  for (const r of rows) {
    for (const e of salesOnDate(state, r.date)) {
      if (realBatchIds.has(e.batch.id)) modalKembali += e.units * (e.costPerUnit ?? batchUnitCost(e.batch))
    }
  }
  const modalBelumKembali = Math.max(0, Math.round(modalPenuh - modalKembali))

  const bonToday = dailyBon(state, today)
  // dailyRevenue sudah paid-only (bon tidak masuk) — JANGAN kurangi
  // bonToday lagi (dulu double-count saat dailyRevenue masih termasuk bon).
  const cashExpected = dailyRevenue(state, today)
  const cashNum = cash === '' ? null : nonNeg(cash)
  const selisih = cashNum === null ? null : cashNum - cashExpected

  const bons = getBonList(state)
  const waIntl = state.business?.waIntl || ''
  const dayCloses = [...(state.dayCloses || [])].sort((a, b) => b.date.localeCompare(a.date))
  const yesterdayClose = (state.dayCloses || []).find((d) => d.date === todayStr(-1))
  const todayClose = (state.dayCloses || []).find((d) => d.date === today)

  function payBonEntry(bon) {
    const res = bon.direct
      ? payDirectBon(state, bon.sale.id, today)
      : payBon(state, bon.batchId, bon.saleIndex, today)
    if (res.error) {
      setError(res.error)
      return
    }
    onSave(res.state)
    setDone(`Bon ${fmtRp(bon.total)} sudah lunas — masuk omzet/laba hari ini (${fmtDate(today)}).`)
  }

  function changeDueDate(bon, dueDate) {
    const res = bon.direct
      ? setDirectBonDueDate(state, bon.sale.id, dueDate)
      : setBonDueDate(state, bon.batchId, bon.saleIndex, dueDate)
    if (res.error) {
      setError(res.error)
      return
    }
    onSave(res.state)
    setDone('Jatuh tempo bon diperbarui.')
  }

  function saveClose() {
    if (cashNum === null) {
      setError('Isi dulu uang tunai di laci, baru simpan tutup hari.')
      return
    }
    const res = saveDayClose(state, { cash: cashNum, date: today })
    if (res.error) {
      setError(res.error)
      return
    }
    onSave(res.state)
    setDone(`Tutup hari ${fmtDate(today)} tersimpan — selisih ${fmtRp(res.close.diff)}.`)
  }

  const sortedBatches = [...(state.batches || [])].sort((a, b) =>
    (b.date + b.id).localeCompare(a.date + a.id),
  )
  const anyRemaining = sortedBatches.some((b) => remainingUnits(b) > 0)

  function removeBatch(batchId) {
    const b = state.batches.find((x) => x.id === batchId)
    if (!b) return
    const p = productById(state, b.productId)
    // K1: batch yang sudah ada penjualan TIDAK bisa dihapus — sebut
    // aturannya di konfirmasi supaya pengguna tidak kaget ditolak.
    if ((Number(b.unitsSold) || 0) > 0) {
      setError('Batch ini sudah ada penjualan — hapus penjualannya dulu bila memang salah. Batch yang sudah laku tidak bisa dihapus.')
      return
    }
    if (!window.confirm(`Hapus batch ${fmtDate(b.date)} (${b.unitsMade} ${p?.unit ?? 'unit'} ${p?.name ?? ''})?\n\nStok bahan yang terpakai dikembalikan ke Stok.`)) return
    const res = deleteBatch(state, batchId)
    if (res.error) {
      setError(res.error)
      return
    }
    onSave(res.state)
    setDone('Batch sudah dihapus — stok bahan dikembalikan.')
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{title}</h1>

      {state.demo && (
        <p className="rounded-2xl bg-ginger p-3 text-center text-sm font-bold text-white">
          DATA DEMO — angka di layar ini contoh, bukan jualan sungguhan
        </p>
      )}

      <PeriodTabs period={period} setPeriod={setPeriod} />

      {/* 3 angka kunci + rumus. */}
      <Card>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div>
            <p className="text-xs font-bold text-ink-soft">Omzet</p>
            <p className="money text-xl font-bold">{fmtRp(summary.revenue)}</p>
          </div>
          <div>
            <p className="text-xs font-bold text-ink-soft">Modal</p>
            <p className="money text-xl font-bold">{fmtRp(summary.cost)}</p>
          </div>
          <div>
            <p className="text-xs font-bold text-ink-soft">Laba</p>
            <p className={`money text-xl font-bold ${summary.profit < 0 ? 'text-danger' : 'text-leaf'}`}>
              {fmtRp(summary.profit)}
            </p>
          </div>
        </div>
        <p className="mt-2 text-center text-sm font-bold">
          Omzet {fmtRp(summary.revenue)} − Modal {fmtRp(summary.cost)} = Laba {fmtRp(summary.profit)}
        </p>
        <p className="mt-1 text-center text-sm text-ink-soft">
          {summary.units} unit terjual · {summary.batches} batch terjual
        </p>
        {bonToday > 0 && period === 'hari' && (
          <p className="mt-1 text-center text-sm font-bold text-danger">
            Bon (belum dibayar) hari ini: {fmtRp(bonToday)}
          </p>
        )}
      </Card>

      {/* Daftar Bon — belum masuk omzet/laba sampai lunas (S-C + M3). */}
      <Card>
        <p className="font-bold">Bon (belum dibayar){bons.length > 0 ? ` — ${bons.length} bon, total ${fmtRp(bons.reduce((s, b) => s + b.total, 0))}` : ''}</p>
        {bons.length === 0 ? (
          <p className="mt-1 text-sm text-ink-soft">Tidak ada bon — semua penjualan sudah dibayar.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line text-sm">
            {bons.map((bon, idx) => {
              const key = bon.direct ? `direct-${bon.sale.id}` : `${bon.batchId}-${bon.saleIndex}`
              const overdue = bon.dueDate && bon.dueDate < today
              const waMsg = `Halo, ini pengingat bon ${bon.product?.name ?? 'jualan'} ${Number(bon.sale.units) || 0} ${bon.product?.unit ?? 'unit'} (${fmtDate(bon.date)}) sebesar ${fmtRp(bon.total)}${bon.dueDate ? `, jatuh tempo ${fmtDate(bon.dueDate)}` : ''}. Terima kasih.`
              const waHref = waLink(waMsg, waIntl)
              return (
                <li key={key} className="py-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">
                        {bon.product?.name ?? 'Produk'} · {Number(bon.sale.units) || 0} {bon.product?.unit ?? 'unit'} · {fmtDate(bon.date)}
                      </p>
                      <p className="text-xs text-ink-soft">
                        Total <b className="money">{fmtRp(bon.total)}</b>
                        {bon.dueDate ? ` · jatuh tempo ${fmtDate(bon.dueDate)}` : ' · belum ada jatuh tempo'}
                        {overdue && <span className="font-bold text-danger"> · LEWAT JATUH TEMPO</span>}
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        <label className="text-xs text-ink-soft" htmlFor={`due-${idx}`}>Ubah jatuh tempo:</label>
                        <input
                          id={`due-${idx}`}
                          type="date"
                          className="rounded-xl border-2 border-line bg-white px-2 py-1 text-sm"
                          value={bon.dueDate || ''}
                          onChange={(e) => e.target.value && changeDueDate(bon, e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col gap-2">
                      <Btn variant="leaf" onClick={() => payBonEntry(bon)}>Tandai lunas</Btn>
                      {waHref ? (
                        <a className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-2 border-ginger bg-white px-5 text-base font-bold text-ginger" href={waHref} target="_blank" rel="noreferrer">
                          Ingatkan via WA
                        </a>
                      ) : (
                        <span className="text-xs font-bold text-danger">Isi nomor WA usaha di Pengaturan untuk mengingatkan via WA.</span>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        <p className="mt-2 text-xs text-ink-soft">
          Bon tidak masuk omzet/laba. Saat ditandai lunas, bon masuk omzet/laba pada tanggal pelunasan.
        </p>
      </Card>

      {/* B2 — produk paling untung + minggu ini vs minggu lalu. */}
      <Card>
        <p className="font-bold">Produk paling untung (periode ini)</p>
        {(() => {
          const top = productRows.reduce((best, r) => (!best || r.profit > best.profit ? r : best), null)
          if (!top) return <p className="mt-1 text-sm text-ink-soft">Belum ada penjualan di periode ini.</p>
          return (
            <p className="mt-1 text-sm">
              <b>{top.product?.name ?? 'Produk'}</b> — laba <b className="money text-leaf">{fmtRp(top.profit)}</b> dari {top.units} {top.product?.unit ?? 'unit'} (omzet {fmtRp(top.revenue)})
            </p>
          )
        })()}
        {(() => {
          const weekNow = rangeSummary(state, todayStr(-6), today)
          const weekPrev = rangeSummary(state, todayStr(-13), todayStr(-7))
          const delta = (now, prev) => {
            const d = now - prev
            const pct = prev !== 0 ? Math.round((d / Math.abs(prev)) * 100) : null
            const arrow = d > 0 ? 'naik' : d < 0 ? 'turun' : 'sama'
            return `${arrow} ${fmtRp(Math.abs(d))}${pct !== null ? ` (${Math.abs(pct)}%)` : ''}`
          }
          return (
            <div className="mt-3 border-t border-line pt-3">
              <p className="font-bold">Minggu ini vs minggu lalu</p>
              <p className="mt-1 text-sm">
                Omzet: <b className="money">{fmtRp(weekNow.revenue)}</b> vs {fmtRp(weekPrev.revenue)} — {delta(weekNow.revenue, weekPrev.revenue)}
              </p>
              <p className="mt-1 text-sm">
                Laba: <b className="money">{fmtRp(weekNow.profit)}</b> vs {fmtRp(weekPrev.profit)} — {delta(weekNow.profit, weekPrev.profit)}
              </p>
            </div>
          )
        })()}
      </Card>

      {/* Laba/unit + HPP/unit + peringatan margin (rasio terhadap harga jual). */}
      <Card>
        <div className="grid grid-cols-2 gap-2 text-center">
          <div>
            <p className="text-xs font-bold text-ink-soft">Laba / unit</p>
            <p className="money text-2xl font-bold text-leaf">{fmtRp(Math.round(profitPerUnit))}</p>
          </div>
          <div>
            <p className="text-xs font-bold text-ink-soft">HPP / unit (modal per unit)</p>
            <p className="money text-2xl font-bold">{fmtRp(Math.round(hppPerUnit))}</p>
          </div>
        </div>
        <p className="mt-1 text-center text-xs text-ink-soft">
          {avgPrice > 0
            ? `Harga jual rata-rata ${fmtRp(Math.round(avgPrice))} · Laba/unit = harga rata-rata − HPP/unit`
            : 'Belum ada penjualan di periode ini.'}
        </p>
        {marginNote && (
          <p className="mt-2 rounded-2xl bg-danger-soft p-3 text-sm font-bold text-danger">
            {marginNote}
            {' '}Harga tidak diubah otomatis — keputusan tetap di tanganmu.
          </p>
        )}
      </Card>

      {/* Laba per produk. */}
      {productRows.length > 0 && (
        <Card>
          <p className="font-bold">Laba per produk</p>
          <ul className="mt-2 divide-y divide-line text-sm">
            {productRows.map((r) => (
              <li key={r.product?.id ?? 'unknown'} className="py-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{r.product?.name ?? 'Produk dihapus'}</p>
                    <p className="text-xs text-ink-soft">
                      {r.units} {r.product?.unit ?? 'unit'} terjual · omzet {fmtRp(r.revenue)} · modal {fmtRp(r.cost)}
                    </p>
                    <p className="text-xs text-ink-soft">
                      HPP/unit {fmtRp(Math.round(r.hppPerUnit))} · harga rata-rata {fmtRp(Math.round(r.avgPrice))}
                    </p>
                    {r.hppPerUnit > 0 && r.avgPrice > 0 && hppWarning(r.hppPerUnit, r.avgPrice, r.product?.warnHppPct ?? 70, r.product?.critHppPct ?? 80) && (
                      <p className="mt-1 font-bold text-danger">{hppWarning(r.hppPerUnit, r.avgPrice, r.product?.warnHppPct ?? 70, r.product?.critHppPct ?? 80)}</p>
                    )}
                  </div>
                  <p className={`money font-bold ${r.profit < 0 ? 'text-danger' : 'text-leaf'}`}>
                    {fmtRp(r.profit)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Laba per kemasan (Plastik/Cup). */}
      {byPackaging.length > 0 && (
        <Card>
          <p className="font-bold">Laba per kemasan</p>
          <ul className="mt-2 divide-y divide-line text-sm">
            {byPackaging.map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-2 py-2">
                <div>
                  <p className="font-medium">{r.name}</p>
                  <p className="text-xs text-ink-soft">
                    {r.units} porsi terjual · omzet {fmtRp(r.revenue)} · modal {fmtRp(r.cost)}
                  </p>
                </div>
                <p className={`money font-bold ${r.profit < 0 ? 'text-danger' : 'text-leaf'}`}>{fmtRp(r.profit)}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {modalPenuh > 0 && modalBelumKembali > 0 && (
        <Card>
          <p className="text-sm">
            Modal kembali <b className="money">{fmtRp(Math.round(modalKembali))}</b> dari{' '}
            <b className="money">{fmtRp(modalPenuh)}</b> — sisa{' '}
            <b className="money">{fmtRp(modalBelumKembali)}</b> masih jadi stok, bukan rugi.
          </p>
        </Card>
      )}

      {period !== 'hari' && (
        <Card>
          <p className="font-bold">Grafik laba harian — {period === 'minggu' ? '7 hari terakhir' : '14 hari terakhir'}</p>
          <div className="mt-3">
            <BarChart days={period === 'minggu' ? days7 : days30.slice(-14)} />
          </div>
        </Card>
      )}

      {/* Rincian per hari. */}
      <Card>
        <p className="font-bold">{period === 'hari' ? 'Rincian hari ini' : period === 'minggu' ? 'Rincian 7 hari terakhir' : 'Rincian 30 hari terakhir'}</p>
        <ul className="mt-2 divide-y divide-line text-sm">
          {rows.map((d) => (
            <li key={d.date} className="flex items-center justify-between gap-2 py-2">
              <div>
                <p className="font-medium">{fmtDateShort(d.date)}</p>
                <p className="text-xs text-ink-soft">
                  {d.batches} batch · {d.unitsSold} terjual · omzet {fmtRp(d.revenue)}
                </p>
              </div>
              <p className={`money font-bold ${d.profit < 0 ? 'text-danger' : 'text-leaf'}`}>
                {fmtRp(d.profit)}
              </p>
            </li>
          ))}
        </ul>
        {rows.every((d) => d.unitsSold === 0) && (
          <p className="mt-2 text-sm text-ink-soft">Belum ada penjualan di periode ini.</p>
        )}
      </Card>

      {/* Tutup hari — cocokkan uang laci. */}
      <Card>
        <p className="font-bold">Tutup hari — cocokkan uang laci</p>
        <p className="mt-1 text-sm text-ink-soft">
          Seharusnya di laci (omzet tunai hari ini, bon tidak dihitung):{' '}
          <b className="money">{fmtRp(cashExpected)}</b>
        </p>
        <div className="mt-3">
          <Field label="Uang tunai di laci sekarang (Rp)">
            <Num value={cash} onChange={setCash} placeholder="cth: 50000" />
          </Field>
        </div>
        {selisih !== null && (
          <p className={`mt-2 rounded-2xl p-3 text-sm font-bold ${selisih === 0 ? 'bg-leaf-soft text-leaf' : 'bg-danger-soft text-danger'}`}>
            {selisih === 0
              ? 'Cocok — uang laci sama dengan hitungan aplikasi.'
              : selisih > 0
                ? `Selisih ${fmtRp(selisih)} LEBIH — ada uang lebih di laci.`
                : `Selisih ${fmtRp(-selisih)} KURANG — uang laci kurang dari hitungan.`}
          </p>
        )}
        <div className="mt-3">
          <Btn variant="secondary" onClick={saveClose} disabled={cashNum === null}>
            Simpan tutup hari
          </Btn>
        </div>
        {yesterdayClose && todayClose && (
          <p className="mt-2 text-sm">
            Kemarin vs hari ini: omzet {fmtRp(yesterdayClose.revenue)} → <b className="money">{fmtRp(todayClose.revenue)}</b> · laba {fmtRp(yesterdayClose.profit)} → <b className="money">{fmtRp(todayClose.profit)}</b>
          </p>
        )}
        {dayCloses.length > 0 && (
          <ul className="mt-2 divide-y divide-line text-sm">
            {dayCloses.slice(0, 7).map((d) => (
              <li key={d.date} className="flex items-center justify-between gap-2 py-2">
                <div>
                  <p className="font-medium">{fmtDate(d.date)}</p>
                  <p className="text-xs text-ink-soft">
                    omzet {fmtRp(d.revenue)} · laba {fmtRp(d.profit)} · laci {fmtRp(d.cashCounted)} (diharapkan {fmtRp(d.cashExpected)})
                  </p>
                </div>
                <p className={`money font-bold ${d.diff === 0 ? 'text-leaf' : 'text-danger'}`}>
                  {d.diff === 0 ? 'Cocok' : fmtRp(d.diff)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Semua batch — judul ini HANYA untuk daftar semua batch. */}
      <Card>
        <p className="font-bold">Semua batch</p>
        {anyRemaining && (
          <p className="mt-1 text-xs text-ink-soft">
            Laba batch memakai modal penuh batch — yang belum terjual masih stok, bukan rugi.
          </p>
        )}
        {sortedBatches.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">Belum ada batch.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line text-sm">
            {sortedBatches.map((b) => {
              const cost = batchCost(b)
              const hasil = batchRevenue(b)
              const laba = batchProfit(b)
              const sisa = remainingUnits(b)
              const p = productById(state, b.productId)
              const batchUnit = p?.unit ?? 'unit'
              return (
                <li key={b.id} className="py-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{fmtDate(b.date)} · {p?.name ?? ''}</p>
                      <p className="text-xs text-ink-soft">
                        {b.unitsMade} dibuat · {b.unitsSold} terjual
                        {sisa > 0 ? ` · ${sisa} ${batchUnit} masih stok` : ''}
                      </p>
                      <p className="text-xs text-ink-soft">
                        Modal {fmtRp(cost)} · Hasil {fmtRp(hasil)}
                      </p>
                      {isBatchCostIncomplete(b) && (
                        <p className="mt-1 font-bold text-danger">
                          Modal tidak lengkap — ada bahan batch ini yang harga belinya tidak tercatat, laba bisa terlihat lebih besar dari sebenarnya.
                        </p>
                      )}
                      <p className="mt-0.5">
                        {sisa > 0 ? (
                          <span>
                            Laba sejauh ini:{' '}
                            <b className={`money ${laba < 0 ? 'text-danger' : 'text-leaf'}`}>{fmtRp(laba)}</b>
                          </span>
                        ) : laba < 0 ? (
                          <span className="font-bold text-danger">Rugi {fmtRp(laba)}</span>
                        ) : (
                          <span>
                            Laba: <b className="money text-leaf">{fmtRp(laba)}</b>
                          </span>
                        )}
                      </p>
                    </div>
                    <Btn variant="danger" onClick={() => removeBatch(b.id)}>Hapus</Btn>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        <ErrorNote text={error} />
        <OkNote text={done} />
      </Card>

      <Btn
        variant="secondary"
        onClick={() => download(`laporan-jualanku-${todayStr()}.csv`, exportCsv(state), 'text/csv')}
      >
        Unduh laporan (CSV)
      </Btn>
    </div>
  )
}
