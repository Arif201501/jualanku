import { useState } from 'react'
import { fmtRp, nonNeg, uid, availableIngredients } from '../lib/calc.js'
import { clearAll, download, exportCsv, exportJson, resetDemo } from '../lib/store.js'
import { askLlm, clearLlmSettings, hasLlmKey, loadLlmSettings, saveLlmSettings, LLM_PROVIDERS } from '../lib/llm.js'
import { Btn, Card, ErrorState, Field, Num, inputCls } from './ui.jsx'

function ProductEditor({ product, ingredients, onSave, onCancel }) {
  const [name, setName] = useState(product?.name ?? '')
  const [unit, setUnit] = useState(product?.unit ?? 'cup')
  const [price, setPrice] = useState(product?.price ?? 0)
  const [batchSize, setBatchSize] = useState(product?.batchSize ?? 1)
  const [technique, setTechnique] = useState(product?.technique ?? '')
  const [recipe, setRecipe] = useState(product?.recipe ?? [])
  const [newIng, setNewIng] = useState(ingredients[0]?.id ?? '')
  const [newQty, setNewQty] = useState('')

  const available = availableIngredients(ingredients, recipe)
  const selectedIng = available.some((i) => i.id === newIng) ? newIng : available[0]?.id ?? ''

  function save() {
    if (!name.trim()) { alert('Nama produk wajib diisi.'); return }
    if (!price || price <= 0) { alert('Harga jual harus lebih dari 0.'); return }
    onSave({
      id: product?.id ?? uid(),
      name: name.trim(),
      unit: unit.trim() || 'unit',
      price: Math.max(1, nonNeg(price)),
      batchSize: Math.max(1, Math.round(nonNeg(batchSize)) || 1),
      technique,
      recipe: recipe.filter((r) => r.qty > 0).map((r) => ({ ...r, qty: nonNeg(r.qty) })),
    })
  }

  return (
    <div className="mt-3 space-y-3 border-t border-border pt-3">
      <Field label="Nama produk"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="cth: Kembang Tahu" /></Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Satuan"><input className={inputCls} value={unit} onChange={(e) => setUnit(e.target.value)} /></Field>
        <Field label="Harga jual (Rp)"><Num value={price} min={1} onChange={setPrice} /></Field>
        <Field label="Hasil per resep"><Num value={batchSize} min={1} onChange={setBatchSize} /></Field>
      </div>
      <Field label="Cara membuat (tampil saat produksi)">
        <textarea className={inputCls} rows={4} value={technique} onChange={(e) => setTechnique(e.target.value)} placeholder="Langkah-langkah membuat produk ini…" />
      </Field>
      <div>
        <p className="text-sm font-medium text-ink">Bahan untuk {batchSize} {unit}</p>
        {recipe.length === 0 && <p className="mt-1 text-sm text-ink-soft">Belum ada bahan di resep.</p>}
        <ul className="mt-2 space-y-2">
          {recipe.map((r) => {
            const ing = ingredients.find((i) => i.id === r.ingredientId)
            return (
              <li key={r.ingredientId} className="flex items-center gap-2 text-sm">
                <span className="w-28 shrink-0">{ing?.name ?? 'Bahan dihapus'} <span className="text-ink-soft">({ing?.unit ?? ''})</span></span>
                <Num value={r.qty} min={0} step={0.1} onChange={(v) => setRecipe(recipe.map((x) => (x.ingredientId === r.ingredientId ? { ...x, qty: nonNeg(v) } : x)))} />
                <button className="min-h-12 shrink-0 px-2 text-danger" onClick={() => setRecipe(recipe.filter((x) => x.ingredientId !== r.ingredientId))}>Hapus</button>
              </li>
            )
          })}
        </ul>
        {ingredients.length > 0 && available.length === 0 && (
          <p className="mt-2 text-sm text-ink-soft">Semua bahan sudah ada di resep.</p>
        )}
        {available.length > 0 && (
          <div className="mt-2 flex items-center gap-2">
            <select className={inputCls} value={selectedIng} onChange={(e) => setNewIng(e.target.value)}>
              {available.map((i) => (
                <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>
              ))}
            </select>
            <div className="w-28 shrink-0"><Num value={newQty} min={0} step={0.1} onChange={setNewQty} placeholder="Jumlah" /></div>
            <Btn variant="ghost" onClick={() => {
              const ingId = selectedIng
              if (!ingId || !newQty || newQty <= 0) return
              setRecipe([...recipe, { ingredientId: ingId, qty: nonNeg(newQty) }])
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

function LlmSection() {
  const [settings, setSettings] = useState(() => loadLlmSettings())
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [testing, setTesting] = useState(false)
  const provider = LLM_PROVIDERS[settings.provider]

  function save() {
    saveLlmSettings(settings)
    setMsg(hasLlmKey(settings) ? 'Key tersimpan di HP ini saja — tidak pernah dikirim ke mana pun kecuali ke provider yang kamu pilih saat bertanya.' : 'Pengaturan AI Live tersimpan (belum ada key — chat tetap jalan offline).')
    setErr('')
  }

  async function test() {
    if (!hasLlmKey(settings)) { setErr('Key belum diisi — tempel dulu key gratismu, lalu tekan Simpan.'); return }
    setTesting(true)
    setErr('')
    setMsg('')
    try {
      const answer = await askLlm('Tes koneksi — jawab singkat "OK, koneksi jalan".', 'Tes koneksi JualanKu.', settings)
      setMsg(`Koneksi jalan. Jawaban AI: "${answer.slice(0, 120)}"`)
    } catch (e) {
      setErr(e.message || 'Tes koneksi gagal.')
    } finally {
      setTesting(false)
    }
  }

  return (
    <Card>
      <p className="font-semibold">Mode AI Live (opsional)</p>
      <p className="mt-1 text-sm text-ink-soft">
        Tanpa key, Agen di tab chat tetap jalan penuh secara offline. Kalau mau jawaban AI yang lebih luwes,
        tempel key gratis milikmu sendiri di sini. Key hanya tersimpan di HP ini — tidak pernah masuk aplikasi,
        tidak pernah dikirim ke server lain.
      </p>
      {hasLlmKey(settings) && (
        <p className="mt-2 rounded-xl bg-leaf-soft p-3 text-sm text-leaf">
          Key sudah tersimpan di HP ini (ujung key: …{settings.apiKey.slice(-4)}). Untuk mengganti, tempel key baru lalu Simpan.
        </p>
      )}
      <div className="mt-3 space-y-3">
        <Field label="Provider">
          <select className={inputCls} value={settings.provider} onChange={(e) => setSettings({ ...settings, provider: e.target.value, model: '' })}>
            {Object.entries(LLM_PROVIDERS).map(([id, p]) => (
              <option key={id} value={id}>{p.label}</option>
            ))}
          </select>
          <p className="mt-1 text-xs text-ink-soft">{provider.hint}</p>
        </Field>
        <Field label="Model (kosongkan = pakai bawaan gratis)" hint={`Bawaan: ${provider.defaultModel}`}>
          <input className={inputCls} value={settings.model} placeholder={provider.defaultModel}
            onChange={(e) => setSettings({ ...settings, model: e.target.value })} />
        </Field>
        <Field label="API key milikmu">
          <input type="password" className={inputCls} value={settings.apiKey} autoComplete="off"
            placeholder="Tempel key di sini"
            onChange={(e) => setSettings({ ...settings, apiKey: e.target.value.trim() })} />
        </Field>
        {msg && <p className="rounded-xl bg-leaf-soft p-3 text-sm text-leaf">{msg}</p>}
        {err && <ErrorState title="Gagal" text={err} onRetry={test} />}
        <div className="flex flex-wrap gap-2">
          <Btn onClick={save}>Simpan key</Btn>
          <Btn variant="ghost" onClick={test} disabled={testing}>{testing ? 'Mengetes…' : 'Tes koneksi'}</Btn>
          {hasLlmKey(settings) && (
            <Btn variant="danger" onClick={() => {
              if (!window.confirm('Hapus key AI Live dari HP ini? Chat kembali jalan offline penuh.')) return
              clearLlmSettings()
              setSettings(loadLlmSettings())
              setMsg('Key sudah dihapus dari HP ini.')
              setErr('')
            }}>Hapus key</Btn>
          )}
        </div>
      </div>
    </Card>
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

      <LlmSection />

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
        <p className="mt-1 text-sm text-ink-soft">Bahan dikelola di halaman Stok (tambah / edit stok, harga beli, batas beli lagi). {state.ingredients.length} bahan saat ini.</p>
      </Card>

      <Card>
        <p className="font-semibold">Data</p>
        <p className="mt-1 text-sm text-ink-soft">
          {state.demo === true
            ? 'Saat ini memakai DATA DEMO — angka laba/penjualan di aplikasi hanya contoh, bukan penjualan beneran.'
            : 'Data saat ini bukan data demo. Laba yang tampil berasal dari batch yang dicatat sendiri.'}
        </p>
        <p className="mt-2 text-sm text-ink-soft">
          "Muat data demo" mengganti data sekarang dengan contoh 2 batch kembang tahu.
          "Hapus semua data" mengosongkan semuanya (laba kembali Rp0) — produk dan bahan kembali ke bawaan.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Btn variant="ghost" onClick={() => download('jualanku.json', exportJson(state), 'application/json')}>⬇ Unduh data (JSON)</Btn>
          <Btn variant="ghost" onClick={() => download('jualanku.csv', exportCsv(state), 'text/csv')}>⬇ Unduh data (CSV)</Btn>
          <Btn variant="warn" onClick={() => {
            if (!window.confirm('Muat data demo? Data sekarang akan diganti dengan contoh 2 batch kembang tahu.')) return
            onSave(resetDemo())
            setMsg('Data demo dimuat. Angka di Beranda dan Laba sekarang bertanda DATA DEMO — itu contoh, bukan penjualan beneran.')
          }}>▶ Muat data demo</Btn>
          <Btn variant="danger" onClick={() => {
            if (!window.confirm('Hapus SEMUA data dan kembali ke data awal yang kosong? Produk dan bahan kembali ke bawaan. Ini tidak bisa dibatalkan.')) return
            onSave(clearAll())
            setMsg('Semua data dihapus — aplikasi kembali kosong (laba Rp0).')
          }}>Hapus semua data (kembali kosong)</Btn>
        </div>
        <p className="mt-3 text-xs text-ink-soft">
          Semua data tersimpan di HP ini saja. Tanpa akun, tanpa internet.
        </p>
      </Card>
    </div>
  )
}
