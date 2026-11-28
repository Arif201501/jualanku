// ── Onboarding — wizard 3 langkah saat pertama buka (M5) ─────────────
// Tampil hanya bila state kosong (belum ada batch) dan flag
// 'jualanku.v2.onboarded' belum tersimpan. Langkah:
//   1. Nama usaha (terisi preset — bisa diubah).
//   2. Produk: pakai preset, atau buat produk sendiri (jual-langsung,
//      tanpa resep; resep bisa ditambah nanti di Pengaturan).
//   3. Mulai jualan → tab default Jualan.
// Bisa dilewati ("Lewati") — flag tetap tersimpan supaya tidak muncul
// lagi. Beranda tetap punya jalan pintas 3 langkah (Home.jsx).

import { useState } from 'react'
import { fmtRp } from '../lib/calc.js'
import { deleteProduct, saveBusiness, saveProduct } from '../lib/store.js'
import { BRAND, getBusiness } from '../lib/data.js'
import { Btn, Card, ErrorNote, Field, Num, inputCls } from './ui.jsx'

export default function Onboarding({ state, onSave, onDone }) {
  const business = getBusiness(state)
  const [step, setStep] = useState(1)
  const [name, setName] = useState(business.name)
  const [tagline, setTagline] = useState(business.tagline)
  const [choice, setChoice] = useState('preset')
  const [ownName, setOwnName] = useState('')
  const [ownUnit, setOwnUnit] = useState('unit')
  const [ownPrice, setOwnPrice] = useState('')
  const [error, setError] = useState('')

  const presetProduct = (state.products || [])[0]

  function saveStep1() {
    if (!name.trim()) {
      setError('Nama usaha wajib diisi.')
      return
    }
    const res = saveBusiness(state, { ...business, name: name.trim(), tagline: tagline.trim() })
    if (res.error) {
      setError(res.error)
      return
    }
    onSave(res.state)
    setError('')
    setStep(2)
  }

  function saveStep2() {
    if (choice === 'preset') {
      setStep(3)
      return
    }
    if (!ownName.trim()) {
      setError('Nama produk wajib diisi — ketik dulu namanya.')
      return
    }
    if (!ownPrice || Number(ownPrice) <= 0) {
      setError('Harga jual harus lebih dari 0.')
      return
    }
    const res = saveProduct(state, {
      name: ownName.trim(),
      unit: ownUnit.trim() || 'unit',
      price: Number(ownPrice),
      batchSize: 1,
      recipe: [],
      stock: 0,
      buyPrice: 0,
    })
    if (res.error) {
      setError(res.error)
      return
    }
    let next = res.state
    // Produk sendiri menggantikan preset bila preset belum punya batch.
    if (presetProduct && (state.batches || []).every((b) => b.productId !== presetProduct.id)) {
      const del = deleteProduct(next, presetProduct.id)
      if (!del.error) next = del.state
    }
    onSave(next)
    setError('')
    setStep(3)
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Selamat datang di JualanKu</h1>
      <p className="text-sm text-ink-soft">
        3 langkah singkat, lalu kamu bisa langsung jualan. Langkah {step} dari 3.
      </p>

      {step === 1 && (
        <Card>
          <p className="font-bold">Langkah 1 — Nama usaha</p>
          <p className="mt-1 text-sm text-ink-soft">
            Nama ini tampil di Beranda dan struk. Sudah terisi preset — ubah kalau jualanmu beda nama.
          </p>
          <div className="mt-3 space-y-3">
            <Field label="Nama usaha">
              <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder={`cth: ${BRAND}`} />
            </Field>
            <Field label="Tagline (tampil di bawah nama usaha)">
              <input className={inputCls} value={tagline} onChange={(e) => setTagline(e.target.value)} placeholder="cth: Manis, Hangat, Bikin Nagih" />
            </Field>
          </div>
          <ErrorNote text={error} />
          <div className="mt-3">
            <Btn onClick={saveStep1}>Lanjut ke produk →</Btn>
          </div>
        </Card>
      )}

      {step === 2 && (
        <Card>
          <p className="font-bold">Langkah 2 — Produk</p>
          <div className="mt-3 space-y-2">
            <label className="flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl border-2 border-line bg-white px-3 text-sm font-bold">
              <input type="radio" name="produk" checked={choice === 'preset'} onChange={() => setChoice('preset')} className="h-5 w-5 accent-[#b45309]" />
              Pakai preset{presetProduct ? ` — ${presetProduct.name} (${fmtRp(presetProduct.price)}/${presetProduct.unit})` : ''}
            </label>
            <label className="flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl border-2 border-line bg-white px-3 text-sm font-bold">
              <input type="radio" name="produk" checked={choice === 'own'} onChange={() => setChoice('own')} className="h-5 w-5 accent-[#b45309]" />
              Buat produk sendiri (jual-langsung, tanpa resep)
            </label>
          </div>
          {choice === 'own' && (
            <div className="mt-3 space-y-3">
              <Field label="Nama produk">
                <input className={inputCls} value={ownName} onChange={(e) => setOwnName(e.target.value)} placeholder="cth: Kerupuk" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Satuan">
                  <input className={inputCls} value={ownUnit} onChange={(e) => setOwnUnit(e.target.value)} placeholder="cth: pcs" />
                </Field>
                <Field label="Harga jual (Rp)">
                  <Num value={ownPrice} onChange={setOwnPrice} placeholder="cth: 2000" />
                </Field>
              </div>
              <p className="text-xs text-ink-soft">
                Produk tanpa resep dijual dari stok (beli di tab Stok). Resep bisa ditambah nanti di Pengaturan.
              </p>
            </div>
          )}
          <ErrorNote text={error} />
          <div className="mt-3 flex gap-2">
            <Btn variant="ghost" onClick={() => setStep(1)}>← Kembali</Btn>
            <Btn onClick={saveStep2}>Lanjut →</Btn>
          </div>
        </Card>
      )}

      {step === 3 && (
        <Card>
          <p className="font-bold">Langkah 3 — Mulai jualan</p>
          <p className="mt-1 text-sm text-ink-soft">
            Siap! Alurnya: <b>Produksi</b> (buat batch) → <b>Jualan</b> (catat penjualan) → <b>Laba</b> (lihat untung). Semua data tersimpan di HP ini, offline.
          </p>
          <div className="mt-3">
            <Btn onClick={onDone}>Mulai jualan →</Btn>
          </div>
        </Card>
      )}

      <button type="button" onClick={onDone} className="font-bold text-ginger underline">
        Lewati pengenalan
      </button>
    </div>
  )
}
