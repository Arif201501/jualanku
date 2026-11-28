import { useState } from 'react'
import { batchRevenue, fmtDate, fmtRp, productById, remainingUnits, todayStr } from '../lib/calc.js'
import { Btn, Card, Field, NextStep, Num, inputCls } from './ui.jsx'

export default function Sell({ state, onSave, go }) {
  const sellable = [...state.batches].sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id))
  const [batchId, setBatchId] = useState(sellable.find((b) => remainingUnits(b) > 0)?.id ?? sellable[0]?.id ?? '')
  const [units, setUnits] = useState('')
  const [price, setPrice] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  const batch = state.batches.find((b) => b.id === batchId)
  const product = batch ? productById(state, batch.productId) : null
  const sisa = batch ? remainingUnits(batch) : 0
  const hargaDefault = batch ? batch.price : 0
  const harga = price === '' ? hargaDefault : Number(price)
  const jumlah = units === '' ? 0 : Number(units)

  function pickBatch(id) {
    setBatchId(id)
    setUnits('')
    setPrice('')
    setError('')
    setDone('')
  }

  function save() {
    if (!batch) return
    if (!jumlah || jumlah <= 0) { setError('Isi jumlah cup yang terjual.'); return }
    if (jumlah > sisa) { setError(`Sisa batch ini cuma ${sisa} ${product?.unit ?? 'cup'}.`); return }
    if (!harga || harga <= 0) { setError('Harga per cup harus lebih dari 0.'); return }
    // Catat penjualan ke ledger batch (units × harga saat itu) supaya hasil
    // penjualan lama tidak ikut berubah kalau harga jual berikutnya beda.
    // Setiap penjualan membawa tanggalnya sendiri (KRITIS-2): laba/terjual
    // harian dihitung dari TANGGAL PENJUALAN, bukan tanggal batch dibuat.
    const sales = [...(batch.sales ?? []), { units: jumlah, price: harga, date: todayStr() }]
    onSave({ ...batch, unitsSold: (Number(batch.unitsSold) || 0) + jumlah, sales })
    setDone(`Tercatat: ${jumlah} ${product?.unit ?? ''} ${product?.name ?? ''} × ${fmtRp(harga)} = ${fmtRp(jumlah * harga)}.`)
    setUnits('')
    setError('')
    // Kalau batch ini habis terjual, pindah otomatis ke batch berikutnya yang masih ada sisa.
    if (jumlah >= sisa) {
      const next = sellable.find((b) => b.id !== batch.id && remainingUnits(b) > 0)
      if (next) { setBatchId(next.id); setUnits(''); setPrice(''); setError('') }
    }
  }

  if (state.batches.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold">Jualan — catat penjualan</h1>
        <NextStep
          title="Belum ada batch — belum ada yang bisa dijual"
          text="Catat dulu batch yang dibuat di Produksi, baru catat penjualannya di sini."
          actionLabel="Catat produksi"
          onAction={() => go('produksi')}
        />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Jualan — catat penjualan</h1>
      <Card>
        <div className="space-y-4">
          <Field label="Batch">
            <select className={inputCls} value={batchId} onChange={(e) => pickBatch(e.target.value)}>
              {sellable.map((b) => {
                const p = productById(state, b.productId)
                return (
                  <option key={b.id} value={b.id}>
                    {fmtDate(b.date)} — {p?.name ?? '?'} (sisa {remainingUnits(b)} {p?.unit ?? ''})
                  </option>
                )
              })}
            </select>
          </Field>
          {batch && (
            <div className="space-y-1 rounded-xl bg-surface-warm p-3 text-sm">
              <p>Batch {fmtDate(batch.date)} · dibuat {batch.unitsMade} · sudah terjual {batch.unitsSold} · <b>sisa {sisa} {product?.unit ?? ''}</b></p>
              <p>Hasil batch ini sejauh ini: <b>{fmtRp(batchRevenue(batch))}</b></p>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Cup terjual`} hint={`Paling banyak ${sisa}`}>
              <Num value={units} min={1} onChange={setUnits} placeholder={String(sisa)} />
            </Field>
            <Field label="Harga per cup (Rp)" hint={`Harga biasa: ${fmtRp(hargaDefault)}`}>
              <Num value={price} min={1} onChange={setPrice} placeholder={String(hargaDefault)} />
            </Field>
          </div>
          {jumlah > 0 && harga > 0 && (
            <p className="text-sm">Hasil penjualan ini: <b>{fmtRp(jumlah * harga)}</b></p>
          )}
          {error && <p className="rounded-xl bg-danger-soft p-3 text-sm text-danger">{error}</p>}
          {done && <p className="rounded-xl bg-leaf-soft p-3 text-sm text-leaf">{done}</p>}
          <Btn onClick={save}>Simpan penjualan</Btn>
        </div>
      </Card>
    </div>
  )
}
