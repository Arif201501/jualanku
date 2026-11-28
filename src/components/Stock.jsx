import { useState } from 'react'
import { fmtRp, fmtRpExact, nonNeg, uid } from '../lib/calc.js'
import { Btn, Card, Field, Num, inputCls } from './ui.jsx'

export default function Stock({ state, onSave }) {
  const [editing, setEditing] = useState(null) // {id, name, unit, stock, minStock, buyPrice}
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ name: '', unit: 'gram', stock: 0, minStock: 0, buyPrice: 0 })

  function startEdit(i) {
    setEditing(i.id)
    setForm({ name: i.name, unit: i.unit, stock: i.stock, minStock: i.minStock, buyPrice: i.buyPrice })
    setAdding(false)
  }

  function saveEdit() {
    if (!form.name.trim()) return
    // Nilai negatif tidak pernah lolos: nonNeg(-5) = 0 (Number(-5)||0 = -5
    // adalah bug lama — angka negatif itu truthy).
    onSave({
      ...state,
      ingredients: state.ingredients.map((i) =>
        i.id === editing ? { ...i, name: form.name.trim(), unit: form.unit.trim() || 'unit', stock: nonNeg(form.stock), minStock: nonNeg(form.minStock), buyPrice: nonNeg(form.buyPrice) } : i,
      ),
    })
    setEditing(null)
  }

  function saveAdd() {
    if (!form.name.trim()) return
    onSave({
      ...state,
      ingredients: [...state.ingredients, { id: uid(), name: form.name.trim(), unit: form.unit.trim() || 'unit', stock: nonNeg(form.stock), minStock: nonNeg(form.minStock), buyPrice: nonNeg(form.buyPrice) }],
    })
    setAdding(false)
    setForm({ name: '', unit: 'gram', stock: 0, minStock: 0, buyPrice: 0 })
  }

  function remove(id) {
    if (!window.confirm('Hapus bahan ini? Resep yang memakainya perlu diperbaiki di Pengaturan.')) return
    onSave({ ...state, ingredients: state.ingredients.filter((i) => i.id !== id) })
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Stok bahan</h1>
      {state.ingredients.length === 0 && (
        <Card><p className="text-sm text-ink-soft">Belum ada bahan. Tambah bahan pertama dengan tombol di bawah.</p></Card>
      )}
      {state.ingredients.map((i) => {
        const menipis = Number(i.stock) <= Number(i.minStock)
        const isEdit = editing === i.id
        return (
          <Card key={i.id} className={menipis ? '!bg-warn-soft !ring-warn-soft' : ''}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold">{i.name} <span className="font-normal text-ink-soft">({i.unit})</span></p>
                <p className="text-sm">Stok: <b>{i.stock} {i.unit}</b> · beli lagi kalau sisa {i.minStock} {i.unit}</p>
                <p className="text-sm text-ink-soft">Harga beli: {fmtRpExact(i.buyPrice)} / {i.unit}</p>
                {menipis && <p className="mt-1 text-sm font-semibold text-warn">Stok menipis — segera beli!</p>}
              </div>
              <div className="flex shrink-0 gap-2">
                <Btn variant="ghost" onClick={() => (isEdit ? setEditing(null) : startEdit(i))}>{isEdit ? 'Batal' : 'Edit'}</Btn>
                <Btn variant="danger" onClick={() => remove(i.id)}>Hapus</Btn>
              </div>
            </div>
            {isEdit && (
              <div className="mt-3 space-y-3 border-t border-border pt-3">
                <Field label="Nama bahan"><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Satuan"><input className={inputCls} value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></Field>
                  <Field label="Stok saat ini"><Num value={form.stock} min={0} step={0.1} onChange={(v) => setForm({ ...form, stock: v })} /></Field>
                  <Field label="Batas beli lagi"><Num value={form.minStock} min={0} step={0.1} onChange={(v) => setForm({ ...form, minStock: v })} /></Field>
                  <Field label="Harga beli (Rp per satuan)"><Num value={form.buyPrice} min={0} onChange={(v) => setForm({ ...form, buyPrice: v })} /></Field>
                </div>
                <Btn onClick={saveEdit}>Simpan</Btn>
              </div>
            )}
          </Card>
        )
      })}

      {adding ? (
        <Card>
          <p className="font-semibold">Bahan baru</p>
          <div className="mt-3 space-y-3">
            <Field label="Nama bahan"><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="cth: Kedelai" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Satuan"><input className={inputCls} value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></Field>
              <Field label="Stok awal"><Num value={form.stock} min={0} step={0.1} onChange={(v) => setForm({ ...form, stock: v })} /></Field>
              <Field label="Batas beli lagi"><Num value={form.minStock} min={0} step={0.1} onChange={(v) => setForm({ ...form, minStock: v })} /></Field>
              <Field label="Harga beli (Rp per satuan)"><Num value={form.buyPrice} min={0} onChange={(v) => setForm({ ...form, buyPrice: v })} /></Field>
            </div>
            <div className="flex gap-2">
              <Btn onClick={saveAdd}>Tambah bahan</Btn>
              <Btn variant="ghost" onClick={() => setAdding(false)}>Batal</Btn>
            </div>
          </div>
        </Card>
      ) : (
        <Btn onClick={() => { setAdding(true); setEditing(null); setForm({ name: '', unit: 'gram', stock: 0, minStock: 0, buyPrice: 0 }) }}>+ Tambah bahan</Btn>
      )}
    </div>
  )
}
