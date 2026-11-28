// ── Jualan — satu layar: cari → tambah → bayar ───────────────────────
// Total + tombol Bayar SELALU terlihat (bar keranjang menempel di bawah,
// zona jempol). 1 ketukan per pembeli: tombol "+1 {satuan} — {harga}".
// Uang diterima + kembalian terhitung otomatis. Sesudah bayar: struk
// bisa dikirim via WA (tanpa server) atau disimpan sebagai file teks.
// GENERIK: nama usaha + nomor WA dari profile state, harga + satuan dari
// produk yang dijual (bukan hardcode satu produk).

import { useLayoutEffect, useRef, useState } from 'react'
import { defaultProduct, fmtDate, fmtRp, nonNeg, nonNegInt, productById, todayStr } from '../lib/calc.js'
import { download, deleteSale, editSale, getReadyUnits, recordSaleFifo } from '../lib/store.js'
import { formatReceiptText, getBusiness, waLink } from '../lib/data.js'
import { Btn, Card, ErrorNote, Field, NextStep, Num, OkNote, Stepper } from './ui.jsx'

function readyForProduct(state, productId) {
  return getReadyUnits(state, productId)
}

export default function Sell({ state, onSave, go }) {
  const [query, setQuery] = useState('')
  // Keranjang: { productId, qty, price } — harga per unit boleh diubah.
  const [cart, setCart] = useState([])
  const [received, setReceived] = useState('')
  const [method, setMethod] = useState('tunai')
  const [bon, setBon] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [lastReceipt, setLastReceipt] = useState(null)
  const [editing, setEditing] = useState(null) // { batchId, saleIndex, units, price }

  // MINOR-1 (QC ronde 3): bar bayar `sticky bottom-0` menutupi kartu
  // Keranjang pada tampilan awal (scrollTop=0) — judul terpotong, tombol
  // "+" tak bisa diklik sebelum scroll manual. Perbaikan: saat item
  // PERTAMA masuk keranjang, gulir <main> supaya kartu Keranjang tampil
  // utuh di atas bar bayar. Hanya pada transisi kosong → berisi (bukan
  // tiap perubahan qty) supaya tampilan tidak ditarik saat pengguna
  // mengedit isi keranjang. useLayoutEffect + behavior 'auto': gulir
  // selesai sebelum paint, jadi klik/ukur sesudah "+1 cup" langsung
  // melihat keadaan akhir. `?.()` — jsdom (test) tidak punya
  // scrollIntoView, jadi di sana ini no-op yang aman.
  const cartRef = useRef(null)
  const prevCartLenRef = useRef(0)
  useLayoutEffect(() => {
    const prevLen = prevCartLenRef.current
    prevCartLenRef.current = cart.length
    if (prevLen === 0 && cart.length > 0) {
      cartRef.current?.scrollIntoView?.({ behavior: 'auto', block: 'start' })
    }
  }, [cart.length])

  const business = getBusiness(state)
  const firstProduct = defaultProduct(state)
  const products = (state.products || []).filter((p) =>
    p.name.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const totalQty = cart.reduce((s, l) => s + l.qty, 0)
  const total = cart.reduce((s, l) => s + l.qty * l.price, 0)
  const receivedNum = nonNeg(received)
  const change = receivedNum > 0 ? receivedNum - total : null

  function addToCart(product, qty) {
    setError('')
    setDone('')
    const ready = readyForProduct(state, product.id)
    const inCart = cart.find((l) => l.productId === product.id)?.qty || 0
    if (inCart + qty > ready) {
      setError(`Sisa ${product.name} cuma ${ready} ${product.unit} — sudah ada ${inCart} ${product.unit} di keranjang.`)
      return
    }
    setCart((c) => {
      const line = c.find((l) => l.productId === product.id)
      if (line) return c.map((l) => (l.productId === product.id ? { ...l, qty: l.qty + qty } : l))
      return [...c, { productId: product.id, qty, price: product.price }]
    })
  }

  function setLineQty(productId, qty) {
    const product = productById(state, productId)
    const ready = readyForProduct(state, productId)
    const q = nonNegInt(qty)
    if (q > ready) {
      setError(`Sisa ${product?.name ?? 'produk'} cuma ${ready} ${product?.unit ?? 'unit'}.`)
      return
    }
    setError('')
    setCart((c) =>
      q <= 0
        ? c.filter((l) => l.productId !== productId)
        : c.map((l) => (l.productId === productId ? { ...l, qty: q } : l)),
    )
  }

  function setLinePrice(productId, price) {
    const p = nonNeg(price)
    setCart((c) => c.map((l) => (l.productId === productId ? { ...l, price: p } : l)))
  }

  function buildReceipt(lines, paid, changeValue) {
    const stamp = new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
    const items = lines.map((l) => {
      const p = productById(state, l.productId)
      return `${l.qty} ${p?.unit ?? 'unit'} ${p?.name ?? ''} x ${fmtRp(l.price)} = ${fmtRp(l.qty * l.price)}`
    })
    // B3: struk memakai template yang bisa diedit di Pengaturan (tanpa
    // watermark aplikasi — hanya nama usaha).
    return formatReceiptText(business.receiptTemplate, {
      nama: business.name,
      tagline: business.tagline,
      tanggal: stamp,
      item: items.join('\n'),
      total: fmtRp(lines.reduce((s, l) => s + l.qty * l.price, 0)),
      bon: bon ? 'Status: BON (belum dibayar)' : '',
      bayar: !bon && paid > 0 ? `Bayar (${method}): ${fmtRp(paid)}` : '',
      kembali: !bon && changeValue !== null && paid > 0 ? `Kembali: ${fmtRp(changeValue)}` : '',
      wa: business.waDisplay || '',
    })
  }

  function pay() {
    setError('')
    setDone('')
    if (cart.length === 0 || totalQty <= 0) {
      setError('Keranjang masih kosong — ketuk tombol “+1” dulu.')
      return
    }
    if (total <= 0) {
      setError('Harga per unit harus lebih dari 0 — cek harga di keranjang.')
      return
    }
    if (!bon && method === 'tunai' && receivedNum > 0 && receivedNum < total) {
      setError(`Uang diterima ${fmtRp(receivedNum)} kurang dari total ${fmtRp(total)}.`)
      return
    }
    // Bagi per produk ke batch FIFO (S-F) — recordSaleFifo menangani
    // lintas batch (atomik) DAN produk resale (kurangi stok produk).
    // Total per baris diteruskan eksplisit supaya tercatat persis.
    let next = state
    for (const line of cart) {
      const res = recordSaleFifo(next, {
        productId: line.productId,
        units: line.qty,
        price: line.price,
        total: line.qty * line.price,
        bon,
      })
      if (res.error) {
        setError(res.error)
        return
      }
      next = res.state
    }
    const receipt = buildReceipt(cart, receivedNum, change)
    onSave(next)
    setLastReceipt(receipt)
    setDone(
      `Tersimpan: ${totalQty} unit = ${fmtRp(total)}${bon ? ' (BON — belum dibayar)' : ''}.` +
        (change !== null && change >= 0 && !bon ? ` Kembali ${fmtRp(change)}.` : ''),
    )
    // W7 — struk WA otomatis: panel struk muncul otomatis (di bawah) dan,
    // bila pengaturan "Buka WA otomatis setelah jualan" NYALA (default),
    // wa.me berisi struk langsung dibuka 1 ketuk tanpa cari tombol.
    const waHref = waLink(receipt, business.waIntl)
    if (business.autoWaAfterSale !== false && waHref) {
      window.open(waHref, '_blank')
    }
    setCart([])
    setReceived('')
    setBon(false)
  }

  // ── Riwayat penjualan hari ini (edit/hapus) ──
  const todaySales = []
  for (const b of state.batches || []) {
    ;(b.sales || []).forEach((s, i) => {
      if ((s.date || b.date) === todayStr()) todaySales.push({ batch: b, sale: s, index: i, direct: false })
    })
  }
  // Penjualan produk resale (tanpa batch) — tampil saja (tanpa edit/hapus).
  for (const s of state.directSales || []) {
    if ((s.date || '') === todayStr()) {
      todaySales.push({
        batch: { id: `direct-${s.id}`, productId: s.productId, date: s.date },
        sale: s, index: -1, direct: true,
      })
    }
  }
  todaySales.sort((a, b) => (b.batch.date + b.batch.id).localeCompare(a.batch.date + a.batch.id))

  // M7 — struk sebagai gambar (canvas PNG) + Web Share API, fallback unduh PNG.
  async function shareReceipt() {
    if (!lastReceipt) return
    try {
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')
      const lines = lastReceipt.split('\n')
      ctx.font = '16px monospace'
      const width = Math.max(200, ...lines.map((l) => ctx.measureText(l).width)) + 48
      const height = lines.length * 24 + 48
      canvas.width = Math.ceil(width)
      canvas.height = height
      ctx.fillStyle = '#fff8ef'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = '#1c1917'
      ctx.font = '16px monospace'
      ctx.textBaseline = 'top'
      lines.forEach((l, i) => ctx.fillText(l, 24, 24 + i * 24))
      const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'))
      if (!blob) throw new Error('gagal membuat gambar')
      const file = new File([blob], `struk-${todayStr()}.png`, { type: 'image/png' })
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Struk JualanKu' })
        setDone('Struk dibagikan sebagai gambar.')
        return
      }
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `struk-${todayStr()}.png`
      a.click()
      URL.revokeObjectURL(url)
      setDone('Gambar struk diunduh (berbagi file tidak tersedia di perangkat ini).')
    } catch (e) {
      setError(`Gagal membuat gambar struk: ${e?.message || e}`)
    }
  }

  function saveEdit() {
    if (!editing) return
    const { batchId, saleIndex, units, price } = editing
    // Pakai ops.editSale supaya mode W3 ikut menyesuaikan stok bahan.
    const res = editSale(state, batchId, saleIndex, { units, price })
    if (res.error) {
      setError(res.error)
      return
    }
    onSave(res.state)
    setEditing(null)
    setError('')
    setDone('Penjualan sudah diubah.')
  }

  function removeSale(batchId, saleIndex) {
    const batch = state.batches.find((b) => b.id === batchId)
    const sale = batch?.sales?.[saleIndex]
    if (!batch || !sale) return
    const product = productById(state, batch.productId)
    if (!window.confirm(`Hapus penjualan ${sale.units} ${product?.unit ?? 'unit'} × ${fmtRp(sale.price)}? Unit kembali ke stok jadi.`)) return
    // Pakai ops.deleteSale supaya mode W3 ikut mengembalikan stok bahan.
    const res = deleteSale(state, batchId, saleIndex)
    if (res.error) {
      setError(res.error)
      return
    }
    onSave(res.state)
    setEditing(null)
    setDone('Penjualan sudah dihapus — unit kembali ke stok jadi.')
  }

  if (getReadyUnits(state) === 0 && cart.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold">Jualan</h1>
        <NextStep
          title="Belum ada yang siap jual"
          text={firstProduct
            ? `Buat dulu 1 batch (${firstProduct.batchSize} ${firstProduct.unit} ${firstProduct.name}) di Produksi, baru catat jualan di sini.`
            : 'Tambah produk dulu di Pengaturan, baru catat produksi dan jualan.'}
          actionLabel="Catat produksi"
          onAction={() => go('produksi')}
        />
      </div>
    )
  }

  return (
    <div className="space-y-4 pb-2">
      <h1 className="text-xl font-bold">Jualan — 1 ketukan per pembeli</h1>

      <Field label="Cari produk">
        <input
          className="w-full min-h-12 rounded-2xl border-2 border-line bg-white px-4 text-base text-ink"
          type="search"
          inputMode="search"
          value={query}
          placeholder={firstProduct ? `cth: ${firstProduct.name}` : 'cth: nama produk'}
          onChange={(e) => setQuery(e.target.value)}
        />
      </Field>

      {/* Grid produk besar. */}
      <div className="space-y-3">
        {products.map((p) => {
          const ready = readyForProduct(state, p.id)
          const inCart = cart.find((l) => l.productId === p.id)?.qty || 0
          return (
            <Card key={p.id}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-lg font-bold">{p.name}</p>
                  <p className="money text-xl font-bold text-ginger">
                    {fmtRp(p.price)} <span className="text-sm font-bold text-ink-soft">/ {p.unit}</span>
                  </p>
                  <p className={`mt-0.5 text-sm font-bold ${ready === 0 ? 'text-danger' : ''}`}>
                    {ready === 0 ? 'Habis — buat dulu' : `Sisa ${ready} ${p.unit} siap jual`}
                    {inCart > 0 ? ` · ${inCart} di keranjang` : ''}
                  </p>
                </div>
                <div className="w-40 shrink-0">
                  <Stepper
                    value={inCart}
                    onChange={(v) => {
                      if (v > inCart) addToCart(p, v - inCart)
                      else setLineQty(p.id, v)
                    }}
                    min={0}
                    max={ready}
                    label={`Jumlah ${p.name}`}
                  />
                </div>
              </div>
              <div className="mt-3">
                <Btn variant="secondary" disabled={ready === 0 || inCart >= ready} onClick={() => addToCart(p, 1)}>
                  +1 {p.unit} — {fmtRp(p.price)}
                </Btn>
              </div>
            </Card>
          )
        })}
        {products.length === 0 && (
          <p className="text-sm text-ink-soft">Tidak ada produk yang cocok dengan “{query}”.</p>
        )}
      </div>

      {/* Keranjang. */}
      {cart.length > 0 && (
        <div ref={cartRef}>
        <Card>
          <p className="font-bold">Keranjang ({totalQty} unit)</p>
          <ul className="mt-2 space-y-3">
            {cart.map((l) => {
              const p = productById(state, l.productId)
              return (
                <li key={l.productId} className="space-y-1 border-t border-line pt-2 first:border-0 first:pt-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold">{p?.name}</p>
                    <button
                      type="button"
                      onClick={() => setCart(cart.filter((x) => x.productId !== l.productId))}
                      className="min-h-12 min-w-12 rounded-full text-danger"
                      aria-label={`Hapus ${p?.name} dari keranjang`}
                    >
                      Hapus
                    </button>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-40 shrink-0">
                      <Stepper value={l.qty} onChange={(v) => setLineQty(l.productId, v)} min={0} max={readyForProduct(state, l.productId)} label="Jumlah" />
                    </div>
                    <Field label={`Harga/${p?.unit ?? 'unit'} (Rp)`}>
                      <Num value={l.price} onChange={(v) => setLinePrice(l.productId, v)} />
                    </Field>
                  </div>
                  <p className="text-sm">
                    {l.qty} {p?.unit ?? 'unit'} × {fmtRp(l.price)} = <b className="money">{fmtRp(l.qty * l.price)}</b>
                  </p>
                </li>
              )
            })}
          </ul>
        </Card>
        </div>
      )}

      <ErrorNote text={error} />
      <OkNote text={done} />

      {lastReceipt && (
        <Card>
          <p className="font-bold">Struk terakhir</p>
          <pre className="mt-1 whitespace-pre-wrap text-sm">{lastReceipt}</pre>
          <div className="mt-3 space-y-2">
            {waLink(lastReceipt, business.waIntl) ? (
              <a
                className="flex min-h-14 w-full items-center justify-center rounded-full bg-leaf px-5 text-base font-bold text-white"
                href={waLink(lastReceipt, business.waIntl)}
                target="_blank"
                rel="noreferrer"
              >
                Kirim struk via WA
              </a>
            ) : (
              <p className="rounded-2xl bg-danger-soft p-3 text-sm font-bold text-danger">
                Nomor WA usaha belum diisi di Pengaturan — isi dulu untuk mengirim struk via WA.
              </p>
            )}
            <Btn variant="secondary" onClick={shareReceipt}>
              Bagikan struk (gambar)
            </Btn>
            <Btn variant="secondary" onClick={() => window.print()}>
              Cetak struk
            </Btn>
            <Btn
              variant="secondary"
              onClick={() => download(`struk-${todayStr()}.txt`, lastReceipt, 'text/plain')}
            >
              Simpan struk
            </Btn>
          </div>
          <p className="mt-2 text-xs text-ink-soft">
            Struk dikirim lewat WhatsApp ({business.waDisplay || 'nomor di Pengaturan'}) — teks sudah terisi, tinggal kirim.
          </p>
        </Card>
      )}

      {/* ── Bar bayar: SELALU menempel di bawah (zona jempol) ── */}
      {cart.length > 0 && (
        <div className="sticky bottom-0 -mx-1 rounded-[20px] border-2 border-ginger bg-card p-4 shadow-sm">
          <div className="flex items-end justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-ink-soft">Total bayar · {totalQty} unit</p>
              <p className="money text-3xl font-bold text-ink">{fmtRp(total)}</p>
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setMethod('tunai')}
                aria-pressed={method === 'tunai'}
                className={`min-h-12 rounded-full px-4 text-sm font-bold ${method === 'tunai' ? 'bg-ginger text-white' : 'border-2 border-line bg-white text-ink'}`}
              >
                Tunai
              </button>
              <button
                type="button"
                onClick={() => setMethod('transfer')}
                aria-pressed={method === 'transfer'}
                className={`min-h-12 rounded-full px-4 text-sm font-bold ${method === 'transfer' ? 'bg-ginger text-white' : 'border-2 border-line bg-white text-ink'}`}
              >
                Transfer
              </button>
            </div>
          </div>
          {method === 'tunai' && (
            <div className="mt-3">
              <Field label="Uang diterima (Rp)" hint={change !== null && receivedNum > 0 ? `Kembali: ${change < 0 ? 'kurang ' + fmtRp(-change) : fmtRp(change)}` : 'Kosongkan kalau pembeli bayar pas.'}>
                <Num value={received} onChange={setReceived} placeholder="cth: 20000" />
              </Field>
              {change !== null && receivedNum > 0 && (
                <p className="mt-1 text-sm">
                  Kembali: <b className={`money ${change < 0 ? 'text-danger' : ''}`}>{change < 0 ? `kurang ${fmtRp(-change)}` : fmtRp(change)}</b>
                </p>
              )}
            </div>
          )}
          <label className="mt-3 flex min-h-12 cursor-pointer items-center gap-2 text-sm font-bold">
            <input
              type="checkbox"
              className="h-6 w-6 accent-[#b45309]"
              checked={bon}
              onChange={(e) => setBon(e.target.checked)}
            />
            Bon / belum bayar (masuk daftar bon hari ini)
          </label>
          <div className="mt-2">
            <Btn onClick={pay}>Bayar — {fmtRp(total)}</Btn>
          </div>
        </div>
      )}

      {/* Riwayat penjualan hari ini. */}
      {todaySales.length > 0 && (
        <Card>
          <p className="font-bold">Penjualan hari ini ({todaySales.reduce((s, e) => s + Number(e.sale.units), 0)} unit)</p>
          <p className="text-xs text-ink-soft">Salah ketik? Ubah atau hapus di sini — unit kembali ke stok jadi.</p>
          <ul className="mt-2 divide-y divide-line text-sm">
            {todaySales.map(({ batch, sale, index, direct }) => {
              const p = productById(state, batch.productId)
              const isEditing = !direct && editing?.batchId === batch.id && editing?.saleIndex === index
              return (
                <li key={`${batch.id}-${index}`} className="py-2">
                  {isEditing ? (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-3">
                        <Field label={`${p?.name ?? 'Produk'} terjual`}>
                          <Num value={editing.units} onChange={(v) => setEditing({ ...editing, units: v })} />
                        </Field>
                        <Field label={`Harga/${p?.unit ?? 'unit'} (Rp)`}>
                          <Num value={editing.price} onChange={(v) => setEditing({ ...editing, price: v })} />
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
                        <p className="font-medium">
                          {fmtDate(sale.date || batch.date)} · {p?.name ?? ''} {sale.units} {p?.unit ?? 'unit'} × {fmtRp(sale.price)}
                          {sale.bon ? ' · BON' : ''}
                          {direct ? ' · jual langsung' : ''}
                        </p>
                        <p className="text-xs text-ink-soft">
                          Total: <span className="money">{fmtRp(sale.total != null ? Number(sale.total) : (Number(sale.units) || 0) * (Number(sale.price) || 0))}</span>
                        </p>
                      </div>
                      {!direct && (
                        <div className="flex shrink-0 gap-2">
                          <Btn variant="ghost" onClick={() => setEditing({ batchId: batch.id, saleIndex: index, units: sale.units, price: sale.price })}>Edit</Btn>
                          <Btn variant="danger" onClick={() => removeSale(batch.id, index)}>Hapus</Btn>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </Card>
      )}
    </div>
  )
}
