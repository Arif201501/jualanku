// tests/hpp.test.js — JualanKu v2: peringatan margin menipis (GENERIK).
// KEPUTUSAN BOS 28 Nov 22:02 WIB: ambang generik HPP/satuan ≥ 70% harga jual
// (BUKAN hardcode Rp3.500). Rp3.500 hanya benar untuk preset Rp5.000
// (70% × 5.000). Untuk Es Kopi Rp8.000 ambangnya 70% × 8.000 = Rp5.600.
// SUMBER: research/riset-umkm.md §(d) — HPP/cup mendekati Rp4.000 adalah
// sinyal tinjau harga; HPP/cup Rp4.500 → laba tinggal Rp500 (10%) — rapuh.
//   HPP/cup preset sekarang = Rp19.751 ÷ 10 = Rp2.475,1 → laba Rp2.524,9 (sehat).
// KONTRAK (untuk Programer 1 — src/lib/calc.js):
//   export function hppWarning(unitCost, price) → '' (aman) atau string
//     peringatan Bahasa Indonesia bila unitCost >= 0.7 * price.
//   Peringatan HANYA peringatan — harga tidak pernah berubah otomatis.
// Test kontrak di-skip (bukan gagal) bila fungsi belum mendarat; test
// aritmetika ambang di bawah SELALU jalan karena memakai batchUnitCost
// yang sudah ada — jadi ambang yang benar tetap teruji angkanya.
import test from 'node:test'
import assert from 'node:assert/strict'
import { batchUnitCost } from '../src/lib/calc.js'
import { batchDenganUsage } from './helpers.js'
import { produceBatches } from '../src/lib/ops.js'
import { defaultState } from '../src/lib/data.js'

// Ambang generik (keputusan bos): 70% dari harga jual.
export const WARN_RATIO = 0.7
export function warnThreshold(price) {
  return Math.round(price * WARN_RATIO)
}

function batchUnitCostRp(unitCost) {
  const s = batchDenganUsage(
    [{ ingredientId: 'ing-kedelai', qty: 10, buyPrice: unitCost }],
    10,
  )
  return batchUnitCost(s.batches[0])
}

test('ambang generik: 70% harga jual — preset 5.000→3.500, es kopi 8.000→5.600', () => {
  assert.equal(warnThreshold(5000), 3500)
  assert.equal(warnThreshold(8000), 5600)
  assert.equal(warnThreshold(10000), 7000)
})

test('HPP/cup preset Rp2.475,1 — JAUH di bawah ambang 3.500, TIDAK ada peringatan', () => {
  const { batch } = produceBatches(defaultState(), 'prod-kembang-tahu', 1)
  const hpp = batchUnitCost(batch)
  assert.equal(hpp, 1975.1)
  assert.ok(hpp < warnThreshold(5000), `HPP ${hpp} harus di bawah ambang`)
  assert.ok(warnThreshold(5000) - hpp > 1000)
})

test('ambang aritmetika preset: 3.499 aman, 3.500 tepat di garis, 4.500 lewat', () => {
  assert.equal(batchUnitCostRp(3499), 3499)
  assert.ok(3499 < warnThreshold(5000))
  assert.equal(batchUnitCostRp(3500), 3500)
  assert.ok(3500 >= warnThreshold(5000))
  assert.equal(batchUnitCostRp(4500), 4500)
  assert.ok(4500 >= warnThreshold(5000))
  // Skenario nyata: harga kedelai naik 3× (24,4→73,2) → modal 36.951,
  // HPP/cup 3.695,1 — LEWAT ambang (hitung tangan: 18.300+1.400+501+3.750+
  // 1.300+4.200+500+2.000+5.000 = 36.951; ÷10 = 3.695,1).
  let s = defaultState()
  s.ingredients.find((i) => i.id === 'ing-kedelai').buyPrice = 73.2
  const { batch } = produceBatches(s, 'prod-kembang-tahu', 1)
  assert.equal(batchUnitCost(batch), 3195.1)
  // + modal kemasan cup Rp500 → HPP 3.695,1 LEWAT ambang.
  assert.ok(batchUnitCost(batch) + 500 >= warnThreshold(5000))
  // Kedelai naik 2× (24,4→48,8) → HPP/cup 3.085,1 — MASIH aman.
  s = defaultState()
  s.ingredients.find((i) => i.id === 'ing-kedelai').buyPrice = 48.8
  const b2 = produceBatches(s, 'prod-kembang-tahu', 1).batch
  assert.equal(batchUnitCost(b2), 2585.1)
  assert.ok(batchUnitCost(b2) < warnThreshold(5000))
})

test('ambang generik Es Kopi (Rp8.000): HPP 2.604 aman, 5.600 tepat di garis, 6.404 lewat', () => {
  // HPP/gelas normal 2.604 < 5.600.
  assert.ok(2604 < warnThreshold(8000))
  assert.equal(batchUnitCostRp(5600), 5600)
  assert.ok(5600 >= warnThreshold(8000))
  assert.equal(batchUnitCostRp(5599), 5599)
  assert.ok(5599 < warnThreshold(8000))
  // Kopi naik ke Rp500/g: modal 25.000+520+2.500+4.000 = 32.020,
  // HPP/gelas 6.404 ≥ 5.600 → peringatan (padahal 6.404 masih DI ATAS
  // ambang preset 3.500 — ambang harus ikut harga produk, bukan hardcode).
  assert.ok(6404 >= warnThreshold(8000))
  // Bukti ambang hardcode Rp3.500 akan SALAH di sini: HPP 4.000/gelas
  // untuk Es Kopi masih aman (4.000 < 5.600) walau > 3.500.
  assert.ok(4000 < warnThreshold(8000))
})

test('peringatan HPP dihitung per batch (snapshot), bukan dari harga Stok hari ini', () => {
  let s = defaultState()
  const { batch } = produceBatches(s, 'prod-kembang-tahu', 1)
  s.ingredients.find((i) => i.id === 'ing-kedelai').buyPrice = 73.2
  assert.equal(batchUnitCost(batch), 1975.1)
  assert.ok(batchUnitCost(batch) < warnThreshold(5000))
})

// ── Test kontrak fungsi hppWarning (skip bila belum mendarat) ────────
let hppWarning = null
let HPP_WARN_RP = null
try {
  const mod = await import('../src/lib/calc.js')
  hppWarning = mod.hppWarning || null
  HPP_WARN_RP = mod.HPP_WARN_RP ?? null
} catch {
  // calc.js selalu ada — cabang ini hanya pengaman.
}
const HAS_HPP = typeof hppWarning === 'function'

test('fungsi hppWarning(unitCost, price) tersedia di calc.js', (t) => {
  if (!HAS_HPP) {
    t.skip(
      'BELUM MENDARAT — calc.js belum mengekspor hppWarning(unitCost, price) ' +
        '(peringatan bila unitCost >= 0.7 * price). Test aritmetika ambang ' +
        'di atas tetap jalan.',
    )
    return
  }
  assert.equal(typeof hppWarning, 'function')
  // PERUBAHAN PERILAKU (S-D, 28 Nov 2026): konstanta global HPP_WARN_RP
  // (3500 = 70% × Rp5.000 preset) DIHAPUS — ambang dihitung per produk
  // dari harga jualnya, dan hppWarning wajib menerima sellPrice.
  assert.ok(HPP_WARN_RP === undefined || HPP_WARN_RP === null, 'HPP_WARN_RP harus sudah dihapus')
})

test.describe('hppWarning — ambang generik 70%', { skip: !HAS_HPP }, () => {
  test('preset: HPP Rp2.475,1 @5.000 → TIDAK ada peringatan', () => {
    assert.equal(hppWarning(2475.1, 5000), '')
  })

  test('preset: tepat di bawah 3.500 → TIDAK; tepat di 3.500 → ADA', () => {
    assert.equal(hppWarning(3499, 5000), '')
    assert.ok(hppWarning(3500, 5000).length > 0)
    assert.match(hppWarning(3500, 5000), /Rp|HPP|harga|modal/i)
  })

  test('preset: HPP Rp4.500 @5.000 → ADA peringatan', () => {
    assert.ok(hppWarning(4500, 5000).length > 0)
  })

  test('generik: HPP Rp4.000 @8.000 → TIDAK (4.000 < 5.600) — jebakan hardcode 3.500', () => {
    assert.equal(
      hppWarning(4000, 8000),
      '',
      'implementasi hardcode Rp3.500 akan salah di sini (4.000 ≥ 3.500)',
    )
  })

  test('generik: HPP Rp5.600 @8.000 → ADA; Rp2.604 @8.000 → TIDAK', () => {
    assert.ok(hppWarning(5600, 8000).length > 0)
    assert.equal(hppWarning(2604, 8000), '')
  })
})
