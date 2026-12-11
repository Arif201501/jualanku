// ── Pengaturan — profil usaha, produk, data, ekspor ───────────────────
// GENERIK: profil usaha (nama/tagline/WA) bisa diubah — semua tab membaca
// nama usaha dari profile, bukan dari konstanta.
// Demo: SATU tombol "Muat data demo" dengan label jelas bahwa ia
// MENIMPA semua data. Tombol reset ("Kembali ke data kosong") hanya
// aktif saat mode demo — supaya data asli tidak hilang karena salah ketuk.
// Tombol "Kembalikan ke preset" mengembalikan preset awal (dengan
// konfirmasi, karena menimpa semua data).

import { useRef, useState } from 'react'
import { availableIngredients, effectiveStep, fmtRp, nonNeg, recipeMode, uid } from '../lib/calc.js'
import { clearAll, deleteProduct, download, exportCsv, exportJson, importJson, loadDemo, loadPreset, saveProduct, saveBusiness } from '../lib/store.js'
import { BRAND, getBusiness, waLink } from '../lib/data.js'
import { Btn, Card, Field, Num, inputCls } from './ui.jsx'
import LlmSettings from './LlmSettings.jsx'

function ProductEditor({ product, ingredients, onSave, onCancel }) {
  const [name, setName] = useState(product?.name ?? '')
  const [unit, setUnit] = useState(product?.unit ?? 'unit')
  const [price, setPrice] = useState(product?.price ?? 0)
  const [batchSize, setBatchSize] = useState(product?.batchSize ?? 10)
  const [technique, setTechnique] = useState(product?.technique ?? '')
  const [stock, setStock] = useState(product?.stock ?? 0)
  const [buyPrice, setBuyPrice] = useState(product?.buyPrice ?? 0)
  const [potongStokSaatJualan, setPotongStokSaatJualan] = useState(product?.potongStokSaatJualan === true)
  const [warnHppPct, setWarnHppPct] = useState(product?.warnHppPct ?? '')
  const [critHppPct, setCritHppPct] = useState(product?.critHppPct ?? '')
  const [packagings, setPackagings] = useState((product?.packagings ?? []).map((p) => ({ ...p })))
  const [recipe, setRecipe] = useState(
    (product?.recipe ?? []).map((r) => ({ ...r, mode: recipeMode(r) })),
  )
  const [newIng, setNewIng] = useState('')
  const [newQty, setNewQty] = useState('')
  const [newMode, setNewMode] = useState('perBatch')
  const [error, setError] = useState('')

  const available = availableIngredients(ingredients, recipe)
  const selectedIng = available.some((i) => i.id === newIng) ? newIng : available[0]?.id ?? ''

  function save() {
    if (!name.trim()) {
      setError('Nama produk wajib diisi — ketik dulu namanya.')
      return
    }
    if (!price || price <= 0) {
      setError('Harga jual harus lebih dari 0.')
      return
    }
    if (warnHppPct !== '' && critHppPct !== '' && Number(warnHppPct) >= Number(critHppPct)) {
      setError('Ambang waspada harus lebih kecil dari ambang kritis.')
      return
    }
    // Nilai diteruskan mentah (tanpa clamp) — saveProduct yang menolak
    // angka negatif dengan pesan; jangan ubah diam-diam di editor (S-B).
    const cleanRecipe = recipe
      .filter((r) => r.qty !== '' && r.qty !== null && r.qty !== undefined)
      .map((r) => ({ ...r, qty: r.qty }))
    onSave({
      id: product?.id ?? uid(),
      name: name.trim(),
      unit: unit.trim() || 'unit',
      price,
      batchSize: Math.round(batchSize),
      technique,
      recipe: cleanRecipe,
      packagings,
      potongStokSaatJualan,
      warnHppPct: warnHppPct === '' ? null : warnHppPct,
      critHppPct: critHppPct === '' ? null : critHppPct,
      // Produk tanpa resep = jual-langsung (M4): stok + harga beli sendiri.
      ...(cleanRecipe.length === 0 ? { stock, buyPrice } : {}),
    })
  }

  return (
    <div className="mt-3 space-y-3 border-t border-line pt-3">
      <Field label="Nama produk">
        <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="cth: Es Kopi" />
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Satuan">
          <input className={inputCls} value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="cth: gelas" />
        </Field>
        <Field label="Harga jual (Rp)">
          <Num value={price} onChange={setPrice} />
        </Field>
        <Field label="Hasil per resep">
          <Num value={batchSize} onChange={setBatchSize} />
        </Field>
      </div>
      {packagings.length > 0 && (
        <div>
          <p className="text-sm font-bold">Harga kemasan</p>
          <div className="mt-1 grid grid-cols-2 gap-3">
            {packagings.map((pk) => (
              <Field key={pk.id} label={`${pk.name} (Rp)`}>
                <Num value={pk.price} onChange={(v) => setPackagings(packagings.map((x) => (x.id === pk.id ? { ...x, price: v } : x)))} />
              </Field>
            ))}
          </div>
        </div>
      )}
      <Field label="Cara membuat (tampil saat produksi)">
        <textarea className={inputCls} rows={4} value={technique} onChange={(e) => setTechnique(e.target.value)} placeholder="Langkah-langkah membuat produk ini…" />
      </Field>
      <div>
        <p className="text-sm font-bold">Bahan untuk {batchSize} {unit || 'unit'}</p>
        <p className="text-xs text-ink-soft">
          “Per batch” = takaran tetap per 1 resep penuh. “Per unit” = takaran per 1 {unit || 'unit'} jual (dikalikan jumlah unit jadi).
          Kelipatan timbang = bahan harus ditimbang kelipatan itu (cth: 4 untuk bahan yang ditimbang 4, 8, 12…).
        </p>
        {recipe.length === 0 && <p className="mt-1 text-sm text-ink-soft">Belum ada bahan di resep.</p>}
        <ul className="mt-2 space-y-3">
          {recipe.map((r) => {
            const ing = ingredients.find((i) => i.id === r.ingredientId)
            const step = effectiveStep(r, ing)
            return (
              <li key={r.ingredientId} className="space-y-2 rounded-2xl border border-line p-2 text-sm">
                <div className="flex items-center gap-2">
                  <span className="w-28 shrink-0">
                    {ing?.name ?? 'Bahan dihapus'} <span className="text-ink-soft">({ing?.unit ?? ''})</span>
                  </span>
                  <div className="w-24 shrink-0">
                    <Num value={r.qty} step={0.1} onChange={(v) => setRecipe(recipe.map((x) => (x.ingredientId === r.ingredientId ? { ...x, qty: v } : x)))} />
                  </div>
                  <button
                    type="button"
                    className="min-h-12 shrink-0 px-2 font-bold text-danger"
                    onClick={() => setRecipe(recipe.filter((x) => x.ingredientId !== r.ingredientId))}
                  >
                    Hapus
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    className={inputCls}
                    value={recipeMode(r)}
                    onChange={(e) => setRecipe(recipe.map((x) => (x.ingredientId === r.ingredientId ? { ...x, mode: e.target.value } : x)))}
                    aria-label={`Skala ${ing?.name ?? 'bahan'}`}
                  >
                    <option value="perBatch">Per batch (tetap per resep)</option>
                    <option value="perUnit">Per unit (diskalakan)</option>
                  </select>
                  <div className="w-28 shrink-0">
                    <Num
                      value={step}
                      step={1}
                      onChange={(v) => setRecipe(recipe.map((x) => (x.ingredientId === r.ingredientId ? { ...x, langkahTimbang: Math.max(1, nonNeg(v) || 1) } : x)))}
                    />
                  </div>
                  <span className="shrink-0 text-xs text-ink-soft">kelipatan timbang ({ing?.unit ?? ''})</span>
                </div>
              </li>
            )
          })}
        </ul>
        {available.length === 0 && ingredients.length > 0 && (
          <p className="mt-2 text-sm text-ink-soft">Semua bahan sudah ada di resep.</p>
        )}
        {available.length > 0 && (
          <div className="mt-2 space-y-2">
            <div className="flex items-center gap-2">
              <select className={inputCls} value={selectedIng} onChange={(e) => setNewIng(e.target.value)}>
                {available.map((i) => (
                  <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>
                ))}
              </select>
              <div className="w-28 shrink-0">
                <Num value={newQty} step={0.1} onChange={setNewQty} placeholder="Jumlah" />
              </div>
              <Btn
                variant="ghost"
                onClick={() => {
                  if (!selectedIng || !newQty || newQty <= 0) return
                  setRecipe([...recipe, { ingredientId: selectedIng, qty: newQty, mode: newMode }])
                  setNewQty('')
                }}
              >
                + Bahan
              </Btn>
            </div>
            <select
              className={inputCls}
              value={newMode}
              onChange={(e) => setNewMode(e.target.value)}
              aria-label="Skala bahan baru"
            >
              <option value="perBatch">Per batch (tetap per resep)</option>
              <option value="perUnit">Per unit (diskalakan)</option>
            </select>
          </div>
        )}
      </div>
      {recipe.length === 0 && (
        <div className="rounded-2xl border border-line p-3">
          <p className="text-sm font-bold">Produk jual-langsung (tanpa resep)</p>
          <p className="mt-1 text-xs text-ink-soft">
            Produk tanpa bahan resep tidak diproduksi — dibeli jadi, lalu dijual dari stok ini. Laba = harga jual − harga beli. Isi stok awal dan harga belinya di bawah (bisa dibeli lagi di tab Stok).
          </p>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <Field label="Stok awal">
              <Num value={stock} onChange={setStock} />
            </Field>
            <Field label="Harga beli (Rp/satuan)">
              <Num value={buyPrice} step={0.1} onChange={setBuyPrice} />
            </Field>
          </div>
        </div>
      )}
      <div className="rounded-2xl border border-line p-3">
        <p className="text-sm font-bold">Mode stok & margin</p>
        <label className="mt-2 flex min-h-12 cursor-pointer items-start gap-2 text-sm font-bold">
          <input
            type="checkbox"
            className="mt-1 h-6 w-6 shrink-0 accent-[#b45309]"
            checked={potongStokSaatJualan}
            onChange={(e) => setPotongStokSaatJualan(e.target.checked)}
          />
          <span>
            Potong stok bahan saat jualan (bukan saat produksi)
            <span className="block text-xs font-normal text-ink-soft">
              MATI (bawaan): produksi mengurangi stok bahan; penjualan hanya mengurangi sisa batch. NYALA: produksi TIDAK menyentuh stok bahan — tiap penjualan mengurangi stok bahan sebesar resep per unit. Bila bahan tidak cukup saat jualan, penjualan ditolak. Modal batch dan laba tidak berubah di kedua mode.
            </span>
          </span>
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Field label="Ambang waspada HPP (%)" hint="Kosong = 70% (default).">
            <Num value={warnHppPct} onChange={setWarnHppPct} placeholder="70" />
          </Field>
          <Field label="Ambang kritis HPP (%)" hint="Kosong = 80% (default).">
            <Num value={critHppPct} onChange={setCritHppPct} placeholder="80" />
          </Field>
        </div>
        <p className="mt-1 text-xs text-ink-soft">
          Bila HPP/unit mencapai ambang ini (dari harga jual produk ini), Laba menampilkan peringatan margin.
        </p>
      </div>
      {error && <p className="rounded-2xl bg-danger-soft p-3 text-sm font-medium text-danger">{error}</p>}
      <div className="flex gap-2">
        <Btn onClick={save}>{product ? 'Simpan produk' : 'Tambah produk'}</Btn>
        <Btn variant="ghost" onClick={onCancel}>Batal</Btn>
      </div>
    </div>
  )
}

function ProfileEditor({ state, onSave }) {
  const business = getBusiness(state)
  const [name, setName] = useState(business.name)
  const [tagline, setTagline] = useState(business.tagline)
  const [waDisplay, setWaDisplay] = useState(business.waDisplay)
  const [waIntl, setWaIntl] = useState(business.waIntl)
  const [receiptTemplate, setReceiptTemplate] = useState(business.receiptTemplate || '')
  const [autoWaAfterSale, setAutoWaAfterSale] = useState(business.autoWaAfterSale !== false)
  const [danaNumber, setDanaNumber] = useState(business.danaNumber || '')
  const [msg, setMsg] = useState('')

  function save() {
    if (!name.trim()) {
      setMsg('Nama usaha wajib diisi.')
      return
    }
    // Teruskan semua field business yang ada (template struk, auto-WA)
    // supaya tidak ter-reset saat profil disimpan.
    const res = saveBusiness(state, {
      ...business,
      name: name.trim(), tagline: tagline.trim(), waDisplay: waDisplay.trim(), waIntl: waIntl.trim(),
      receiptTemplate, autoWaAfterSale, danaNumber: danaNumber.trim(),
    })
    if (res.error) {
      setMsg(res.error)
      return
    }
    onSave(res.state)
    setMsg(`Profil usaha “${res.business.name}” tersimpan — nama baru tampil di Beranda dan struk.`)
  }

  return (
    <Card>
      <p className="font-bold">Profil usaha</p>
      <p className="mt-1 text-sm text-ink-soft">
        Nama usaha tampil di Beranda dan struk. Ubah di sini kalau jualanmu ganti nama atau ganti usaha.
      </p>
      <div className="mt-3 space-y-3">
        <Field label="Nama usaha">
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="cth: Kopi Sore" />
        </Field>
        <Field label="Tagline (tampil di bawah nama usaha)">
          <input className={inputCls} value={tagline} onChange={(e) => setTagline(e.target.value)} placeholder="cth: Manis, Hangat, Bikin Nagih" />
        </Field>
        <Field label="Nomor WhatsApp (tampil, cth: 0882 0038 8730)">
          <input className={inputCls} value={waDisplay} onChange={(e) => setWaDisplay(e.target.value)} placeholder="cth: 0812 3456 7890" />
        </Field>
        <Field label="Nomor WhatsApp internasional (untuk tautan wa.me, cth: 6288200388730)" hint="Awalan 0 otomatis diubah jadi 62 saat disimpan.">
          <input className={inputCls} value={waIntl} onChange={(e) => setWaIntl(e.target.value)} placeholder="cth: 6281234567890" />
        </Field>
        <Field label="Nomor DANA (untuk pembayaran DANA)" hint="Isi nomor DANA sendiri — tampil di tab Jualan saat metode DANA dipilih.">
          <input className={inputCls} value={danaNumber} onChange={(e) => setDanaNumber(e.target.value)} placeholder="cth: 0812 3456 7890" inputMode="tel" />
        </Field>
        <label className="flex min-h-12 cursor-pointer items-center gap-2 text-sm font-bold">
          <input
            type="checkbox"
            className="h-6 w-6 accent-[#b45309]"
            checked={autoWaAfterSale}
            onChange={(e) => setAutoWaAfterSale(e.target.checked)}
          />
          Buka WA otomatis setelah jualan (struk langsung siap kirim)
        </label>
        <Field
          label="Template struk WA (kosong = pakai bawaan)"
          hint="Placeholder: {nama} nama usaha, {tagline}, {tanggal}, {item} daftar belanja, {total}, {bon} status bon, {bayar}/{kembali}, {wa} nomor WA. Struk hanya berisi nama usahamu — tanpa nama aplikasi."
        >
          <textarea
            className={inputCls}
            rows={7}
            value={receiptTemplate}
            onChange={(e) => setReceiptTemplate(e.target.value)}
            placeholder={'{nama}\n{tagline}\nStruk penjualan — {tanggal}\n------------------------------\n{item}\n------------------------------\nTotal: {total}\n{bon}Terima kasih sudah jajan!'}
          />
        </Field>
        {receiptTemplate.trim() && (
          <Btn variant="ghost" onClick={() => setReceiptTemplate('')}>Pulihkan template bawaan</Btn>
        )}
        {msg && <p className="rounded-2xl bg-leaf-soft p-3 text-sm font-medium text-leaf">{msg}</p>}
        <Btn onClick={save}>Simpan profil usaha</Btn>
      </div>
    </Card>
  )
}

export default function Settings({ state, onSave }) {
  const [editingProduct, setEditingProduct] = useState(undefined) // undefined=tutup, null=baru, obj=edit
  const [msg, setMsg] = useState('')
  const [importError, setImportError] = useState('')
  const fileRef = useRef(null)
  const business = getBusiness(state)

  // M2 — impor JSON: pilih file → validasi bentuk → konfirmasi menimpa.
  function handleImportFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const res = importJson(reader.result)
      if (res.error) {
        setImportError(res.error)
        return
      }
      if (!window.confirm(`Impor data dari “${file.name}” akan MENIMPA SEMUA data yang ada sekarang (produk, bahan, batch, dan riwayat jualan diganti isi file).\n\nLanjutkan?`)) return
      onSave(res.state)
      setImportError('')
      setMsg(`Data dari “${file.name}” sudah diimpor.`)
    }
    reader.onerror = () => setImportError('File tidak bisa dibaca.')
    reader.readAsText(file)
    e.target.value = ''
  }

  function saveProductAndClose(p) {
    const res = saveProduct(state, p)
    if (res.error) {
      setMsg(res.error)
      return
    }
    onSave(res.state)
    setEditingProduct(undefined)
    setMsg(`Produk “${res.product.name}” tersimpan.`)
  }

  function removeProduct(id) {
    if (!window.confirm('Hapus produk ini?\n\nProduk yang sudah punya batch/penjualan tidak bisa dihapus (riwayat jualan merujuk produk itu).')) return
    const res = deleteProduct(state, id)
    if (res.error) {
      // Produk yang sudah punya batch/penjualan ditolak dihapus (riwayat
      // jualan merujuk produk itu) — pesannya ditampilkan, bukan diam-diam.
      setMsg(res.error)
      return
    }
    onSave(res.state)
    setMsg('Produk sudah dihapus.')
  }

  function doLoadDemo() {
    if (!window.confirm('Muat data demo akan MENIMPA SEMUA data yang ada sekarang (produksi, jualan, dan stok diganti contoh).\n\nLanjutkan?')) return
    onSave(loadDemo())
    setMsg('Data demo dimuat — angka di layar sekarang contoh, bukan jualan sungguhan.')
  }

  function doLoadPreset() {
    if (!window.confirm(`Kembalikan ke preset “${BRAND}” akan MENIMPA SEMUA data yang ada sekarang (profil usaha, produk, resep, stok, dan riwayat jualan diganti preset awal).\n\nLanjutkan?`)) return
    onSave(loadPreset())
    setMsg(`Preset “${BRAND}” sudah dikembalikan.`)
  }

  function doClearAll() {
    if (!state.demo) return
    if (!window.confirm('Kembali ke data kosong? Data demo akan dihapus semua.')) return
    onSave(clearAll())
    setMsg('Data demo sudah dihapus — aplikasi kembali kosong.')
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Pengaturan</h1>
      {msg && <p className="rounded-2xl bg-leaf-soft p-3 text-sm font-medium text-leaf">{msg}</p>}

      <ProfileEditor state={state} onSave={onSave} />

      <Card>
        <p className="font-bold">Produk</p>
        {(state.products || []).length === 0 && <p className="mt-2 text-sm text-ink-soft">Belum ada produk.</p>}
        <ul className="mt-2 divide-y divide-line text-sm">
          {(state.products || []).map((p) => (
            <li key={p.id} className="py-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-medium">
                    {p.name}{' '}
                    <span className="font-normal text-ink-soft">
                      — {fmtRp(p.price)}/{p.unit} · resep per {p.batchSize} {p.unit}
                    </span>
                  </p>
                  <p className="text-xs text-ink-soft">{(p.recipe || []).length} bahan di resep</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Btn variant="ghost" onClick={() => setEditingProduct(p)}>Edit</Btn>
                  <Btn variant="danger" onClick={() => removeProduct(p.id)}>Hapus</Btn>
                </div>
              </div>
              {p.technique && (
                <p className="mt-1 whitespace-pre-wrap rounded-2xl bg-cream-deep p-2 text-xs text-ink-soft">{p.technique}</p>
              )}
            </li>
          ))}
        </ul>
        {editingProduct !== undefined && (
          <ProductEditor
            product={editingProduct}
            ingredients={state.ingredients}
            onSave={saveProductAndClose}
            onCancel={() => setEditingProduct(undefined)}
          />
        )}
        {editingProduct === undefined && (
          <div className="mt-3">
            <Btn onClick={() => setEditingProduct(null)}>+ Tambah produk</Btn>
          </div>
        )}
      </Card>

      <Card>
        <p className="font-bold">Pesan & pemesanan</p>
        <p className="mt-1 text-sm text-ink-soft">
          Pesan via WhatsApp: <b>{business.waDisplay || '—'}</b>
        </p>
        <div className="mt-3">
          {waLink(`Halo, saya mau pesan ${business.name}.`, business.waIntl) ? (
            <a
              className="flex min-h-14 w-full items-center justify-center rounded-full bg-leaf px-5 text-base font-bold text-white"
              href={waLink(`Halo, saya mau pesan ${business.name}.`, business.waIntl)}
              target="_blank"
              rel="noreferrer"
            >
              Chat WhatsApp
            </a>
          ) : (
            <p className="rounded-2xl bg-danger-soft p-3 text-sm font-bold text-danger">
              Nomor WhatsApp usaha belum diisi — isi di Profil usaha di atas untuk mengaktifkan tombol chat.
            </p>
          )}
        </div>
      </Card>

      <LlmSettings />

      <Card>
        <p className="font-bold">Data</p>
        <p className="mt-1 text-sm text-ink-soft">
          Data tersimpan di HP ini saja (offline). Ekspor berkala supaya tidak hilang kalau HP rusak.
        </p>
        <div className="mt-3 space-y-2">
          <Btn
            variant="secondary"
            onClick={() => download(`jualanku-v2-${new Date().toISOString().slice(0, 10)}.json`, exportJson(state))}
          >
            Unduh data (JSON)
          </Btn>
          <Btn
            variant="secondary"
            onClick={() => download(`jualanku-v2-${new Date().toISOString().slice(0, 10)}.csv`, exportCsv(state), 'text/csv')}
          >
            Unduh laporan (CSV)
          </Btn>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleImportFile}
          />
          <Btn variant="secondary" onClick={() => fileRef.current?.click()}>
            Impor data (JSON)
          </Btn>
          {importError && (
            <p className="rounded-2xl bg-danger-soft p-3 text-sm font-medium text-danger">{importError}</p>
          )}
          <p className="text-xs text-ink-soft">
            Impor menimpa semua data — pilih file JSON hasil ekspor JualanKu v2. File yang bukan data JualanKu ditolak.
          </p>
        </div>
        <div className="mt-4 border-t border-line pt-3">
          <p className="text-sm font-bold">Kembalikan ke preset awal</p>
          <p className="mt-1 text-sm text-ink-soft">
            Mengembalikan preset “{BRAND}” (profil usaha, produk, resep, dan stok awal) — dan ia <b>menimpa semua data</b> yang ada sekarang.
          </p>
          <div className="mt-2">
            <Btn onClick={doLoadPreset}>Kembalikan ke preset {BRAND}</Btn>
          </div>
        </div>
        <div className="mt-4 border-t border-line pt-3">
          <p className="text-sm font-bold">Data demo</p>
          <p className="mt-1 text-sm text-ink-soft">
            Satu tombol ini saja yang memuat demo — dan ia <b>menimpa semua data</b> yang ada sekarang.
          </p>
          <div className="mt-2">
            <Btn onClick={doLoadDemo}>Muat data demo (menimpa semua data)</Btn>
          </div>
          <div className="mt-2">
            <Btn variant="danger" disabled={!state.demo} onClick={doClearAll}>
              Kembali ke data kosong
            </Btn>
          </div>
          {!state.demo && (
            <p className="mt-1 text-xs text-ink-soft">
              Tombol “Kembali ke data kosong” hanya aktif saat mode demo.
            </p>
          )}
        </div>
      </Card>

      <Card>
        <p className="font-bold">Tentang aplikasi</p>
        <p className="mt-1 text-sm text-ink-soft">
          JualanKu v2 — {business.name} · “{business.tagline}”
        </p>
        <p className="mt-1 text-sm text-ink-soft">
          {(state.products || []).length} produk · {(state.ingredients || []).length} bahan · Offline, data di HP (kunci penyimpanan: jualanku.v2) · Tanpa akun, tanpa login.
        </p>
      </Card>
    </div>
  )
}
