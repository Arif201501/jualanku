import { useState } from 'react'
import { batchRevenue, fmtDate, fmtRp, nonNeg, productById, remainingUnits, todayStr } from '../lib/calc.js'
import { Btn, Card, Field, NextStep, Num, inputCls } from './ui.jsx'

export default function Sell({ state, onSave, onDeleteSale, go }) {
  const sellable = [...state.batches].sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id))
  const [batchId, setBatchId] = useState(sellable.find((b) => remainingUnits(b) > 0)?.id ?? sellable[0]?.id ?? '')
  const [units, setUnits] = useState('')
  const [price, setPrice] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  // Edit penjualan yang sudah tercatat: { saleIndex, units, price }
  const [editing, setEditing] = useState(null)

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
    setEditing(null)
  }

  function save() {
    if (!batch) return
    if (!jumlah || jumlah <= 0) { setError('Isi jumlah cup yang terjual.'); return }
    if (jumlah > sisa) { setError(`Sisa batch ini cuma ${sisa} ${product?.unit ?? 'cup'}.`); return }
    if (!harga || harga <= 0) { setError('Harga per cup harus lebih dari 0.'); return }
    const sales = [...(batch.sales ?? []), { units: jumlah, price: harga, date: todayStr() }]
    onSave({ ...batch, unitsSold: (Number(batch.unitsSold) || 0) + jumlah, sales })
    setDone(`Tercatat: ${jumlah} ${product?.unit ?? ''} ${product?.name ?? ''} × ${fmtRp(harga)} = ${fmtRp(jumlah * harga)}.`)
    setUnits('')
    setError('')
    if (jumlah >= sisa) {
      const next = sellable.find((b) => b.id !== batch.id && remainingUnits(b) > 0)
      if (next) { setBatchId(next.id); setUnits(''); setPrice(''); setError('') }
    }
  }

  function saveEdit() {
    if (!batch || !editing) return
    const old = batch.sales[editing.saleIndex]
    const newUnits = nonNeg(editing.units)
    const newPrice = nonNeg(editing.price)
    const maxUnits = sisa + (Number(old.units) || 0)
    if (!newUnits || newUnits <= 0) { setError('Jumlah cup harus lebih dari 0.'); return }
    if (newUnits > maxUnits) { setError(`Paling banyak ${maxUnits} ${product?.unit ?? 'cup'} (sisa batch + penjualan ini).`); return }
    if (!newPrice || newPrice <= 0) { setError('Harga per cup harus lebih dari 0.'); return }
    const sales = batch.sales.map((s, i) => (i === editing.saleIndex ? { ...s, units: newUnits, price: newPrice } : s))
    const unitsSold = sales.reduce((sum, s) => sum + (Number(s.units) || 0), 0)
    onSave({ ...batch, sales, unitsSold })
    setEditing(null)
    setError('')
    setDone('Penjualan sudah diubah.')
  }

  function removeSale(saleIndex) {
    if (!batch) return
    const sale = batch.sales[saleIndex]
    if (!window.confirm(`Hapus penjualan ${sale.units} ${product?.unit ?? 'cup'} × ${fmtRp(sale.price)} (${fmtDate(sale.date || batch.date)})?`)) return
    onDeleteSale(batch.id, saleIndex)
    setEditing(null)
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
              <p>Hasil batch ini sejauh ini: <b className="money">{fmtRp(batchRevenue(batch))}</b></p>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Cup terjual" hint={`Paling banyak ${sisa}`}>
              <Num value={units} min={1} onChange={setUnits} placeholder={String(sisa)} />
            </Field>
            <Field label="Harga per cup (Rp)" hint={`Harga biasa: ${fmtRp(hargaDefault)}`}>
              <Num value={price} min={1} onChange={setPrice} placeholder={String(hargaDefault)} />
            </Field>
          </div>
          {jumlah > 0 && harga > 0 && (
            <p className="text-sm">Hasil penjualan ini: <b className="money">{fmtRp(jumlah * harga)}</b></p>
          )}
          {error && <p className="rounded-xl bg-danger-soft p-3 text-sm text-danger">{error}</p>}
          {done && <p className="rounded-xl bg-leaf-soft p-3 text-sm text-leaf">{done}</p>}
          <Btn onClick={save}>Simpan penjualan</Btn>
        </div>
      </Card>

      {batch && (
        <Card>
          <p className="font-semibold">Penjualan batch ini</p>
          <p className="mt-1 text-xs text-ink-soft">Salah ketik? Ubah atau hapus di sini — unit terjual ikut berubah.</p>
          {!batch.sales || batch.sales.length === 0 ? (
            <p className="mt-2 text-sm text-ink-soft">Belum ada penjualan di batch ini.</p>
          ) : (
            <ul className="mt-2 divide-y divide-border text-sm">
              {batch.sales.map((s, i) => (
                <li key={i} className="py-2">
                  {editing?.saleIndex === i ? (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-3">
                        <Field label="Cup terjual">
                          <Num value={editing.units} min={1} onChange={(v) => setEditing({ ...editing, units: v })} />
                        </Field>
                        <Field label="Harga per cup (Rp)">
                          <Num value={editing.price} min={1} onChange={(v) => setEditing({ ...editing, price: v })} />
                        </Field>
                      </div>
                      <div className="flex gap-2">
                        <Btn onClick={saveEdit}>Simpan perubahan</Btn>
                        <Btn variant="ghost" onClick={() => setEditing(null)}>Batal</Btn>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-medium">{fmtDate(s.date || batch.date)} · {s.units} {product?.unit ?? 'cup'} × {fmtRp(s.price)}</p>
                        <p className="text-xs text-ink-soft">Total: <span className="money">{fmtRp((Number(s.units) || 0) * (Number(s.price) || 0))}</span></p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <Btn variant="ghost" onClick={() => { setEditing({ saleIndex: i, units: s.units, price: s.price }); setError(''); setDone('') }}>Edit</Btn>
                        <Btn variant="danger" onClick={() => removeSale(i)}>Hapus</Btn>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  )
}
