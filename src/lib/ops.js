// ── JualanKu v2 — operasi state (fungsi murni, bisa diuji) ───────────
// Setiap fungsi: terima state lama, kembalikan { state, error } atau
// { state, batch/sale, error }. TIDAK PERNAH mengubah state lama.
// Nilai negatif DITOLAK dengan pesan di jalur simpan (saveIngredient /
// saveProduct / setIngredientStock / buyIngredient / buyProduct), bukan
// di-clamp diam-diam ke 0 — sesuai komentar header ini.
//
// Aturan koreksi:
//  - Hapus batch → DITOLAK bila sudah ada penjualan; bila belum ada
//    penjualan, stok bahan yang terpakai DIKEMBALIKAN.
//  - Hapus bahan → DITOLAK bila masih dipakai resep produk mana pun.
//  - Hapus penjualan → unit terjual berkurang (dihitung ulang dari ledger).
//  - Edit penjualan → unitsSold dihitung ulang dari ledger penjualan.
//  - recordSale = PRIMITIF SATU BATCH (menolak bila melebihi sisa satu
//    batch) — untuk lintas batch pakai recordSaleFifo di bawah.
//
// Aturan bon: penjualan bon (belum dibayar) TIDAK masuk laba/omzet
// sampai dilunasi (markBonPaid) — pelunasan masuk laba/omzet pada
// tanggal pelunasan (paidDate). Bon mendapat dueDate default +7 hari.
//
// Aturan W3 (potong stok saat jualan, toggle per produk):
//  - Toggle MATI (default): perilaku lama — produksi mengurangi stok
//    bahan, penjualan hanya mengurangi sisa batch.
//  - Toggle NYALA (product.potongStokSaatJualan): produksi TIDAK
//    menyentuh stok bahan; tiap penjualan mengurangi stok bahan sebesar
//    resep per unit (usagePerUnit × unit terjual). Bila ada bahan yang
//    tidak cukup saat penjualan, penjualan DITOLAK ("Stok [bahan] tidak
//    cukup untuk N [satuan]") tanpa mencatat apa pun.
//  - Snapshot modal batch + hitung laba TIDAK berubah di kedua mode.

import {
  addDaysStr, batchCost, dailyProfit, dailyRevenue, defaultProduct, ingredientById,
  isResaleProduct, nonNeg, nonNegInt, packagingById, productById, productPackagings, remainingUnits,
  scaleRecipe, snapshotUsage, todayStr, uid, usagePerUnit, usageWarnings, validateUsage,
} from './calc.js'

/**
 * Cek kecukupan stok bahan untuk penjualan N unit produk mode W3.
 * @returns {string} '' bila cukup, pesan error bila ada bahan yang kurang.
 */
export function checkSaleIngredients(state, product, units) {
  if (!product?.potongStokSaatJualan) return ''
  const n = Number(units) || 0
  for (const u of usagePerUnit(product)) {
    const ing = ingredientById(state, u.ingredientId)
    if (!ing) continue // bahan tak dikenal sudah ditolak saat produksi
    const need = (Number(u.qty) || 0) * n
    if (need > Number(ing.stock)) {
      return `Stok ${ing.name} tidak cukup untuk ${n} ${product.unit || 'unit'} — butuh ${need} ${ing.unit}, sisa ${ing.stock} ${ing.unit}. Tambah stok bahannya dulu di Stok.`
    }
  }
  return ''
}

/** Kurangi stok bahan sesuai resep per unit × unit terjual (mode W3). */
function deductSaleIngredients(state, product, units) {
  if (!product?.potongStokSaatJualan) return state.ingredients
  const n = Number(units) || 0
  const need = new Map()
  for (const u of usagePerUnit(product)) {
    need.set(u.ingredientId, (Number(u.qty) || 0) * n)
  }
  return state.ingredients.map((ing) => {
    const used = need.get(ing.id)
    return used ? { ...ing, stock: Math.max(0, Number(ing.stock) - used) } : ing
  })
}

function fail(state, error) {
  return { state, error }
}

/** Agregasi usage per ingredientId (jumlahkan qty baris duplikat).
 *  Dipakai SEBELUM cek stok dan SEBELUM update stok supaya dua baris
 *  bahan yang sama tidak lolos cek per-baris lalu menguras stok. */
function aggregateUsage(usage) {
  const map = new Map()
  for (const u of usage || []) {
    const cur = map.get(u.ingredientId)
    if (cur) cur.qty = (Number(cur.qty) || 0) + (Number(u.qty) || 0)
    else map.set(u.ingredientId, { ...u, qty: Number(u.qty) || 0 })
  }
  return [...map.values()]
}

/** Produksi N batch (kelipatan batch utuh). Kurangi stok bahan — KECUALI
 *  produk mode W3 (potongStokSaatJualan): produksi TIDAK menyentuh stok
 *  bahan (stok dipotong tiap penjualan). Cek stok produksi juga dilewati
 *  dalam mode W3; validasi takaran/bahan tak dikenal tetap jalan.
 *  productId boleh null/undefined → produk default (produk pertama).
 *  Produk jual-langsung (tanpa resep) TIDAK bisa diproduksi — beli
 *  stoknya lewat buyProduct. Usage duplikat diagregasi dulu; bahan
 *  tak dikenal ditolak; peringatan timbang diteruskan (bukan dibuang). */
export function produceBatches(state, productId, batches, usageOverride = null) {
  const product = (productId ? productById(state, productId) : null) || defaultProduct(state)
  if (!product) return fail(state, 'Belum ada produk. Tambah produk dulu di Pengaturan.')
  if (isResaleProduct(product)) {
    return fail(state, `${product.name} dijual langsung (tanpa resep) — beli stoknya di Stok, bukan diproduksi.`)
  }
  const n = nonNegInt(batches)
  if (n <= 0) return fail(state, 'Jumlah batch harus lebih dari 0.')
  const size = Number(product.batchSize) || 10
  const scaled = scaleRecipe(product.recipe || [], n * size, size, state)
  const usage = aggregateUsage(usageOverride || scaled.usage)
  const usageError = validateUsage(usage, state)
  if (usageError) return fail(state, usageError)
  const warnings = usageOverride
    ? usageWarnings(usage, state)
    : [...new Set([...(scaled.warnings || []), ...usageWarnings(usage, state)])]
  // W3: mode potong-saat-jualan → produksi tidak cek & tidak potong stok.
  const deductAtProduction = !product.potongStokSaatJualan
  const kurang = deductAtProduction
    ? usage.filter((u) => {
      const ing = ingredientById(state, u.ingredientId)
      return ing && (Number(u.qty) || 0) > Number(ing.stock)
    })
    : []
  if (kurang.length > 0) {
    const lines = kurang.map((u) => {
      const ing = ingredientById(state, u.ingredientId)
      return `${ing.name}: butuh ${u.qty} ${ing.unit}, sisa ${ing.stock} ${ing.unit}`
    })
    return fail(state, `Stok tidak cukup:\n${lines.join('\n')}\nBeli dulu bahannya di Stok.`)
  }
  const batch = {
    id: uid(),
    productId: product.id,
    date: todayStr(),
    usage: snapshotUsage(usage, state),
    unitsMade: n * size,
    unitsSold: 0,
    price: product.price,
    sales: [],
  }
  const ingredients = deductAtProduction
    ? state.ingredients.map((ing) => {
      const used = usage.find((u) => u.ingredientId === ing.id)
      return used ? { ...ing, stock: Math.max(0, Number(ing.stock) - Number(used.qty)) } : ing
    })
    : state.ingredients
  return {
    state: { ...state, ingredients, batches: [...state.batches, batch] },
    batch,
    error: '',
    modal: batchCost(batch),
    warnings,
  }
}

/** Catat penjualan: pilih batch (FIFO = batch paling lama dulu).
 *  PRIMITIF SATU BATCH — hanya memakai SATU batch (target). Bila jumlah
 *  melebihi sisa batch itu, DITOLAK ("Sisa batch ini cuma X") walau total
 *  lintas batch cukup. Ini batas yang disengaja: API ini satu batch.
 *  Untuk penjualan lintas batch, pakai recordSaleFifo() di bawah (yang
 *  dipakai UI Jualan + Agen). Perilaku satu-batch ini ditegaskan test.
 *  opts: { units, price?, total?, batchId?, productId?, date?, bon? }.
 *  productId (opsional) membatasi FIFO ke batch produk itu saja — dipakai
 *  tab Jualan multi-produk dan parser Agen generik. Tanpa productId,
 *  FIFO lintas semua produk (perilaku lama, demi kompatibilitas).
 *  `total` (opsional): total uang yang disebut pengguna — bila diisi,
 *  total TERCATAT = total itu persis (bukan units × harga/unit yang
 *  dibulatkan). Dipakai Agen: "Jual 3 cup 10 ribu" → tercatat Rp10.000.
 *  `bon: true` menandai penjualan belum dibayar (kasbon) — TIDAK masuk
 *  laba/omzet sampai dilunasi; bon mendapat dueDate default 7 hari
 *  setelah tanggal jual. Produk jual-langsung (tanpa resep) dijual dari
 *  stok produknya sendiri (directSales), bukan dari batch. */
export function recordSale(state, { batchId = null, productId = null, units, price = null, total = null, date = null, bon = false, packagingId = null }) {
  const n = nonNegInt(units)
  if (n <= 0) return fail(state, 'Jumlah unit yang terjual harus lebih dari 0.')
  const sellDate = date || todayStr()
  const product = (productId ? productById(state, productId) : null)
    || (batchId ? productById(state, (state.batches || []).find((b) => b.id === batchId)?.productId) : null)
    || defaultProduct(state)
  if (!product) return fail(state, 'Belum ada produk. Tambah produk dulu di Pengaturan.')
  const unitLabel = product?.unit || 'unit'
  const totalVal = total === null || total === undefined ? null : Number(total)
  if (totalVal !== null && !(totalVal > 0)) return fail(state, 'Total penjualan harus lebih dari 0.')
  // ── Produk jual-langsung: kurangi stok produk, catat di directSales.
  if (isResaleProduct(product)) {
    const stock = Number(product.stock) || 0
    if (n > stock) return fail(state, `Sisa ${product.name} cuma ${stock} ${unitLabel}.`)
    const harga = price === null || price === undefined
      ? Number(product.price) || 0
      : (totalVal !== null ? Math.round((totalVal / n) * 100) / 100 : nonNeg(price))
    if (harga <= 0) return fail(state, `Harga per ${unitLabel} harus lebih dari 0.`)
    const entry = {
      id: uid(), productId: product.id, units: n, price: harga, date: sellDate,
      bon: bon === true, buyPrice: Number(product.buyPrice) || 0, createdAt: Date.now(),
    }
    if (totalVal !== null) entry.total = totalVal
    if (bon === true) entry.dueDate = addDaysStr(sellDate, 7)
    const products = state.products.map((p) =>
      p.id === product.id ? { ...p, stock: stock - n } : p,
    )
    return {
      state: { ...state, products, directSales: [...(state.directSales || []), entry] },
      error: '', total: totalVal !== null ? totalVal : n * harga, directSale: entry,
    }
  }
  // FIFO: batch paling lama dulu.
  const ordered = [...state.batches]
    .filter((b) => remainingUnits(b) > 0 && (!productId || b.productId === productId))
    .sort((a, b) => (a.date + a.id).localeCompare(b.date + b.id))
  let target = batchId ? ordered.find((b) => b.id === batchId) : ordered[0]
  if (!target) {
    return fail(state, product
      ? `Belum ada ${product.name} siap jual. Catat produksi dulu.`
      : 'Belum ada produk siap jual. Catat produksi dulu.')
  }
  // Kemasan: dipilih saat pembeli datang; stok + modal kemasan dipotong
  // per penjualan. Tanpa packagingId → kemasan pertama produk.
  const packaging = packagingById(product, packagingId)
  const packagingIng = packaging?.ingredientId ? ingredientById(state, packaging.ingredientId) : null
  if (packaging && packagingIng && n > Number(packagingIng.stock)) {
    return fail(state, `Stok kemasan ${packaging.name} cuma ${packagingIng.stock} — kurang ${n - Number(packagingIng.stock)}. Tambah stoknya dulu di Stok.`)
  }
  const harga = price === null || price === undefined
    ? (packaging ? Number(packaging.price) || target.price : target.price)
    : (totalVal !== null ? Math.round((totalVal / n) * 100) / 100 : nonNeg(price))
  if (harga <= 0) return fail(state, `Harga per ${unitLabel} harus lebih dari 0.`)
  if (n > remainingUnits(target)) {
    return fail(state, `Sisa batch ini cuma ${remainingUnits(target)} ${unitLabel}.`)
  }
  // W3: mode potong-saat-jualan — cek & potong stok bahan per unit terjual.
  // Ditolak tanpa mencatat apa pun bila ada bahan yang tidak cukup.
  const ingError = checkSaleIngredients(state, product, n)
  if (ingError) return fail(state, ingError)
  const saleEntry = { units: n, price: harga, date: sellDate, bon: bon === true, createdAt: Date.now() }
  if (packaging) {
    saleEntry.packaging = packaging.id
    saleEntry.packagingName = packaging.name
    saleEntry.packagingCost = packagingIng ? Number(packagingIng.buyPrice) || 0 : 0
  }
  if (totalVal !== null) saleEntry.total = totalVal
  if (bon === true) saleEntry.dueDate = addDaysStr(sellDate, 7)
  const batches = state.batches.map((b) => {
    if (b.id !== target.id) return b
    return {
      ...b,
      unitsSold: (Number(b.unitsSold) || 0) + n,
      sales: [...(b.sales || []), saleEntry],
    }
  })
  let ingredients = deductSaleIngredients(state, product, n)
  if (packaging && packagingIng) {
    ingredients = ingredients.map((ing) =>
      ing.id === packagingIng.id ? { ...ing, stock: Math.max(0, Number(ing.stock) - n) } : ing)
  }
  return {
    state: { ...state, batches, ingredients },
    error: '', batchId: target.id, total: totalVal !== null ? totalVal : n * harga,
  }
}

/** Catat penjualan LINTAS BATCH (FIFO): pecah jumlah ke beberapa batch
 *  sampai terpenuhi. Atomik: bila total siap jual lintas batch tidak
 *  cukup, DITOLAK tanpa mencatat apa pun. `total` (bila diisi) dibagi
 *  ke tiap potongan secara proporsional; potongan terakhir mendapat
 *  sisa pembulatan supaya jumlah total tercatat = total yang disebut.
 *  Dipakai UI Jualan + Agen. recordSale() sendiri tetap satu batch. */
export function recordSaleFifo(state, { productId = null, units, price = null, total = null, date = null, bon = false, packagingId = null }) {
  const n = nonNegInt(units)
  if (n <= 0) return fail(state, 'Jumlah unit yang terjual harus lebih dari 0.')
  const product = (productId ? productById(state, productId) : null) || defaultProduct(state)
  if (!product) return fail(state, 'Belum ada produk. Tambah produk dulu di Pengaturan.')
  if (isResaleProduct(product)) {
    return recordSale(state, { productId: product.id, units: n, price, total, date, bon })
  }
  const ordered = [...(state.batches || [])]
    .filter((b) => remainingUnits(b) > 0 && (!productId || b.productId === productId))
    .sort((a, b) => (a.date + a.id).localeCompare(b.date + b.id))
  const ready = ordered.reduce((s, b) => s + remainingUnits(b), 0)
  if (ready <= 0) {
    return fail(state, `Belum ada ${product.name} siap jual. Catat produksi dulu.`)
  }
  // W3: pre-check bahan untuk SELURUH jumlah dulu — supaya atomik: bila
  // bahan tidak cukup untuk potongan terakhir, TIDAK ADA yang tercatat
  // (recordSale per potongan di bawah pasti lolos ceknya sendiri).
  const ingError = checkSaleIngredients(state, product, n)
  if (ingError) return fail(state, ingError)
  const packaging = packagingById(product, packagingId)
  const packagingIng = packaging?.ingredientId ? ingredientById(state, packaging.ingredientId) : null
  if (packaging && packagingIng && n > Number(packagingIng.stock)) {
    return fail(state, `Stok kemasan ${packaging.name} cuma ${packagingIng.stock} — kurang ${n - Number(packagingIng.stock)}. Tambah stoknya dulu di Stok.`)
  }
  if (n > ready) {
    return fail(state, `Sisa ${product.name} cuma ${ready} ${product.unit || 'unit'} — kurang ${n - ready} ${product.unit || 'unit'}.`)
  }
  const totalVal = total === null || total === undefined ? null : Number(total)
  let next = state
  let left = n
  let done = 0
  const sales = []
  for (const b of ordered) {
    if (left <= 0) break
    const take = Math.min(left, remainingUnits(b))
    let chunkTotal = null
    if (totalVal !== null) {
      chunkTotal = left - take <= 0 ? totalVal - done : Math.round((totalVal * take) / n)
    }
    const r = recordSale(next, { batchId: b.id, units: take, price, total: chunkTotal, date, bon, packagingId })
    if (r.error) return { state: next, error: r.error }
    next = r.state
    done += r.total
    left -= take
    sales.push({ batchId: b.id, units: take, total: r.total })
  }
  return { state: next, error: '', total: done, sales }
}

/** Ubah satu penjualan (index di ledger batch). unitsSold dihitung ulang. */
export function editSale(state, batchId, saleIndex, { units, price }) {
  const batch = state.batches.find((b) => b.id === batchId)
  if (!batch) return fail(state, 'Batch tidak ditemukan.')
  const old = (batch.sales || [])[saleIndex]
  if (!old) return fail(state, 'Penjualan tidak ditemukan.')
  const newUnits = nonNegInt(units)
  const newPrice = nonNeg(price)
  if (newUnits <= 0) return fail(state, 'Jumlah unit harus lebih dari 0.')
  if (newPrice <= 0) return fail(state, 'Harga per unit harus lebih dari 0.')
  const maxUnits = remainingUnits(batch) + (Number(old.units) || 0)
  if (newUnits > maxUnits) {
    return fail(state, `Paling banyak ${maxUnits} unit (sisa batch + penjualan ini).`)
  }
  const sales = batch.sales.map((s, i) =>
    i === saleIndex ? { ...s, units: newUnits, price: newPrice, total: newUnits * newPrice } : s,
  )
  const unitsSold = sales.reduce((s, x) => s + (Number(x.units) || 0), 0)
  const batches = state.batches.map((b) =>
    b.id === batchId ? { ...b, sales, unitsSold } : b,
  )
  // W3: sesuaikan stok bahan dengan selisih unit (naik = potong lagi
  // bila cukup; turun = kembalikan). Ditolak bila bahan tidak cukup.
  const product = productById(state, batch.productId)
  let ingredients = state.ingredients
  const packaging = old.packaging ? packagingById(product, old.packaging) : null
  if (packaging?.ingredientId) {
    const delta = newUnits - (Number(old.units) || 0)
    const ing = ingredientById(state, packaging.ingredientId)
    if (ing && delta > Number(ing.stock)) {
      return fail(state, `Stok kemasan ${packaging.name} cuma ${ing.stock} — tidak cukup untuk menambah ${delta}.`)
    }
    ingredients = ingredients.map((x) =>
      x.id === packaging.ingredientId ? { ...x, stock: Number(x.stock) - delta } : x)
  }
  if (product?.potongStokSaatJualan) {
    const delta = newUnits - (Number(old.units) || 0)
    if (delta > 0) {
      const err = checkSaleIngredients(state, product, delta)
      if (err) return fail(state, err)
      ingredients = deductSaleIngredients(state, product, delta)
    } else if (delta < 0) {
      const back = new Map()
      for (const u of usagePerUnit(product)) back.set(u.ingredientId, (Number(u.qty) || 0) * -delta)
      ingredients = state.ingredients.map((ing) => {
        const add = back.get(ing.id)
        return add ? { ...ing, stock: Number(ing.stock) + add } : ing
      })
    }
  }
  return { state: { ...state, batches, ingredients }, error: '' }
}

/** Hapus satu penjualan — unit terjual dikembalikan ke stok unit jadi.
 *  W3: stok bahan yang dipotong saat penjualan itu juga DIKEMBALIKAN. */
export function deleteSale(state, batchId, saleIndex) {
  const batch = state.batches.find((b) => b.id === batchId)
  if (!batch) return fail(state, 'Batch tidak ditemukan.')
  const old = (batch.sales || [])[saleIndex]
  if (!old) return fail(state, 'Penjualan tidak ditemukan.')
  const sales = batch.sales.filter((_, i) => i !== saleIndex)
  const unitsSold = sales.reduce((s, x) => s + (Number(x.units) || 0), 0)
  const batches = state.batches.map((b) =>
    b.id === batchId ? { ...b, sales, unitsSold } : b,
  )
  const product = productById(state, batch.productId)
  let ingredients = state.ingredients
  // Stok kemasan penjualan ini dikembalikan.
  const packaging = old.packaging ? packagingById(product, old.packaging) : null
  if (packaging?.ingredientId) {
    ingredients = ingredients.map((ing) =>
      ing.id === packaging.ingredientId
        ? { ...ing, stock: Number(ing.stock) + (Number(old.units) || 0) } : ing)
  }
  if (product?.potongStokSaatJualan) {
    const back = new Map()
    for (const u of usagePerUnit(product)) {
      back.set(u.ingredientId, (Number(u.qty) || 0) * (Number(old.units) || 0))
    }
    ingredients = state.ingredients.map((ing) => {
      const add = back.get(ing.id)
      return add ? { ...ing, stock: Number(ing.stock) + add } : ing
    })
  }
  return { state: { ...state, batches, ingredients }, error: '' }
}

/** Hapus satu batch — DITOLAK bila batch sudah ada penjualan
 *  (unitsSold > 0): menghapusnya akan menghapus riwayat omzet/laba dan
 *  mengembalikan bahan yang sebagian sudah terjual. Hapus dulu
 *  penjualan-penjualannya bila memang salah catat. Bila belum ada
 *  penjualan, perilaku lama: stok bahan yang terpakai DIKEMBALIKAN penuh. */
export function deleteBatch(state, batchId) {
  const batch = state.batches.find((b) => b.id === batchId)
  if (!batch) return fail(state, 'Batch tidak ditemukan.')
  if ((Number(batch.unitsSold) || 0) > 0) {
    return fail(
      state,
      'Batch ini sudah ada penjualan — hapus penjualannya dulu bila memang salah. ' +
      'Batch yang sudah laku tidak bisa dihapus supaya riwayat omzet/laba tidak hilang.',
    )
  }
  // W3: batch mode potong-saat-jualan tidak pernah memotong stok saat
  // produksi — jadi hapus batch TIDAK mengembalikan apa pun.
  const product = productById(state, batch.productId)
  const ingredients = product?.potongStokSaatJualan
    ? state.ingredients
    : state.ingredients.map((ing) => {
      const used = (batch.usage || []).find((u) => u.ingredientId === ing.id)
      return used ? { ...ing, stock: Number(ing.stock) + (Number(used.qty) || 0) } : ing
    })
  return {
    state: {
      ...state,
      ingredients,
      batches: state.batches.filter((b) => b.id !== batchId),
    },
    error: '',
  }
}

/** Tandai satu bon (dari batch) LUNAS. Bon masuk laba/omzet pada
 *  TANGGAL PELUNASAN (paidDate), bukan tanggal jual aslinya. */
export function markBonPaid(state, batchId, saleIndex, date = null) {
  const batch = state.batches.find((b) => b.id === batchId)
  if (!batch) return fail(state, 'Batch tidak ditemukan.')
  const sale = (batch.sales || [])[saleIndex]
  if (!sale) return fail(state, 'Penjualan tidak ditemukan.')
  if (!sale.bon) return fail(state, 'Bon ini sudah lunas.')
  const paidDate = date || todayStr()
  const batches = state.batches.map((b) =>
    b.id === batchId
      ? { ...b, sales: b.sales.map((s, i) => (i === saleIndex ? { ...s, bon: false, paidDate } : s)) }
      : b,
  )
  return { state: { ...state, batches }, error: '', paidDate }
}

/** Tandai satu bon produk jual-langsung (directSales) LUNAS. */
export function markDirectBonPaid(state, saleId, date = null) {
  const sale = (state.directSales || []).find((s) => s.id === saleId)
  if (!sale) return fail(state, 'Penjualan tidak ditemukan.')
  if (!sale.bon) return fail(state, 'Bon ini sudah lunas.')
  const paidDate = date || todayStr()
  const directSales = state.directSales.map((s) =>
    s.id === saleId ? { ...s, bon: false, paidDate } : s,
  )
  return { state: { ...state, directSales }, error: '', paidDate }
}

/** Ubah jatuh tempo (dueDate) satu bon dari batch. */
export function updateBonDueDate(state, batchId, saleIndex, dueDate) {
  const batch = state.batches.find((b) => b.id === batchId)
  if (!batch) return fail(state, 'Batch tidak ditemukan.')
  if (!(batch.sales || [])[saleIndex]) return fail(state, 'Penjualan tidak ditemukan.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dueDate || ''))) {
    return fail(state, 'Tanggal jatuh tempo tidak valid (pakai format YYYY-MM-DD).')
  }
  const batches = state.batches.map((b) =>
    b.id === batchId
      ? { ...b, sales: b.sales.map((s, i) => (i === saleIndex ? { ...s, dueDate } : s)) }
      : b,
  )
  return { state: { ...state, batches }, error: '' }
}

/** Ubah jatuh tempo (dueDate) satu bon produk jual-langsung. */
export function updateDirectBonDueDate(state, saleId, dueDate) {
  if (!(state.directSales || []).some((s) => s.id === saleId)) {
    return fail(state, 'Penjualan tidak ditemukan.')
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dueDate || ''))) {
    return fail(state, 'Tanggal jatuh tempo tidak valid (pakai format YYYY-MM-DD).')
  }
  const directSales = state.directSales.map((s) =>
    s.id === saleId ? { ...s, dueDate } : s,
  )
  return { state: { ...state, directSales }, error: '' }
}

/** Simpan tutup hari: catat uang laci yang dihitung vs yang diharapkan
 *  (omzet yang sudah dibayar hari itu), selisih, omzet, dan laba hari
 *  itu — supaya kemarin vs hari ini bisa dibandingkan di Laba.
 *  Menimpa entri tanggal yang sama bila tutup hari diulang. */
export function closeDay(state, { cash, date = null } = {}) {
  const d = date || todayStr()
  const cashNum = Number(cash)
  if (cash === '' || cash === null || cash === undefined || !Number.isFinite(cashNum)) {
    return fail(state, 'Uang laci harus diisi angka dulu.')
  }
  if (cashNum < 0) return fail(state, 'Uang laci tidak boleh minus.')
  const revenue = dailyRevenue(state, d)
  const profit = dailyProfit(state, d)
  const entry = {
    date: d, cashCounted: cashNum, cashExpected: revenue,
    diff: cashNum - revenue, revenue, profit,
  }
  const dayCloses = [...(state.dayCloses || []).filter((c) => c.date !== d), entry]
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
  return { state: { ...state, dayCloses }, error: '', close: entry }
}

/** Beli bahan: tambah stok; kalau ada uang, perbarui harga beli per satuan.
 *  Angka negatif DITOLAK (jumlah maupun total uang), bukan di-clamp. */
export function buyIngredient(state, ingredientId, qtyInUnit, money = null) {
  const ing = ingredientById(state, ingredientId)
  if (!ing) return fail(state, 'Bahan tidak ditemukan.')
  if (Number(qtyInUnit) < 0) return fail(state, 'Jumlah beli tidak boleh minus.')
  if (money !== null && money !== undefined && Number(money) < 0) {
    return fail(state, 'Total uang tidak boleh minus.')
  }
  const qty = nonNeg(qtyInUnit)
  if (qty <= 0) return fail(state, 'Jumlah beli harus lebih dari 0.')
  const total = money === null ? null : nonNeg(money)
  const newPrice =
    total !== null && total > 0
      ? Math.round((total / qty) * 100) / 100
      : ing.buyPrice
  const ingredients = state.ingredients.map((i) =>
    i.id === ing.id ? { ...i, stock: Number(i.stock) + qty, buyPrice: newPrice } : i,
  )
  return { state: { ...state, ingredients }, error: '', newPrice }
}

/** Atur stok bahan jadi nilai tertentu. Negatif DITOLAK dengan pesan. */
export function setIngredientStock(state, ingredientId, qty) {
  const ing = ingredientById(state, ingredientId)
  if (!ing) return fail(state, 'Bahan tidak ditemukan.')
  if (Number(qty) < 0) return fail(state, 'Stok tidak boleh minus.')
  const q = nonNeg(qty)
  const ingredients = state.ingredients.map((i) =>
    i.id === ing.id ? { ...i, stock: q } : i,
  )
  return { state: { ...state, ingredients }, error: '' }
}

/** Simpan (tambah/edit) satu bahan. Angka negatif DITOLAK dengan pesan
 *  (stok, batas minimum, harga beli, kelipatan timbang). Satuan kosong →
 *  'unit' (netral, bukan 'gram' preset).
 *  langkahTimbang = kelipatan timbang minimal (default 1). */
export function saveIngredient(state, ing) {
  for (const [key, label] of [['stock', 'Stok'], ['minStock', 'Batas minimum'], ['buyPrice', 'Harga beli'], ['langkahTimbang', 'Kelipatan timbang']]) {
    if (ing[key] !== undefined && ing[key] !== null && ing[key] !== '' && Number(ing[key]) < 0) {
      return fail(state, `${label} tidak boleh minus.`)
    }
  }
  const clean = {
    id: ing.id || uid(),
    name: String(ing.name || '').trim(),
    unit: String(ing.unit || 'unit').trim() || 'unit',
    stock: nonNeg(ing.stock),
    minStock: nonNeg(ing.minStock),
    buyPrice: nonNeg(ing.buyPrice),
    langkahTimbang: Math.max(1, nonNeg(ing.langkahTimbang) || 1),
  }
  if (!clean.name) return fail(state, 'Nama bahan wajib diisi.')
  const exists = state.ingredients.some((i) => i.id === clean.id)
  const ingredients = exists
    ? state.ingredients.map((i) => (i.id === clean.id ? clean : i))
    : [...state.ingredients, clean]
  return { state: { ...state, ingredients }, error: '', ingredient: clean }
}

/** Hapus bahan dari Stok. DITOLAK bila bahan masih dipakai resep produk
 *  mana pun (seperti deleteProduct) — kalau tidak, produksi berikutnya
 *  jalan dengan modal kurang. Batch lama TIDAK berubah — modalnya sudah
 *  di-snapshot di usage tiap batch (lihat calc.batchCost). */
export function deleteIngredient(state, ingredientId) {
  if (!(state.ingredients || []).some((i) => i.id === ingredientId)) {
    return fail(state, 'Bahan tidak ditemukan.')
  }
  const usedBy = (state.products || []).filter((p) =>
    (p.recipe || []).some((r) => r.ingredientId === ingredientId)
    || productPackagings(p).some((pk) => pk.ingredientId === ingredientId),
  )
  if (usedBy.length > 0) {
    return fail(
      state,
      `Bahan ini masih dipakai resep ${usedBy.map((p) => p.name).join(', ')} — hapus dari resep dulu di Pengaturan kalau memang mau menghapus bahannya.`,
    )
  }
  return {
    state: {
      ...state,
      ingredients: state.ingredients.filter((i) => i.id !== ingredientId),
    },
    error: '',
  }
}

/** Beli produk jual-langsung: tambah stok produk; kalau ada uang,
 *  perbarui harga beli per satuan produk itu. Hanya untuk produk
 *  TANPA resep — produk ber-resep dibeli bahannya, bukan produknya. */
export function buyProduct(state, productId, qtyInUnit, money = null) {
  const p = productById(state, productId)
  if (!p) return fail(state, 'Produk tidak ditemukan.')
  if (!isResaleProduct(p)) {
    return fail(state, `${p.name} punya resep — beli bahannya di Stok, bukan produknya.`)
  }
  if (Number(qtyInUnit) < 0) return fail(state, 'Jumlah beli tidak boleh minus.')
  if (money !== null && money !== undefined && Number(money) < 0) {
    return fail(state, 'Total uang tidak boleh minus.')
  }
  const qty = nonNeg(qtyInUnit)
  if (qty <= 0) return fail(state, 'Jumlah beli harus lebih dari 0.')
  const total = money === null ? null : nonNeg(money)
  const newPrice =
    total !== null && total > 0
      ? Math.round((total / qty) * 100) / 100
      : Number(p.buyPrice) || 0
  const products = state.products.map((x) =>
    x.id === p.id ? { ...x, stock: (Number(x.stock) || 0) + qty, buyPrice: newPrice } : x,
  )
  return { state: { ...state, products }, error: '', newPrice }
}

/** Simpan (tambah/edit) satu produk. Angka negatif DITOLAK dengan pesan
 *  (harga, hasil per resep, takaran resep, stok/harga beli produk
 *  jual-langsung). Satuan kosong → 'unit' (netral, bukan 'cup' preset).
 *  Produk TANPA resep = produk jual-langsung: punya `stock` + `buyPrice`
 *  sendiri (lihat isResaleProduct di calc.js).
 *  Baris resep dipertahankan lengkap: { ingredientId, qty, mode,
 *  langkahTimbang? } — mode 'perBatch' (qty per batch) atau 'perUnit'
 *  (qty per unit jual); langkahTimbang per baris mengalahkan milik bahan. */
export function saveProduct(state, p) {
  for (const [key, label] of [['price', 'Harga jual'], ['batchSize', 'Hasil per resep'], ['stock', 'Stok produk'], ['buyPrice', 'Harga beli produk']]) {
    if (p[key] !== undefined && p[key] !== null && p[key] !== '' && Number(p[key]) < 0) {
      return fail(state, `${label} tidak boleh minus.`)
    }
  }
  for (const r of p.recipe || []) {
    if (Number(r.qty) < 0) return fail(state, 'Takaran resep tidak boleh minus.')
  }
  // B4: ambang margin per produk (1–100%); bila diisi di luar itu → tolak.
  for (const [key, label] of [['warnHppPct', 'Ambang waspada HPP'], ['critHppPct', 'Ambang kritis HPP']]) {
    const v = p[key]
    if (v !== undefined && v !== null && v !== '' && !(Number(v) > 0 && Number(v) <= 100)) {
      return fail(state, `${label} harus 1–100 (%). Kosongkan bila ingin pakai default 70%/80%.`)
    }
  }
  const clean = {
    id: p.id || uid(),
    name: String(p.name || '').trim(),
    unit: String(p.unit || 'unit').trim() || 'unit',
    price: Math.max(1, nonNeg(p.price) || 1),
    batchSize: Math.max(1, Math.round(nonNeg(p.batchSize)) || 1),
    technique: String(p.technique || ''),
    stock: nonNeg(p.stock),
    buyPrice: nonNeg(p.buyPrice),
    // W3: toggle potong stok saat jualan (default MATI = perilaku lama).
    potongStokSaatJualan: p.potongStokSaatJualan === true,
    // B4: ambang margin per produk; null = pakai default global 70%/80%.
    warnHppPct: p.warnHppPct === undefined || p.warnHppPct === null || p.warnHppPct === '' ? null : Number(p.warnHppPct),
    critHppPct: p.critHppPct === undefined || p.critHppPct === null || p.critHppPct === '' ? null : Number(p.critHppPct),
    packagings: productPackagings(p).map((pk) => ({
      id: pk.id, name: String(pk.name || pk.id), price: Math.max(1, nonNeg(pk.price) || 1),
      ingredientId: pk.ingredientId || null,
    })),
    recipe: (p.recipe || [])
      .filter((r) => r.qty > 0)
      .map((r) => {
        const row = {
          ingredientId: r.ingredientId,
          qty: nonNeg(r.qty),
          mode: r.mode === 'perUnit' ? 'perUnit' : 'perBatch',
        }
        const step = Number(r.langkahTimbang)
        if (Number.isFinite(step) && step > 1) row.langkahTimbang = step
        return row
      }),
  }
  if (!clean.name) return fail(state, 'Nama produk wajib diisi.')
  const exists = state.products.some((x) => x.id === clean.id)
  const products = exists
    ? state.products.map((x) => (x.id === clean.id ? clean : x))
    : [...state.products, clean]
  return { state: { ...state, products }, error: '', product: clean }
}

/** Hapus satu produk. DITOLAK bila produk sudah punya batch/penjualan —
 *  riwayat jualan merujuk produk itu, jadi hapus batch-nya dulu di Laba
 *  kalau memang mau menghapus produk ini. Tanpa batch, dihapus bersih. */
export function deleteProduct(state, productId) {
  if (!(state.products || []).some((p) => p.id === productId)) {
    return fail(state, 'Produk tidak ditemukan.')
  }
  if ((state.batches || []).some((b) => b.productId === productId)) {
    return fail(
      state,
      'Produk ini sudah punya batch/penjualan — hapus batch-nya dulu di Laba kalau memang mau menghapus produk ini.',
    )
  }
  return {
    state: { ...state, products: state.products.filter((p) => p.id !== productId) },
    error: '',
  }
}

/** Simpan profil usaha { name, tagline, waDisplay, waIntl }.
 *  Disimpan di state.business — dipakai Beranda + struk.
 *  waIntl dinormalisasi ke digit internasional (awalan 0 → 62). */
export function saveBusiness(state, profile) {
  const name = String(profile?.name || '').trim()
  if (!name) return fail(state, 'Nama usaha wajib diisi.')
  const waDisplay = String(profile?.waDisplay || profile?.wa || '').trim()
  let waIntl = String(profile?.waIntl || '').replace(/\D/g, '')
  if (!waIntl && waDisplay) waIntl = waDisplay.replace(/\D/g, '')
  if (waIntl.startsWith('0')) waIntl = `62${waIntl.slice(1)}`
  const clean = {
    name,
    tagline: String(profile?.tagline || '').trim(),
    waDisplay,
    waIntl,
    // B3: template struk ('' = bawaan). W7: buka WA otomatis setelah
    // jualan (default true; false hanya bila pengguna mematikannya).
    receiptTemplate: String(profile?.receiptTemplate ?? ''),
    autoWaAfterSale: profile?.autoWaAfterSale === undefined ? true : profile?.autoWaAfterSale === true,
    danaNumber: String(profile?.danaNumber || '').trim(),
  }
  return { state: { ...state, business: clean }, error: '', business: clean, profile: clean }
}
/** Alias: profil usaha = business. */
export const saveProfile = saveBusiness
