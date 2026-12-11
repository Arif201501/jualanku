// ── Produksi — catat batch (kelipatan batch utuh) ─────────────────────
// GENERIK: produk dipilih (bila lebih dari 1 produk), ukuran batch +
// resep dibaca dari produk itu. Baris resep 'perBatch' dihitung per batch
// penuh, baris 'perUnit' per unit jadi; bahan yang satuannya 'batch'
// selalu bilangan bulat dan bahan dengan langkahTimbang > 1 harus
// kelipatan langkahnya (lihat calc.scaleRecipe / validateUsage).
// Modal batch di-snapshot saat produksi.

import { useState } from 'react'
import {
  batchCost, fmtRp, fmtStock, ingredientById, isBatchCostIncomplete, productPackagings, recipeMode,
  scaleRecipe, snapshotUsage, todayStr, usageWarnings, validateUsage,
} from '../lib/calc.js'
import { recordBatch } from '../lib/store.js'
import { Btn, Card, ErrorNote, Field, NextStep, Num, OkNote, Stepper } from './ui.jsx'

export default function Produce({ state, onSave, go }) {
  const products = state.products || []
  const [productId, setProductId] = useState(products[0]?.id ?? '')
  const product = products.find((p) => p.id === productId) || products[0]
  const [batches, setBatches] = useState(1)
  const [usage, setUsage] = useState(null) // null = ikut skala resep
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [warnings, setWarnings] = useState([]) // warnings dari recordBatch (S-M)

  if (!product) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold">Produksi</h1>
        <NextStep
          title="Belum ada produk"
          text="Tambah produk dulu di Pengaturan, baru catat produksi."
          actionLabel="Buka Pengaturan"
          onAction={() => go('pengaturan')}
        />
      </div>
    )
  }

  const size = Number(product.batchSize) || 10
  const scaled = scaleRecipe(product.recipe || [], batches * size, size, state)
  const shownUsage = usage ?? scaled.usage
  // Hanya baris yang bahannya masih ada di Stok yang dihitung tampil.
  const visibleUsage = shownUsage.filter((u) => ingredientById(state, u.ingredientId))
  const modal = batchCost({ usage: snapshotUsage(shownUsage, state) })
  const modalIncomplete = isBatchCostIncomplete({ usage: snapshotUsage(shownUsage, state) })
  // Peringatan takaran saat pengguna mengedit takaran manual (override):
  // langkahTimbang jadi WARNING, bukan error keras (S-L).
  const overrideWarnings = usage === null ? [] : usageWarnings(shownUsage, state)
  const kurang = shownUsage.filter((u) => {
    const ing = ingredientById(state, u.ingredientId)
    return ing && (Number(u.qty) || 0) > Number(ing.stock)
  })

  function changeProduct(id) {
    setProductId(id)
    setBatches(1)
    setUsage(null)
    setError('')
    setDone('')
  }

  function changeBatches(n) {
    setBatches(Math.max(1, n))
    setUsage(null)
    setError('')
    setDone('')
  }

  function setQty(ingredientId, v) {
    const base = usage ?? scaled.usage
    // Teruskan mentah (tanpa clamp) — takaran ≤ 0 ditolak validateUsage
    // saat simpan dengan pesan yang jelas; Num menampilkan peringatan.
    setUsage(base.map((u) => (u.ingredientId === ingredientId ? { ...u, qty: v } : u)))
  }

  function save() {
    setError('')
    setDone('')
    setWarnings([])
    const usageError = validateUsage(shownUsage, state)
    if (usageError) {
      setError(`${usageError}\nUbah takarannya dulu, baru simpan.`)
      return
    }
    const res = recordBatch(state, product.id, batches, usage === null ? null : shownUsage)
    if (res.error) {
      setError(res.error)
      return
    }
    onSave(res.state)
    // S-M: warnings dari produceBatches diteruskan + ditampilkan, bukan dibuang.
    setWarnings(res.warnings || [])
    setDone(
      `Tersimpan: ${batches} batch (${batches * size} ${product.unit} ${product.name}). Modal ${fmtRp(res.modal)}.`,
    )
    setUsage(null)
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Produksi — buat hari ini</h1>

      {products.length > 1 && (
        <Card>
          <Field label="Produk yang dibuat">
            <select
              className="w-full min-h-12 rounded-2xl border-2 border-line bg-white px-4 text-base text-ink"
              value={product.id}
              onChange={(e) => changeProduct(e.target.value)}
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {fmtRp(p.price)}/{p.unit} · resep per {p.batchSize} {p.unit}
                </option>
              ))}
            </select>
          </Field>
        </Card>
      )}

      <Card>
        <Field
          label={`Berapa batch? (1 batch = ${size} ${product.unit})`}
          hint="Resep dibuat per batch penuh supaya takaran bahan per batch pas."
        >
          <Stepper value={batches} onChange={changeBatches} min={1} label="Jumlah batch" />
        </Field>
        <p className="mt-3 text-sm">
          Jadi <b>{batches * size} porsi</b> {product.name}
          {productPackagings(product).length > 0
            ? <> · {productPackagings(product).map((pk) => `${pk.name} ${fmtRp(pk.price)}`).join(' · ')}</>
            : <> · Harga jual <b className="money">{fmtRp(product.price)}/{product.unit}</b></>}
        </p>
        {scaled.error && <div className="mt-2"><ErrorNote text={scaled.error} /></div>}
        {product.potongStokSaatJualan && (
          <p className="mt-2 rounded-2xl bg-cream-deep p-3 text-sm font-bold text-ink">
            Mode potong-saat-jualan aktif untuk produk ini: produksi TIDAK mengurangi stok bahan — stok dipotong tiap penjualan (lihat Pengaturan → Produk).
          </p>
        )}
        {scaled.warnings?.length > 0 && (
          <p className="mt-2 rounded-2xl bg-danger-soft p-3 text-sm font-medium text-danger">
            {scaled.warnings.join('\n')}
          </p>
        )}
      </Card>

      <Card>
        <p className="font-bold">Bahan terpakai ({visibleUsage.length} bahan)</p>
        <ul className="mt-2 space-y-2 text-sm">
          {shownUsage.map((u) => {
            const ing = ingredientById(state, u.ingredientId)
            if (!ing) return null
            const need = Number(u.qty) || 0
            const short = need > Number(ing.stock)
            const mode = recipeMode(u)
            return (
              <li key={u.ingredientId} className="flex items-center gap-2">
                <span className="w-28 shrink-0 font-medium">
                  {ing.name} <span className="font-normal text-ink-soft">({ing.unit})</span>
                  <span className="block text-xs font-normal text-ink-soft">
                    {mode === 'perUnit' ? `per ${product.unit}` : 'per batch'}
                  </span>
                </span>
                <div className="w-24 shrink-0">
                  <Num
                    value={u.qty}
                    step={0.1}
                    onChange={(v) => setQty(u.ingredientId, v)}
                  />
                </div>
                <span className={short ? 'font-bold text-danger' : 'text-ink-soft'}>
                  / stok {fmtStock(ing.stock, ing.unit)}
                  {short ? ' — kurang!' : ''}
                </span>
              </li>
            )
          })}
        </ul>
        <p className="mt-3 text-sm">
          Modal batch ini: <b className="money text-xl">{fmtRp(modal)}</b>
        </p>
        {modalIncomplete && (
          <p className="mt-2 rounded-2xl bg-danger-soft p-3 text-sm font-bold text-danger">
            Modal tidak lengkap — ada bahan yang harga belinya tidak tercatat di Stok. Isi harga beli bahan itu dulu supaya modal batch ini benar.
          </p>
        )}
        {overrideWarnings.length > 0 && (
          <p className="mt-2 rounded-2xl bg-danger-soft p-3 text-sm font-medium text-danger">
            Catatan takaran: {overrideWarnings.join(' ')}
          </p>
        )}
        {productPackagings(product).length > 0 ? (
          <div className="text-xs text-ink-soft">
            {productPackagings(product).map((pk) => {
              const ing = pk.ingredientId ? ingredientById(state, pk.ingredientId) : null
              const pkgCost = ing ? Number(ing.buyPrice) || 0 : 0
              const hpp = modal / (batches * size) + pkgCost
              return (
                <p key={pk.id}>
                  {pk.name} {fmtRp(pk.price)}: HPP {fmtRp(Math.round(hpp))}/porsi · laba {fmtRp(Math.round(Number(pk.price) - hpp))}/porsi
                  {' '}· kalau laku semua hasil {fmtRp(batches * size * Number(pk.price))}, laba {fmtRp(Math.round(batches * size * (Number(pk.price) - hpp)))}
                </p>
              )
            })}
          </div>
        ) : (
          <p className="text-xs text-ink-soft">
            Kalau laku semua: hasil {fmtRp(batches * size * product.price)} · laba{' '}
            {fmtRp(batches * size * product.price - modal)}
          </p>
        )}
        {kurang.length > 0 && (
          <p className="mt-2 text-sm font-bold text-danger">
            Stok tidak cukup untuk {kurang.map((u) => ingredientById(state, u.ingredientId)?.name).join(', ')} — beli dulu di Stok.
          </p>
        )}
        <ErrorNote text={error} />
        <OkNote text={done} />
        {warnings.length > 0 && (
          <p className="mt-2 rounded-2xl bg-danger-soft p-3 text-sm font-medium text-danger">
            Catatan takaran: {warnings.join(' ')}
          </p>
        )}
        <div className="mt-3">
          <Btn onClick={save}>Simpan produksi</Btn>
        </div>
        {done && (
          <div className="mt-2">
            <Btn variant="secondary" onClick={() => go('jualan')}>Lanjut jualan →</Btn>
          </div>
        )}
      </Card>

      {product.technique && (
        <Card>
          <p className="font-bold">Cara membuat — baca dulu sebelum produksi</p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-ink-soft">{product.technique}</p>
        </Card>
      )}

      <p className="text-xs text-ink-soft">
        Produksi hari ini: {todayStr()} · Modal batch dicatat apa adanya saat produksi — edit harga beli sesudahnya tidak mengubah batch ini.
      </p>
    </div>
  )
}
