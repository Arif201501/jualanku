import { useState } from 'react'
import { batchCost, batchProfit, batchRevenue, fmtDate, fmtRp, productById, remainingUnits } from '../lib/calc.js'
import { Btn, Card, Field, Num, inputCls } from './ui.jsx'

export default function Sell({ state, onSave }) {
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
    if (!jumlah || jumlah <= 0) { setError('Isi jumlah unit yang terjual.'); return }
    if (jumlah > sisa) { setError(`Sisa batch ini cuma ${sisa} ${product?.unit ?? 'unit'}.`); return }
    if (!harga || harga <= 0) { setError('Harga per unit harus lebih dari 0.'); return }
    onSave({ ...batch, unitsSold: (Number(batch.unitsSold) || 0) + jumlah, price: harga })
    setDone(`Tercatat: ${jumlah} ${product?.unit ?? ''} ${product?.name ?? ''} × ${fmtRp(harga)} = ${fmtRp(jumlah * harga)}.`)
    setUnits('')
    setError('')
  }

  if (state.batches.length === 0) {
    return <Card><p className="text-sm text-ink-soft">Belum ada batch. Catat produksi dulu.</p></Card>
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
            <p className="rounded-xl bg-surface-warm p-3 text-sm">
              Batch {fmtDate(batch.date)} · dibuat {batch.unitsMade} · sudah terjual {batch.unitsSold} ·{' '}
              <b>sisa {sisa} {product?.unit ?? ''}</b> · modal {fmtRp(batchCost(batch, state))} · hasil sejauh ini {fmtRp(batchRevenue(batch))} · laba {fmtRp(batchProfit(batch, state))}
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Unit terjual (${product?.unit ?? ''})`} hint={`Maks ${sisa}`}>
              <Num value={units} min={1} onChange={setUnits} placeholder={String(sisa)} />
            </Field>
            <Field label="Harga per unit (Rp)" hint={`Harga produk: ${fmtRp(hargaDefault)}`}>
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
