// ── Stok bahan — lihat, beli, edit, tambah, hapus ─────────────────────
// Angka negatif DITOLAK saat simpan (ops.saveIngredient/setIngredientStock
// /buyIngredient) dengan pesan — bukan di-clamp diam-diam (S-B).
// Hapus bahan TIDAK mengubah modal batch lama (modal sudah di-snapshot).
// Bahan yang masih dipakai resep produk mana pun TIDAK bisa dihapus (K2).

import { useState } from 'react'
import { fmtRp, fmtRpExact, fmtStock, isResaleProduct, nonNeg } from '../lib/calc.js'
import { buyResaleProduct, deleteIngredient, recordPurchase, saveIngredient } from '../lib/store.js'
import { Btn, Card, ErrorNote, Field, Num, OkNote } from './ui.jsx'

export default function Stock({ state, onSave }) {
  const [editing, setEditing] = useState(null) // { id?, name, unit, stock, minStock, buyPrice }
  const [buying, setBuying] = useState(null) // { id, qty, money }
  const [buyingProduct, setBuyingProduct] = useState(null) // { id, qty, money } — produk jual-langsung (M4)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  function startEdit(ing) {
    setEditing(ing ? { ...ing, langkahTimbang: Math.max(1, Number(ing.langkahTimbang) || 1) } : { id: '', name: '', unit: 'unit', stock: 0, minStock: 0, buyPrice: 0, langkahTimbang: 1 })
    setBuying(null)
    setError('')
    setDone('')
  }

  function saveEdit() {
    if (!editing) return
    if (!String(editing.name || '').trim()) {
      setError('Nama bahan wajib diisi — ketik dulu namanya.')
      return
    }
    const res = saveIngredient(state, editing)
    if (res.error) {
      setError(res.error)
      return
    }
    onSave(res.state)
    setEditing(null)
    setDone(`Bahan “${res.ingredient.name}” tersimpan.`)
  }

  function remove(id, name) {
    if (!window.confirm(`Hapus bahan “${name}” dari Stok?\n\nBatch lama tetap aman — modalnya sudah tercatat saat produksi.`)) return
    const res = deleteIngredient(state, id)
    if (res.error) {
      // K2: bahan yang masih dipakai resep / tidak ditemukan → ditolak,
      // jangan onSave dan jangan klaim berhasil.
      setError(res.error)
      return
    }
    onSave(res.state)
    setDone(`Bahan “${name}” sudah dihapus. Batch lama tidak berubah.`)
  }

  function saveBuyProduct() {
    if (!buyingProduct) return
    const p = (state.products || []).find((x) => x.id === buyingProduct.id)
    if (!p) return
    const qty = Number(buyingProduct.qty)
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Jumlah beli harus lebih dari 0 — isi dulu berapa banyak yang dibeli.')
      return
    }
    const money = buyingProduct.money === '' || buyingProduct.money === null ? null : Number(buyingProduct.money)
    const res = buyResaleProduct(state, p.id, qty, money)
    if (res.error) {
      setError(res.error)
      return
    }
    onSave(res.state)
    setBuyingProduct(null)
    setDone(
      `Tercatat: beli ${p.name} ${fmtStock(qty, p.unit)}` +
        (money !== null ? `, uang keluar ${fmtRp(money)}, harga beli jadi ${fmtRpExact(res.newPrice)} per ${p.unit}.` : '.'),
    )
  }

  function saveBuy() {
    if (!buying) return
    const ing = state.ingredients.find((i) => i.id === buying.id)
    if (!ing) return
    const qty = nonNeg(buying.qty)
    if (qty <= 0) {
      setError('Jumlah beli harus lebih dari 0 — isi dulu berapa banyak yang dibeli.')
      return
    }
    const money = buying.money === '' || buying.money === null ? null : nonNeg(buying.money)
    const res = recordPurchase(state, ing.id, qty, money)
    if (res.error) {
      setError(res.error)
      return
    }
    onSave(res.state)
    setBuying(null)
    setDone(
      `Tercatat: beli ${ing.name} ${fmtStock(qty, ing.unit)}` +
        (money !== null ? `, uang keluar ${fmtRp(money)}, harga beli jadi ${fmtRpExact(res.newPrice)} per ${ing.unit}.` : '.'),
    )
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Stok bahan</h1>
      <p className="text-sm text-ink-soft">
        Stok menipis ditandai merah. Beli bahan di sini — harga beli yang baru dipakai untuk batch berikutnya saja.
      </p>

      <ErrorNote text={error} />
      <OkNote text={done} />

      <ul className="space-y-3">
        {(state.ingredients || []).map((ing) => {
          const low = Number(ing.stock) <= Number(ing.minStock)
          const isEditing = editing?.id === ing.id
          const isBuying = buying?.id === ing.id
          return (
            <Card key={ing.id}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-lg font-bold">{ing.name}</p>
                  <p className="money text-xl font-bold">
                    {fmtStock(ing.stock, ing.unit)}
                    <span className="ml-1 text-sm font-normal text-ink-soft">
                      · beli lagi kalau sisa {fmtStock(ing.minStock, ing.unit)}
                    </span>
                  </p>
                  <p className="text-sm text-ink-soft">
                    Harga beli: <b className="money">{fmtRpExact(ing.buyPrice)}</b> / {ing.unit}
                  </p>
                  {Number(ing.langkahTimbang) > 1 && (
                    <p className="text-sm text-ink-soft">
                      Ditimbang kelipatan {ing.langkahTimbang} {ing.unit}
                    </p>
                  )}
                  {low && (
                    <p className="mt-1 inline-block rounded-full bg-danger-soft px-3 py-1 text-xs font-bold text-danger">
                      Menipis — beli lagi
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-col gap-2">
                  <Btn variant="secondary" onClick={() => { setBuying({ id: ing.id, qty: '', money: '' }); setEditing(null); setError(''); setDone('') }}>+ Beli</Btn>
                  <Btn variant="ghost" onClick={() => startEdit(ing)}>Edit</Btn>
                </div>
              </div>

              {isBuying && (
                <div className="mt-3 space-y-3 border-t border-line pt-3">
                  <Field label={`Jumlah dibeli (${ing.unit})`} hint={ing.unit === 'gram' ? 'Tulis dalam gram — 1 kg = 1.000 gram.' : ''}>
                    <Num value={buying.qty} onChange={(v) => setBuying({ ...buying, qty: v })} placeholder="cth: 1000" />
                  </Field>
                  <Field label="Total uang dibayar (Rp) — boleh kosong" hint="Kalau diisi, harga beli per satuan ikut diperbarui.">
                    <Num value={buying.money} onChange={(v) => setBuying({ ...buying, money: v })} placeholder="cth: 25000" />
                  </Field>
                  {nonNeg(buying.qty) > 0 && nonNeg(buying.money) > 0 && (
                    <p className="text-sm">
                      Harga beli baru: <b className="money">{fmtRpExact(nonNeg(buying.money) / nonNeg(buying.qty))}</b> / {ing.unit}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <Btn onClick={saveBuy}>Simpan pembelian</Btn>
                    <Btn variant="ghost" onClick={() => setBuying(null)}>Batal</Btn>
                  </div>
                </div>
              )}

              {isEditing && (
                <div className="mt-3 space-y-3 border-t border-line pt-3">
                  <Field label="Nama bahan">
                    <input className="w-full min-h-12 rounded-2xl border-2 border-line bg-white px-4 text-base" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Stok sekarang">
                      <Num value={editing.stock} onChange={(v) => setEditing({ ...editing, stock: v })} />
                    </Field>
                    <Field label="Batas beli lagi">
                      <Num value={editing.minStock} onChange={(v) => setEditing({ ...editing, minStock: v })} />
                    </Field>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Satuan">
                      <input className="w-full min-h-12 rounded-2xl border-2 border-line bg-white px-4 text-base" value={editing.unit} onChange={(e) => setEditing({ ...editing, unit: e.target.value })} />
                    </Field>
                    <Field label="Harga beli (Rp/satuan)">
                      <Num value={editing.buyPrice} step={0.1} onChange={(v) => setEditing({ ...editing, buyPrice: v })} />
                    </Field>
                  </div>
                  <Field label="Kelipatan timbang minimal" hint="Bahan ini ditimbang kelipatan berapa? Cth: 4 berarti 4, 8, 12… — isi 1 kalau bebas.">
                    <Num value={editing.langkahTimbang} step={1} onChange={(v) => setEditing({ ...editing, langkahTimbang: Math.max(1, nonNeg(v) || 1) })} />
                  </Field>
                  <div className="flex flex-wrap gap-2">
                    <Btn onClick={saveEdit}>Simpan bahan</Btn>
                    <Btn variant="ghost" onClick={() => setEditing(null)}>Batal</Btn>
                    <Btn variant="danger" onClick={() => remove(ing.id, ing.name)}>Hapus bahan</Btn>
                  </div>
                </div>
              )}
            </Card>
          )
        })}
      </ul>

      {editing && !editing.id && (
        <Card>
          <p className="font-bold">Bahan baru</p>
          <div className="mt-3 space-y-3">
            <Field label="Nama bahan">
              <input className="w-full min-h-12 rounded-2xl border-2 border-line bg-white px-4 text-base" value={editing.name} placeholder="cth: Plastik" onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Stok sekarang">
                <Num value={editing.stock} onChange={(v) => setEditing({ ...editing, stock: v })} />
              </Field>
              <Field label="Batas beli lagi">
                <Num value={editing.minStock} onChange={(v) => setEditing({ ...editing, minStock: v })} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Satuan">
                <input className="w-full min-h-12 rounded-2xl border-2 border-line bg-white px-4 text-base" value={editing.unit} onChange={(e) => setEditing({ ...editing, unit: e.target.value })} />
              </Field>
              <Field label="Harga beli (Rp/satuan)">
                <Num value={editing.buyPrice} step={0.1} onChange={(v) => setEditing({ ...editing, buyPrice: v })} />
              </Field>
            </div>
            <Field label="Kelipatan timbang minimal" hint="Bahan ini ditimbang kelipatan berapa? Cth: 4 berarti 4, 8, 12… — isi 1 kalau bebas.">
              <Num value={editing.langkahTimbang} step={1} onChange={(v) => setEditing({ ...editing, langkahTimbang: Math.max(1, nonNeg(v) || 1) })} />
            </Field>
            <div className="flex gap-2">
              <Btn onClick={saveEdit}>Tambah bahan</Btn>
              <Btn variant="ghost" onClick={() => setEditing(null)}>Batal</Btn>
            </div>
          </div>
        </Card>
      )}

      {(!editing || editing.id) && (
        <Btn variant="secondary" onClick={() => startEdit(null)}>+ Tambah bahan</Btn>
      )}

      {/* M4 — Produk jual-langsung (tanpa resep): beli stoknya di sini. */}
      {(() => {
        const resale = (state.products || []).filter(isResaleProduct)
        if (resale.length === 0) return null
        return (
          <Card>
            <p className="font-bold">Produk jual-langsung (tanpa resep)</p>
            <p className="mt-1 text-sm text-ink-soft">
              Produk ini tidak diproduksi — dibeli jadi, lalu dijual. Laba = harga jual − harga beli.
            </p>
            <ul className="mt-2 space-y-3">
              {resale.map((p) => {
                const isBuying = buyingProduct?.id === p.id
                return (
                  <li key={p.id} className="border-t border-line pt-2 first:border-0 first:pt-0">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold">{p.name}</p>
                        <p className="text-sm text-ink-soft">
                          Stok: <b className="money">{fmtStock(Number(p.stock) || 0, p.unit)}</b> · harga beli:{' '}
                          <b className="money">{fmtRpExact(Number(p.buyPrice) || 0)}</b> / {p.unit} · harga jual{' '}
                          <b className="money">{fmtRp(p.price)}</b> / {p.unit}
                        </p>
                      </div>
                      <Btn variant="secondary" onClick={() => { setBuyingProduct({ id: p.id, qty: '', money: '' }); setError(''); setDone('') }}>+ Beli</Btn>
                    </div>
                    {isBuying && (
                      <div className="mt-3 space-y-3">
                        <Field label={`Jumlah dibeli (${p.unit})`}>
                          <Num value={buyingProduct.qty} onChange={(v) => setBuyingProduct({ ...buyingProduct, qty: v })} placeholder="cth: 10" />
                        </Field>
                        <Field label="Total uang dibayar (Rp) — boleh kosong" hint="Kalau diisi, harga beli per satuan ikut diperbarui.">
                          <Num value={buyingProduct.money} onChange={(v) => setBuyingProduct({ ...buyingProduct, money: v })} placeholder="cth: 10000" />
                        </Field>
                        {Number(buyingProduct.qty) > 0 && Number(buyingProduct.money) > 0 && (
                          <p className="text-sm">
                            Harga beli baru: <b className="money">{fmtRpExact(Number(buyingProduct.money) / Number(buyingProduct.qty))}</b> / {p.unit}
                          </p>
                        )}
                        <div className="flex gap-2">
                          <Btn onClick={saveBuyProduct}>Simpan pembelian</Btn>
                          <Btn variant="ghost" onClick={() => setBuyingProduct(null)}>Batal</Btn>
                        </div>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          </Card>
        )
      })()}
    </div>
  )
}
