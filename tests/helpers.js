// tests/helpers.js — pembangun state untuk test (BUKAN file test).
// Semua tanggal relatif terhadap hari ini supaya test tidak kedaluwarsa.
import { todayStr } from '../src/lib/calc.js'
import { defaultState, demoState } from '../src/lib/data.js'
import { produceBatches, recordSale } from '../src/lib/ops.js'

export { defaultState, demoState, todayStr }

/** Batch 10 cup dibuat KEMARIN, terjual 4 cup HARI INI @Rp5.000.
 *  Skenario K2 (review ronde 2): laba hari ini Rp11.300, sisa 6 cup. */
export function batchKemarinLaku4HariIni() {
  let s = defaultState()
  const made = produceBatches(s, 'prod-kembang-tahu', 1)
  if (made.error) throw new Error(`produce gagal di helper: ${made.error}`)
  s = made.state
  const batchId = made.batch.id
  s = {
    ...s,
    batches: s.batches.map((b) =>
      b.id === batchId ? { ...b, date: todayStr(-1) } : b,
    ),
  }
  const sold = recordSale(s, { batchId, units: 4, price: 5000, date: todayStr() })
  if (sold.error) throw new Error(`recordSale gagal di helper: ${sold.error}`)
  return { state: sold.state, batchId }
}

/** Batch 10 cup dibuat hari ini, terjual SEMUA 10 cup hari ini @Rp5.000.
 *  Laba batch Rp28.249. */
export function batchLakuSemua() {
  let s = defaultState()
  const made = produceBatches(s, 'prod-kembang-tahu', 1)
  s = made.state
  const sold = recordSale(s, { batchId: made.batch.id, units: 10, price: 5000, date: todayStr() })
  return { state: sold.state, batchId: made.batch.id }
}

/** Batch 10 cup dengan penjualan multi-harga: 4 @Rp5.000 + 6 @Rp6.000.
 *  Hasil jujur Rp56.000, harga rata-rata realized Rp5.600. */
export function batchMultiHarga() {
  let s = defaultState()
  const made = produceBatches(s, 'prod-kembang-tahu', 1)
  s = made.state
  const batchId = made.batch.id
  const s1 = recordSale(s, { batchId, units: 4, price: 5000, date: todayStr() })
  const s2 = recordSale(s1.state, { batchId, units: 6, price: 6000, date: todayStr() })
  return { state: s2.state, batchId }
}

/** Batch buatan tangan dengan usage snapshot kustom (untuk skenario HPP).
 *  @param {Array<{ingredientId:string, qty:number, buyPrice:number}>} usage */
export function batchDenganUsage(usage, unitsMade = 10, unitsSold = 0, date = todayStr()) {
  const s = defaultState()
  const batch = {
    id: 'batch-test-hpp',
    productId: 'prod-kembang-tahu',
    date,
    usage: usage.map((u) => ({ ...u })),
    unitsMade,
    unitsSold,
    price: 5000,
    sales: [],
  }
  return { ...s, batches: [batch] }
}
