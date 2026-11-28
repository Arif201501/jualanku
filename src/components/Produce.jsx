import { useMemo, useState } from 'react'
import { fmtRp, ingredientById, productById, snapshotUsage, todayStr, uid } from '../lib/calc.js'
import { Btn, Card, Field, NextStep, Num, inputCls } from './ui.jsx'

export default function Produce({ state, onSave, go }) {
  const [productId, setProductId] = useState(state.products[0]?.id ?? '')
  const [date, setDate] = useState(todayStr())
  const [unitsMade, setUnitsMade] = useState(state.products[0]?.batchSize ?? 4)
  const [usage, setUsage] = useState(null) // null = pakai resep (diskala)
  const [error, setError] = useState('')

  const product = productById(state, productId)

  // Bahan terpakai default: resep × (unit jadi / ukuran batch resep).
  const defaultUsage = useMemo(() => {
    if (!product) return []
    const scale = (Number(unitsMade) || 0) / (product.batchSize || 1)
    return (product.recipe || []).map((r) => ({ ingredientId: r.ingredientId, qty: r.qty * scale }))
  }, [product, unitsMade])

  const shownUsage = usage ?? defaultUsage
  // MINOR-3 (review ronde 3): judul menghitung HANYA baris yang benar-benar
  // tampil — bahan yang sudah dihapus di Stok tidak dirender (return null
  // di map bawah), jadi tidak boleh ikut dihitung di "(N bahan)".
  const visibleUsageCount = shownUsage.filter((u) => ingredientById(state, u.ingredientId)).length
  const modal = shownUsage.reduce((s, u) => {
    const ing = ingredientById(state, u.ingredientId)
    return s + (Number(u.qty) || 0) * (ing ? Number(ing.buyPrice) || 0 : 0)
  }, 0)

  function pickProduct(id) {
    const p = productById(state, id)
    setProductId(id)
    setUnitsMade(p?.batchSize ?? 1)
    setUsage(null)
    setError('')
  }

  function setQty(ingredientId, qty) {
    const base = usage ?? defaultUsage
    setUsage(base.map((u) => (u.ingredientId === ingredientId ? { ...u, qty } : u)))
  }

  function save() {
    if (!product) { setError('Pilih produk dulu.'); return }
    if (!unitsMade || unitsMade <= 0) { setError('Jumlah unit jadi harus lebih dari 0.'); return }
    const kurang = shownUsage.filter((u) => {
      const ing = ingredientById(state, u.ingredientId)
      return ing && (Number(u.qty) || 0) > Number(ing.stock)
    })
    if (kurang.length > 0) {
      setError(`Stok tidak cukup: ${kurang.map((u) => ingredientById(state, u.ingredientId)?.name).join(', ')}. Kurangi pemakaian atau tambah stok dulu.`)
      return
    }
    onSave({
      id: uid(),
      productId,
      date,
      // Snapshot harga beli tiap bahan SAAT produksi (KRITIS-1): edit harga
      // beli / hapus bahan sesudahnya tidak mengubah modal batch ini.
      usage: snapshotUsage(shownUsage.map((u) => ({ ingredientId: u.ingredientId, qty: Number(u.qty) || 0 })), state),
      unitsMade: Number(unitsMade),
      unitsSold: 0,
      price: product.price,
    })
  }

  if (state.products.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold">Produksi — batch baru</h1>
        <NextStep
          title="Belum ada produk"
          text="Tambah produk dulu di Pengaturan — isi nama, harga jual, dan bahannya."
          actionLabel="Buka Pengaturan"
          onAction={() => go('pengaturan')}
        />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Produksi — batch baru</h1>
      <Card>
        <div className="space-y-4">
          <Field label="Produk">
            <select className={inputCls} value={productId} onChange={(e) => pickProduct(e.target.value)}>
              {state.products.map((p) => <option key={p.id} value={p.id}>{p.name} — {fmtRp(p.price)}/{p.unit}</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tanggal">
              <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label={`Cup jadi`} hint={`Resep untuk ${product?.batchSize ?? ''} ${product?.unit ?? ''}`}>
              <Num value={unitsMade} min={1} onChange={(v) => { setUnitsMade(v); setUsage(null) }} />
            </Field>
          </div>

          <details className="rounded-xl bg-surface-warm p-3">
            <summary className="cursor-pointer text-sm font-medium text-ink">
              Bahan terpakai ({visibleUsageCount} bahan) — lihat / ubah
            </summary>
            <div className="mt-2 space-y-2">
              {shownUsage.map((u) => {
                const ing = ingredientById(state, u.ingredientId)
                if (!ing) return null
                const kurang = (Number(u.qty) || 0) > Number(ing.stock)
                return (
                  <div key={u.ingredientId} className="flex items-center gap-2">
                    <span className="w-28 shrink-0 text-sm">{ing.name} <span className="text-ink-soft">({ing.unit})</span></span>
                    <Num value={u.qty} min={0} step={0.1} onChange={(v) => setQty(u.ingredientId, v)} />
                    <span className={`w-24 shrink-0 text-right text-xs ${kurang ? 'font-semibold text-danger' : 'text-ink-soft'}`}>
                      stok {ing.stock} {ing.unit}
                    </span>
                  </div>
                )
              })}
            </div>
            <p className="mt-2 text-xs text-ink-soft">Jumlah bahan ikut resep dan menyesuaikan jumlah cup di atas. Ubah kalau takarannya beda.</p>
          </details>

          <p className="rounded-xl bg-surface-warm p-3 text-sm">
            Modal batch ini: <b>{fmtRp(modal)}</b>
          </p>

          {product?.technique && (
            <details className="rounded-xl bg-leaf-soft p-3 text-sm text-leaf">
              <summary className="cursor-pointer font-semibold">Cara membuat — {product.name} (buka panduan)</summary>
              <p className="mt-1 whitespace-pre-wrap">{product.technique}</p>
            </details>
          )}

          {error && <p className="rounded-xl bg-danger-soft p-3 text-sm text-danger">{error}</p>}
          <Btn onClick={save}>Simpan batch (stok berkurang)</Btn>
        </div>
      </Card>
    </div>
  )
}
