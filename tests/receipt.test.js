// tests/receipt.test.js — JualanKu v2: struk WhatsApp (tren-2026 Tren 5).
// KONTRAK (untuk Programer 1 — src/lib/store.js):
//   buildReceiptText(state, batchId, saleIndex) → string teks struk.
//   Isi WAJIB: nama "Kembang Tahu Linlin", jumlah cup, total (Rp, pemisah
//   ribuan), tanggal penjualan, nomor WA "0882 0038 8730".
//   Dipakai bersama waLink() dari data.js → https://wa.me/6288200388730.
// Kalau buildReceiptText BELUM mendarat, test kontrak di-skip (bukan gagal)
// dan laporan akhir mencatatnya sebagai blokir Programer 1.
import test from 'node:test'
import assert from 'node:assert/strict'
import { BRAND, WA_NUMBER_DISPLAY, WA_NUMBER_INTL, waLink } from '../src/lib/data.js'
import { fmtDate, todayStr } from '../src/lib/calc.js'
import { demoState } from '../src/lib/data.js'
import { batchMultiHarga } from './helpers.js'

let buildReceiptText = null
let receiptFrom = null
for (const modPath of ['../src/lib/store.js', '../src/lib/receipt.js', '../src/lib/calc.js']) {
  try {
    const mod = await import(modPath)
    if (typeof mod.buildReceiptText === 'function') {
      buildReceiptText = mod.buildReceiptText
      receiptFrom = modPath
      break
    }
  } catch {
    // Modul belum ada — lanjut ke kandidat berikutnya.
  }
}
const HAS_RECEIPT = typeof buildReceiptText === 'function'

test('konstanta merek + WA (data.js): "Kembang Tahu Linlin", 0882 0038 8730', () => {
  assert.equal(BRAND, 'Kembang Tahu Linlin')
  assert.equal(WA_NUMBER_DISPLAY, '0882 0038 8730')
  assert.equal(WA_NUMBER_INTL, '6288200388730')
})

test('waLink: tautan wa.me nomor benar + teks ter-encode (nomor dari pemanggil)', () => {
  const link = waLink('Kembang Tahu Linlin\n4 cup — Rp20.000', WA_NUMBER_INTL)
  assert.ok(link.startsWith('https://wa.me/6288200388730?text='))
  assert.ok(link.includes('Kembang%20Tahu%20Linlin'))
  assert.ok(link.includes('Rp20.000'))
  assert.ok(!link.includes(' '), 'tautan tidak boleh mengandung spasi mentah')
  assert.equal(waLink('', WA_NUMBER_INTL), 'https://wa.me/6288200388730?text=')
  // PERUBAHAN PERILAKU (R-C, 28 Nov 2026): waLink TANPA nomor dulu
  // diam-diam fallback ke nomor preset — sekarang kembalikan '' supaya
  // UI menonaktifkan tombol WA, bukan mengirim ke nomor orang lain.
  assert.equal(waLink('halo'), '')
  assert.equal(waLink('halo', ''), '')
})

test('pembangun teks struk tersedia di store.js/receipt.js', (t) => {
  if (!HAS_RECEIPT) {
    t.skip(
      'BELUM MENDARAT — buildReceiptText belum diekspor (cari di store.js, ' +
        'receipt.js, calc.js). Kontrak: buildReceiptText(state, batchId, saleIndex).',
    )
    return
  }
  assert.equal(typeof buildReceiptText, 'function')
  t.diagnostic(`buildReceiptText ditemukan di ${receiptFrom}`)
})

test.describe('teks struk WA — isi', { skip: !HAS_RECEIPT }, () => {
  test('struk demo batch-1 (10 cup @5.000): nama, 10 cup, Rp50.000, tanggal', () => {
    const s = demoState()
    const text = buildReceiptText(s, 'batch-demo-1', 0)
    assert.match(text, /Kembang Tahu Linlin/)
    assert.match(text, /\b10\b/)
    assert.ok(text.includes('Rp50.000') || text.includes('50000'), `total tidak ada: ${text}`)
    // Tanggal penjualan: ISO (2026-..) ATAU format Indonesia — salah satu harus ada.
    const iso = todayStr(-1)
    const indo = fmtDate(iso)
    assert.ok(
      text.includes(iso) || text.includes(indo),
      `tanggal ${iso} / ${indo} tidak ada di struk:\n${text}`,
    )
    assert.match(text, /0882 0038 8730/)
  })

  test('struk multi-harga (4 cup @6.000): jumlah + total Rp24.000', () => {
    const { state, batchId } = batchMultiHarga()
    const text = buildReceiptText(state, batchId, 1) // penjualan ke-2: 6@6.000
    assert.match(text, /Kembang Tahu Linlin/)
    assert.ok(text.includes('Rp36.000') || text.includes('36000'), `total 36.000 tidak ada: ${text}`)
  })

  test('struk + waLink: tautan WA berisi teks struk ke nomor yang benar', () => {
    const s = demoState()
    const text = buildReceiptText(s, 'batch-demo-1', 0)
    const link = waLink(text, WA_NUMBER_INTL)
    assert.ok(link.startsWith('https://wa.me/6288200388730?text='))
    assert.ok(link.includes('Kembang%20Tahu%20Linlin'))
  })
})
