// ── Beranda — jalan pintas alur harian: Produksi → Jualan → Laba ──────
// Angka hari ini besar-besar; "Modal kembali RpX dari RpY" ditulis
// eksplisit supaya modal yang belum kembali tidak dibaca sebagai rugi.
// GENERIK: nama usaha + satuan dibaca dari state (profile/produk).

import {
  batchCost, batchProfit, batchRevenue, batchUnitCost, dailyProfit,
  dailyRevenue, dailyUnitsSold, defaultProduct, fmtRp, formatUnitCounts,
  lowStock, productById, readyUnitsByUnit, remainingUnits, scaleRecipe,
  snapshotUsage, todayStr, unitsSoldByUnit,
} from '../lib/calc.js'
import { getReadyUnits } from '../lib/store.js'
import { getBusiness } from '../lib/data.js'
import { BigNumber, Btn, Card, NextStep } from './ui.jsx'

function greeting() {
  const h = new Date().getHours()
  if (h < 11) return 'Selamat pagi'
  if (h < 15) return 'Selamat siang'
  if (h < 19) return 'Selamat sore'
  return 'Selamat malam'
}

export default function Home({ state, go }) {
  const today = todayStr()
  const business = getBusiness(state)
  const product = defaultProduct(state)
  const unit = product?.unit || 'unit'
  const profit = dailyProfit(state, today)
  const revenue = dailyRevenue(state, today)
  const units = dailyUnitsSold(state, today)
  const ready = getReadyUnits(state)
  // MINOR-1 r6: hitungan lintas produk ditampilkan PER SATUAN ("11 cup +
  // 8 pcs"), bukan dijumlah mentah lalu dilabel satuan produk default.
  const readyParts = readyUnitsByUnit(state)
  const soldParts = unitsSoldByUnit(state, today)
  const soldLabel = formatUnitCounts(soldParts)
  const low = lowStock(state)
  const lastBatch = [...(state.batches || [])].sort((a, b) =>
    (b.date + b.id).localeCompare(a.date + a.id),
  )[0]
  // Modal 1 batch produk default (untuk ajakan awal) — dihitung dari resep.
  const firstBatchCost = product
    ? batchCost({ usage: snapshotUsage(scaleRecipe(product.recipe || [], product.batchSize, product.batchSize, state).usage, state) })
    : 0

  return (
    <div className="space-y-4">
      {state.demo && (
        <p className="rounded-2xl bg-ginger p-3 text-center text-sm font-bold text-white">
          DATA DEMO — angka di layar ini contoh, bukan jualan sungguhan
        </p>
      )}

      {/* Kartu utama: unit siap jual = angka terbesar di Beranda. */}
      <Card className="border-2 border-ginger/40 bg-cream-deep">
        <p className="text-sm font-bold text-ink-soft">
          {greeting()}, mulai jualan yuk — {business.name}
        </p>
        <p className="mt-1 text-xs text-ink-soft">{business.tagline}</p>
        <div className="mt-3 flex items-end justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-ink-soft">Siap jual</p>
            {readyParts.length > 1 ? (
              <p className="money text-3xl font-bold text-ink">{formatUnitCounts(readyParts)}</p>
            ) : (
              <p className="money text-5xl font-bold text-ink">
                {ready}
                <span className="ml-1 text-xl font-bold text-ink-soft">{unit}</span>
              </p>
            )}
          </div>
          <p className="text-right text-sm text-ink-soft">
            Terjual hari ini
            <br />
            <b className="money text-lg text-ink">{soldLabel}</b>
          </p>
        </div>
        {ready === 0 && product && (
          <p className="mt-2 text-sm text-ink-soft">
            Belum ada yang siap jual — buat dulu 1 batch ({product.batchSize} {unit}).
          </p>
        )}
      </Card>

      {/* Alur harian 3 langkah — 1 ketukan ke tiap langkah. */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => go('produksi')}
          className="flex min-h-14 flex-col items-center justify-center rounded-[20px] border-2 border-ginger bg-white px-1 text-sm font-bold text-ginger"
        >
          <span className="text-lg leading-none">1</span>
          Produksi
        </button>
        <button
          type="button"
          onClick={() => go('jualan')}
          className="flex min-h-14 flex-col items-center justify-center rounded-[20px] bg-ginger px-1 text-sm font-bold text-white"
        >
          <span className="text-lg leading-none">2</span>
          Jualan
        </button>
        <button
          type="button"
          onClick={() => go('laba')}
          className="flex min-h-14 flex-col items-center justify-center rounded-[20px] border-2 border-ginger bg-white px-1 text-sm font-bold text-ginger"
        >
          <span className="text-lg leading-none">3</span>
          Laba
        </button>
      </div>

      {/* Tiga angka hari ini. */}
      <Card>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div>
            <p className="text-xs font-bold text-ink-soft">Terjual</p>
            <p className="money text-2xl font-bold">{units}</p>
          </div>
          <div>
            <p className="text-xs font-bold text-ink-soft">Omzet hari ini</p>
            <p className="money text-2xl font-bold">{fmtRp(revenue)}</p>
          </div>
          <div>
            <p className="text-xs font-bold text-ink-soft">Laba hari ini</p>
            <p className={`money text-2xl font-bold ${profit < 0 ? 'text-danger' : 'text-leaf'}`}>
              {fmtRp(profit)}
            </p>
          </div>
        </div>
        <p className="mt-2 text-center text-xs text-ink-soft">
          Omzet − Modal unit terjual = Laba · Modal batch yang belum laku tidak mengurangi laba hari ini
        </p>
        {/* B1 — ringkasan laba berbahasa awam. */}
        <p className="mt-2 text-center text-base font-bold">
          {units > 0
            ? profit >= 0
              ? `Hari ini untung ${fmtRp(profit)} dari ${soldLabel}.`
              : `Hari ini rugi ${fmtRp(-profit)} dari ${soldLabel}.`
            : 'Hari ini belum ada penjualan.'}
        </p>
      </Card>

      {/* B5 — pengingat tutup hari (pakai riwayat tutup hari W1). */}
      {!(state.dayCloses || []).some((d) => d.date === today) && units > 0 && (
        <Card>
          <p className="font-bold">Belum tutup hari</p>
          <p className="mt-1 text-sm text-ink-soft">
            Hari ini sudah ada penjualan tapi belum tutup hari — cocokkan uang laci di Laba sebelum tidur supaya selisih ketahuan hari ini juga.
          </p>
          <div className="mt-3">
            <Btn variant="secondary" onClick={() => go('laba')}>Tutup hari di Laba</Btn>
          </div>
        </Card>
      )}

      {low.length > 0 && (
        <Card>
          <p className="font-bold text-danger">Stok menipis — waktunya beli lagi</p>
          <ul className="mt-1 space-y-1 text-sm">
            {low.map((i) => (
              <li key={i.id}>
                {i.name}: sisa {i.stock} {i.unit} (beli lagi kalau sisa {i.minStock} {i.unit})
              </li>
            ))}
          </ul>
          <div className="mt-3">
            <Btn variant="secondary" onClick={() => go('stok')}>Lihat Stok</Btn>
          </div>
        </Card>
      )}

      {lastBatch ? (
        <Card>
          <p className="font-bold">Batch terakhir</p>
          {(() => {
            const cost = batchCost(lastBatch)
            const hasil = batchRevenue(lastBatch)
            const sisa = remainingUnits(lastBatch)
            const kembali = Math.round((Number(lastBatch.unitsSold) || 0) * batchUnitCost(lastBatch))
            const labaBatch = batchProfit(lastBatch)
            const batchProduct = productById(state, lastBatch.productId)
            const batchUnit = batchProduct?.unit || 'unit'
            return (
              <div className="mt-1 space-y-1 text-sm">
                <p>
                  {batchProduct?.name ?? ''} · {lastBatch.unitsMade} dibuat · {lastBatch.unitsSold} terjual{sisa > 0 ? ` · ${sisa} ${batchUnit} masih stok` : ''}
                </p>
                <p>
                  Modal batch: <b className="money">{fmtRp(cost)}</b> · Hasil sejauh ini:{' '}
                  <b className="money">{fmtRp(hasil)}</b>
                </p>
                {sisa > 0 ? (
                  <p>
                    Modal kembali <b className="money">{fmtRp(kembali)}</b> dari{' '}
                    <b className="money">{fmtRp(cost)}</b> — sisa {sisa} {batchUnit} masih stok, bukan rugi.
                  </p>
                ) : labaBatch < 0 ? (
                  <p className="font-bold text-danger">Rugi {fmtRp(labaBatch)} — hasil kurang dari modal batch.</p>
                ) : (
                  <p>
                    Laba batch: <b className="money text-leaf">{fmtRp(labaBatch)}</b>
                  </p>
                )}
              </div>
            )
          })()}
        </Card>
      ) : (
        <NextStep
          title="Belum ada batch — mulai dari Produksi"
          text={product
            ? `Buat 1 batch (${product.batchSize} ${unit}), modal ${fmtRp(firstBatchCost)}, harga jual ${fmtRp(product.price)}/${unit}.`
            : 'Tambah produk dulu di Pengaturan, baru catat produksi.'}
          actionLabel="Catat produksi"
          onAction={() => go('produksi')}
        />
      )}
    </div>
  )
}
