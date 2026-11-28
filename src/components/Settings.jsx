import { useState } from 'react'
import { fmtRp, uid } from '../lib/calc.js'
import { clearAll, download, exportCsv, exportJson, resetDemo } from '../lib/store.js'
import { Btn, Card, Field, Num, inputCls } from './ui.jsx'

function ProductEditor({ product, ingredients, onSave, onCancel }) {
  const [name, setName] = useState(product?.name ?? '')
  const [unit, setUnit] = useState(product?.unit ?? 'cup')
  const [price, setPrice] = useState(product?.price ?? 0)
  const [batchSize, setBatchSize] = useState(product?.batchSize ?? 1)
  const [technique, setTechnique] = useState(product?.technique ?? '')
  const [recipe, setRecipe] = useState(product?.recipe ?? [])
  const [newIng, setNewIng] = useState(ingredients[0]?.id ?? '')
  const [newQty, setNewQty] = useState('')

  function save() {
    if (!name.trim()) { alert('Nama produk wajib diisi.'); return }
    if (!price || price <= 0) { alert('Harga jual harus lebih dari 0.'); return }
    onSave({
      id: product?.id ?? uid(),
      name: name.trim(),
      unit: unit.trim() || 'unit',
      price: Number(price),
      batchSize: Number(batchSize) || 1,
      technique,
      recipe: recipe.filter((r) => r.qty > 0),
    })
  }

  return (
    <div className="mt-3 space-y-3 border-t border-border pt-3">
      <Field label="Nama produk"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="cth: Kembang Tahu" /></Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Satuan"><input className={inputCls} value={unit} onChange={(e) => setUnit(e.target.value)} /></Field>
        <Field label="Harga jual (Rp)"><Num value={price} min={1} onChange={setPrice} /></Field>
        <Field label="Unit per resep"><Num value={batchSize} min={1} onChange={setBatchSize} /></Field>
      </div>
      <Field label="Panduan teknik (tampil saat produksi)">
        <textarea className={inputCls} rows={4} value={technique} onChange={(e) => setTechnique(e.target.value)} placeholder="Langkah-langkah membuat produk ini…" />
      </Field>
      <div>
        <p className="text-sm font-medium text-ink">Resep (per {batchSize} {unit})</p>
        {recipe.length === 0 && <p className="mt-1 text-sm text-ink-soft">Belum ada bahan di resep.</p>}
        <ul className="mt-2 space-y-2">
          {recipe.map((r) => {
            const ing = ingredients.find((i) => i.id === r.ingredientId)
            return (
              <li key={r.ingredientId} className="flex items-center gap-2 text-sm">
                <span className="w-28 shrink-0">{ing?.name ?? 'Bahan dihapus'} <span className="text-ink-soft">({ing?.unit ?? ''})</span></span>
                <Num value={r.qty} min={0} step={0.1} onChange={(v) => setRecipe(recipe.map((x) => (x.ingredientId === r.ingredientId ? { ...x, qty: v } : x)))} />
                <button className="shrink-0 text-danger" onClick={() => setRecipe(recipe.filter((x) => x.ingredientId !== r.ingredientId))}>Hapus</button>
              </li>
            )
          })}
        </ul>
        {ingredients.length > 0 && (
          <div className="mt-2 flex items-center gap-2">
            <select className={inputCls} value={newIng} onChange={(e) => setNewIng(e.target.value)}>
              {ingredients.filter((i) => !recipe.some((r) => r.ingredientId === i.id)).map((i) => (
                <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>
              ))}
            </select>
            <div className="w-28 shrink-0"><Num value={newQty} min={0} step={0.1} onChange={setNewQty} placeholder="Jumlah" /></div>
            <Btn variant="ghost" onClick={() => {
              if (!newIng || !newQty || newQty <= 0) return
              setRecipe([...recipe, { ingredientId: newIng, qty: Number(newQty) }])
              setNewQty('')
            }}>+ Bahan</Btn>
          </div>
        )}
      </div>
      <div className="flex gap-2">
        <Btn onClick={save}>{product ? 'Simpan produk' : 'Tambah produk'}</Btn>
        <Btn variant="ghost" onClick={onCancel}>Batal</Btn>
      </div>
    </div>
  )
}

export default function Settings({ state, onSave }) {
  const [editingProduct, setEditingProduct] = useState(undefined) // undefined=tutup, null=baru, obj=edit
  const [msg, setMsg] = useState('')

  function saveProduct(p) {
    const exists = state.products.some((x) => x.id === p.id)
    onSave({
      ...state,
      products: exists ? state.products.map((x) => (x.id === p.id ? p : x)) : [...state.products, p],
    })
    setEditingProduct(undefined)
    setMsg(`Produk "${p.name}" tersimpan.`)
  }

  function removeProduct(id) {
    if (!window.confirm('Hapus produk ini? Batch lama yang memakai produk ini tetap tersimpan.')) return
    onSave({ ...state, products: state.products.filter((p) => p.id !== id) })
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Pengaturan</h1>
      {msg && <p className="rounded-xl bg-leaf-soft p-3 text-sm text-leaf">{msg}</p>}

      <Card>
        <p className="font-semibold">Produk</p>
        {state.products.length === 0 && <p className="mt-2 text-sm text-ink-soft">Belum ada produk.</p>}
        <ul className="mt-2 divide-y divide-border text-sm">
          {state.products.map((p) => (
            <li key={p.id} className="py-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-medium">{p.name} <span className="font-normal text-ink-soft">— {fmtRp(p.price)}/{p.unit} · resep per {p.batchSize} {p.unit}</span></p>
                  <p className="text-xs text-ink-soft">{(p.recipe || []).length} bahan di resep</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Btn variant="ghost" onClick={() => setEditingProduct(p)}>Edit</Btn>
                  <Btn variant="danger" onClick={() => removeProduct(p.id)}>Hapus</Btn>
                </div>
              </div>
              {p.technique && <p className="mt-1 whitespace-pre-wrap rounded-lg bg-surface-warm p-2 text-xs text-ink-soft">{p.technique}</p>}
            </li>
          ))}
        </ul>
        {editingProduct !== undefined && (
          <ProductEditor product={editingProduct} ingredients={state.ingredients}
            onSave={saveProduct} onCancel={() => setEditingProduct(undefined)} />
        )}
        {editingProduct === undefined && (
          <div className="mt-3"><Btn onClick={() => setEditingProduct(null)}>+ Tambah produk</Btn></div>
        )}
      </Card>

      <Card>
        <p className="font-semibold">Bahan</p>
        <p className="mt-1 text-sm text-ink-soft">Bahan dikelola di halaman Stok (tambah / edit stok, harga beli, minimum). {state.ingredients.length} bahan saat ini.</p>
      </Card>

      <Card>
        <p className="font-semibold">Data</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Btn variant="ghost" onClick={() => download('jualanku.json', exportJson(state), 'application/json')}>⬇ Ekspor JSON</Btn>
          <Btn variant="ghost" onClick={() => download('jualanku.csv', exportCsv(state), 'text/csv')}>⬇ Ekspor CSV</Btn>
          <Btn variant="warn" onClick={() => {
            if (!window.confirm('Kembalikan data demo awal? Data sekarang akan diganti.')) return
            onSave(resetDemo())
            setMsg('Data demo dipulihkan.')
          }}>↺ Reset data demo</Btn>
          <Btn variant="danger" onClick={() => {
            if (!window.confirm('Hapus SEMUA data (produk, bahan, batch)? Ini tidak bisa dibatalkan.')) return
            onSave(clearAll())
            setMsg('Semua data dihapus.')
          }}>Hapus semua data</Btn>
        </div>
        <p className="mt-3 text-xs text-ink-soft">
          Semua data tersimpan lokal di perangkat ini (localStorage, kunci “jualanku.v1”). Tanpa akun, tanpa cloud, tanpa internet.
        </p>
      </Card>
    </div>
  )
}
