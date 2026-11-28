# Agen — JualanKu v2 (milik Builder 2)

Asisten chat toko: parser Bahasa Indonesia deterministik + template pintar
dari data lokal, dengan slot model AI offline (eksperimen) dan LLM Live
cloud (opsional). **Universal**: tidak ada nama produk/bahan/usaha yang
di-hardcode — semua dibaca dari state.

## Arsitektur 3 lapis

| Lapis | File | Status v2 |
|---|---|---|
| (a) Parser deterministik offline — dasar, selalu jalan | `parser.js` + `engine.js` | ✅ Jadi, teruji |
| (b) Model AI on-device (eksperimen, opt-in, berpagar) | `model.js` | 🟡 Slot + pagar kemampuan siap; integrasi penuh tahap lanjutan |
| (c) LLM Live cloud (BYO key) | `llm.js` + `LlmSettings.jsx` | ✅ Jadi; pemasangan ke Pengaturan oleh koordinator |

Angka (stok, laba, harga) **selalu** dari parser/store — **bukan** dari model.
Itu anti-halusinasi angka, dan berlaku untuk lapis (b) maupun (c).

## File

- `src/agent/parser.js` — parser deterministik. `buildCatalog(state)` →
  `{ products, ingredients }`; `parseMessage(text, catalog)` →
  `{ entries, unknowns }`. Entry kinds: `sale`, `purchase`, `produce`,
  `profit_today`, `summary_today`, `profit_week`, `stock`, `stock_low`,
  `stock_all`, `unsold`, `wasteful`, `delete_last_sale`, `help`,
  `greeting`, `clarify` (ambigu — jangan tebak), `unknown`.
  Normalisasi angka: "25 ribu"=25000, "1,5 kg"=1500 g (koma desimal),
  "setengah kilo"=500 g, "1 lusin"=12, kata bilangan ("dua puluh"=20).
  Konversi satuan hanya yang eksak (kg↔gram, liter↔ml, lusin↔pcs);
  beda dimensi (kg→sdm) → `unknown` dengan alasan, bukan tebakan.
- `src/agent/engine.js` — eksekusi + jawaban dari data nyata.
  `handleAgentMessage(state, text)` → `{ state, messages, pending }`;
  `confirmPending(state, pending)` → `{ state, messages }`.
  Perintah tulis (jual/beli/produksi/hapus) dikembalikan sebagai
  `pending` + pratinjau — **tidak** dieksekusi sebelum pengguna mengetuk
  "Ya, simpan" (Keenable aturan 10). Perintah baca dijawab langsung.
  Juga: `dailySummary`, `fullDailySummary`, `stockReminders`,
  `buildContextSummary` (untuk LLM), `buildChips(state)`,
  `batchesPossible`, `batchesFromIngredient`, `currentBatchCost`.
- `src/agent/model.js` — slot model offline. Vonis evaluator REVISI
  28 Nov 2026 22:40 WIB (research/model-offline.md): HP bos PASTI
  Infinix NOTE 50 Pro (8 GB, Android 16) — LAYAK DICOBA sebagai fitur
  utama, model default Qwen2.5-0.5B-Instruct via WebLLM (~360 MB,
  VRAM 945 MB); Qwen2.5-1.5B opsi upgrade eksperimen; SmolLM2-360M
  cadangan paling ringan. Slot tetap "belum teruji di HP nyata"
  (kriteria lolos T4/T6/T7 di model.js).
  `detectOfflineAICapability()` — pagar: WebGPU `requestAdapter()`
  berhasil + `shader-f16` + `deviceMemory` ≥4 GB; bila gagal, opsi model
  DISEMBUNYIKAN. `verifyNumbersAgainstParser()` — buang kalimat model
  yang menyebut angka di luar hasil parser. **JANGAN** import
  `@mlc-ai/web-llm` sebelum package dipasang — `vite build` gagal
  (terbukti 28 Nov 2026). Integrasi penuh: pasang package, lazy-load
  di Web Worker, unduh pertama hanya via WiFi, lalu tes mode pesawat
  T1–T10 + 10 prompt Bahasa Indonesia (§10 research/model-offline.md).
- `src/agent/llm.js` — LLM Live. Provider OpenRouter (bawaan
  `baidu/ernie-4.5-21b-a3b-thinking`) + Gemini (bawaan
  `gemini-3.8-flash`). Key milik pengguna sendiri, hanya di
  `localStorage` (`jualanku.v2.llm`); **tidak ada key default/bawaan**.
  Tanpa key, Agen jalan penuh offline.
- `src/agent/parser.test.js` — `node --test src/agent/parser.test.js`
  (49 tes: paham, universal/es-kopi, ambigu, tidak-paham, angka).
- `src/components/AgenTab.jsx` — tab chat. Default export, props
  `{ state, onSave, go }` (kontrak glob App.jsx — **tidak perlu edit
  App.jsx**). Balon bot amber muda kiri / user abu-abu kanan, chip pil
  (maks 3/baris, dibangun dari state via `buildChips`), input +
  tombol kirim 56 px, kartu ringkasan harian otomatis di atas (live
  dari store), riwayat di `localStorage` (`jualanku.v2.agent`).
- `src/components/LlmSettings.jsx` — section mandiri (input key,
  simpan/hapus, status mode, penjelasan privasi, info model offline).
  **Belum dipasang** — koordinator memasang ke `Settings.jsx` pada
  tahap integrasi akhir (`import LlmSettings from './LlmSettings.jsx'`).

## Store API yang dipakai (fasad `src/lib/store.js` — final)

`recordSale(state, { productId, units, price? })` (FIFO per produk),
`recordPurchase(state, ingredientId, qty, money?)`,
`recordBatch(state, productId, batches)`, `deleteSale`,
`getTodayProfit/Revenue/Units/Cost`, `getReadyUnits(state, productId?)`,
`getLowStock`, `getBusinessProfile`. Hitungan: `src/lib/calc.js`
(`fmtRp`, `fmtStock`, `scaleRecipe`, `last7Days`, `unrecoveredCost`,
`salesOnDate`, `remainingUnits`).

Perhatian resep: baris resep punya `mode` — `'perBatch'` (qty per batch)
atau `'perUnit'` (qty per unit jual, mis. Cup 1 per cup). Engine
menghitung takaran per batch lewat `scaleRecipe()` (bukan `qty` mentah)
supaya pratinjau modal sama dengan yang dieksekusi `recordBatch`.

Perhatian penjualan: `recordSale` adalah PRIMITIF SATU BATCH — menolak
bila jumlah melebihi sisa satu batch (batas disengaja, ditegaskan test).
Untuk lintas batch pakai `recordSaleFifo(state, { productId, units,
price?, total?, date?, bon? })` (atomik: gagal tanpa mencatat bila
total siap jual tidak cukup) — dipakai UI Jualan + engine Agen.
`total` (opsional): total uang yang disebut pengguna, tercatat persis
("Jual 3 cup 10 ribu" → Rp10.000, bukan Rp9.999).

## Tes

```bash
node --test src/agent/parser.test.js   # 49/49 lolos (28 Nov 2026)
npx vite build                         # hijau, 32 modul (28 Nov 2026)
```

Smoke engine (sementara, di /tmp — bukan bagian repo):
`node /tmp/agent-smoke.mjs` — 22 cek (data demo + toko es kopi).

## Yang belum terintegrasi / perlu koordinator

1. `LlmSettings.jsx` belum dipasang ke `Settings.jsx` (tahap integrasi akhir).
2. Model offline: slot saja — JANGAN klaim jalan sebelum tes mode pesawat T1–T10 lolos.
3. `tests/` masih kosong — `package.json` merujuk `tests/agent.test.js`
   (milik Programer 2); test parser hidup di `src/agent/parser.test.js`.
4. Store berubah saat Builder 2 bekerja (refactor universal: `profile`,
   resep `mode`, fasad `store.js`, `recordSale` ber-`productId`) — engine
   sudah disesuaikan dan diverifikasi ulang terhadap API final. Bila
   refactor mengubah bentuk state lagi, titik adaptasi tunggal adalah
   `buildCatalog` (parser.js) + `usagePerBatch` (engine.js).
