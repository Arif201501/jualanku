import { useMemo, useState } from 'react'
import { fmtRp, ingredientById, nonNeg, productById, scaleRecipe, snapshotUsage, todayStr, uid, validateUsage } from '../lib/calc.js'
import { Btn, Card, Field, NextStep, Num, inputCls } from './ui.jsx'

export default function Produce({ state, onSave, go }) {
  const [productId, setProductId] = useState(state.products[0]?.id ?? '')
  const [date, setDate] = useState(todayStr())
  // Produksi HANYA per batch utuh (1 batch = ukuran resep, mis. 10 cup).
  // Gas dihitung 1 per batch dan GDL ditimbang per batch — tidak pernah
  // 0,1 batch gas atau 0,4 g GDL yang tidak bisa ditimbang.
  const [batches, setBatches] = useState(1)
  const [usage, setUsage] = useState(null) // null = pakai resep (per batch)
  const [error, setError] = useState('')

  const product = productById(state, productId)
  const size = product?.batchSize || 10
  const unitsMade = batches * size
  const unitLabel = product?.unit ? product.unit.charAt(0).toUpperCase() + product.unit.slice(1) : 'Cup'

  const defaultUsage = useMemo(() => {
    if (!product) return []
    return scaleRecipe(product.recipe, unitsMade, size).usage
  }, [product, unitsMade, size])

  const shownUsage = usage ?? defaultUsage
  const visibleUsageCount = shownUsage.filter((u) => ingredientById(state, u.ingredientId)).length
  const modal = shownUsage.reduce((s, u) => {
    const ing = ingredientById(state, u.ingredientId)
    return s + (Number(u.qty) || 0) * (ing ? Number(ing.buyPrice) || 0 : 0)
  }, 0)

  function pickProduct(id) {
    const p = productById(state, id)
    setProductId(id)
    setBatches(1)
    setUsage(null)
    setError('')
  }

  function setQty(ingredientId, qty) {
    const base = usage ?? defaultUsage
    setUsage(base.map((u) => (u.ingredientId === ingredientId ? { ...u, qty: nonNeg(qty) } : u)))
  }

  function save() {
    if (!product) { setError('Pilih produk dulu.'); return }
    if (!batches || batches <= 0) { setError('Jumlah batch harus lebih dari 0.'); return }
    const usageError = validateUsage(shownUsage, state)
    if (usageError) { setError(usageError); return }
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
            <Field label="Batch" hint={`1 batch = ${size} ${product?.unit ?? ''}`}>
              <Num value={batches} min={1} onChange={(v) => { setBatches(Math.max(1, Number(v) || 1)); setUsage(null) }} />
            </Field>
          </div>
          <p className="rounded-xl bg-surface-warm p-3 text-sm">
            {unitLabel} jadi: <b>{unitsMade} {product?.unit ?? ''}</b> ({batches} batch)
          </p>
          <p className="text-xs text-ink-soft">
            Resep dibuat per batch penuh supaya takarannya pas: gas 1 per batch, GDL 4 gram per batch.
            Tidak bisa setengah batch — kalau cuma butuh sedikit, buat 1 batch saja.
          </p>

          <details className="rounded-xl bg-surface-warm p-3">
            <summary className="flex min-h-12 cursor-pointer items-center text-sm font-medium text-ink">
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
            <p className="mt-2 text-xs text-ink-soft">Jumlah bahan ikut resep dan menyesuaikan jumlah batch di atas. Ubah kalau takarannya beda.</p>
          </details>

          <p className="rounded-xl bg-surface-warm p-3 text-sm">
            Modal batch ini: <b className="money">{fmtRp(modal)}</b>
          </p>

          {product?.technique && (
            <details className="rounded-xl bg-leaf-soft p-3 text-sm text-leaf">
              <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Cara membuat — {product.name} (buka panduan)</summary>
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
