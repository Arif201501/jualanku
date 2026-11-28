// ── JualanKu v2 — Lapis B: Model AI on-device (EKSPERIMEN BERPAGAR) ───
// Arsitektur Agen 3 lapis:
//   (a) Parser deterministik offline — LAPIS DASAR, selalu jalan.
//   (b) Model AI on-device — SLOT INI (eksperimen opt-in, berpagar).
//   (c) LLM Live cloud — lapis atas, opsional, BYO key (llm.js).
//
// ── VONIS EVALUATOR — REVISI 28 Nov 2026 22:40 WIB ───────────────────
// (research/model-offline.md, bagian REVISI — MENGGANTIKAN asumsi lama
// "HP murah RAM 2–4 GB" untuk HP bos. Vonis lama §8 dokumen itu hanya
// berlaku untuk segmen HP murah secara umum, bukan HP bos.)
// HP bos PASTI: Infinix NOTE 50 Pro (X6855), Helio G100 Ultimate,
// Mali-G57 MC2, RAM 8 GB fisik (+5 GB extended = RAM virtual, TIDAK
// dihitung untuk inference), Android 16, sisa penyimpanan ~167 GB.
// Vonis baru: LAYAK DICOBA sebagai fitur utama tab Agen — model default
// Qwen2.5-0.5B-Instruct via WebLLM (unduh ~360 MB, VRAM 945 MB, butuh
// ~2,5–3 GB bebas dari ~4–5 GB yang tersedia; estimasi decode
// ~15–25 tok/dtk). Qwen2.5-1.5B = eksperimen/upgrade (VRAM 1,6 GB,
// kecepatan borderline ~6–12 tok/dtk). SmolLM2-360M = cadangan paling
// ringan (VRAM 376 MB) bila Qwen 0,5B gagal di tes nyata.
// JUJUR: tidak ada model yang diunduh dan tidak ada uji di HP nyata —
// status slot tetap "belum teruji di HP nyata". Label UI sampai lolos
// tes: "Agen AI Offline (Eksperimen)". Kriteria lolos (R.7): T4 ≥10
// tok/dtk dan TTFT <3 detik; T5 0 crash dalam 10 pertanyaan; T6 ≥8/10
// jawaban Bahasa Indonesia benar; T7 0 halusinasi angka.
//
// KEPUTUSAN ARSITEKTUR (mengikat):
//   1. Default v2 TETAP parser + template pintar. Angka (stok, laba,
//      harga) SELALU dari parser/store, BUKAN dari model.
//   2. Model default eksperimen: Qwen2.5-0.5B-Instruct-q4f16_1-MLC.
//      Upgrade eksperimen: Qwen2.5-1.5B-Instruct-q4f16_1-MLC (hanya
//      bila 0,5B lolos tes di HP bos DAN 1,5B lolos T4 di HP yang sama).
//      Cadangan paling ringan: SmolLM2-360M-Instruct-q4f16_1-MLC.
//      DIGUGURKAN: Phi-3-mini (VRAM 3,6 GB), Gemma-2-2B (RAM ketat +
//      kecepatan kemungkinan <10 tok/dtk). Llama-3.2-1B dan SmolLM2-1.7B
//      hanya eksperimen peringkat bawah (kalah di Bahasa Indonesia).
//   3. Opsi model HANYA muncul bila HP lolos pagar kemampuan:
//      WebGPU requestAdapter() berhasil + adapter punya shader-f16 +
//      deviceMemory >= 4 (HP bos diharapkan melaporkan 8). Bila tidak
//      lolos, opsi DISEMBUNYIKAN — jangan tawarkan sesuatu yang tidak
//      bisa jalan. Jangan fallback diam-diam ke WASM.
//   4. Bila diaktifkan: WebLLM, lazy-load (jangan di-bundle), jalan di
//      Web Worker, unduhan pertama hanya via WiFi dengan progres jelas.
//      Bila model tidak ada / belum diunduh / gagal → Agen diam-diam
//      kembali ke parser, tanpa error ke pengguna.
//   5. JANGAN klaim "model offline jalan" sebelum tes mode pesawat
//      (T1–T10 + 10 prompt Bahasa Indonesia) lolos di HP bos yang
//      sebenarnya (Infinix NOTE 50 Pro) — bukan di VM atau PC.
//
// STATUS v2: slot + pagar kemampuan SIAP (kode di bawah). Integrasi
// penuh (unduh model, worker, UI unduh) adalah tahap lanjutan setelah
// v2 selesai — TIDAK menghalangi rilis v2. Package @mlc-ai/web-llm
// SENGAJA belum dipasang (zero-dependency dipertahankan); dynamic
// import di bawah gagal dengan jujur bila package belum ada.

/** Status slot model lokal. */
export const LOCAL_MODEL_STATUS = 'experiment-gated'

/**
 * Kandidat model offline — urutan = prioritas (REVISI 28 Nov 22:40 WIB).
 * Default: Qwen2.5-0.5B (satu-satunya keluarga dengan dukungan Bahasa
 * Indonesia resmi; suhu rendah 0,3 + angka dari parser). Angka dari
 * research/model-offline.md (sumber: webllm.mlc.ai/models, dev.to).
 */
export const LOCAL_MODEL_CANDIDATES = [
  {
    id: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC',
    label: 'Qwen2.5-0.5B (default, eksperimen)',
    downloadMB: 360,
    vramMB: 945,
    minRamGB: 4,
    note: 'Model default fitur utama (layak dicoba di HP bos 8 GB). Keluarga Qwen2.5 mendukung Bahasa Indonesia, tapi kualitas 0,5B belum teruji — angka tetap dari parser, suhu 0,3.',
  },
  {
    id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
    label: 'Qwen2.5-1.5B (eksperimen, opsi upgrade)',
    downloadMB: 1050,
    vramMB: 1600,
    minRamGB: 4,
    note: 'Hanya bila 0,5B lolos tes di HP bos DAN 1,5B lolos T4 di HP yang sama. VRAM 1,6 GB (ketat) + estimasi decode ~6–12 tok/dtk (borderline ambang 10 tok/dtk).',
  },
  {
    id: 'SmolLM2-360M-Instruct-q4f16_1-MLC',
    label: 'SmolLM2-360M (cadangan paling ringan)',
    downloadMB: 273,
    vramMB: 376,
    minRamGB: 4,
    note: 'Cadangan bila Qwen 0,5B gagal di tes nyata (mis. WebLLM device-lost / VRAM). Paling ringan dan tercepat, tapi tidak ada bukti Bahasa Indonesia — tetap eksperimen.',
  },
]

/** Model yang DIGUGURKAN vonis evaluator — jangan pernah ditawarkan. */
export const REJECTED_MODELS = [
  'gemma-2-2b-it-q4f16_1-MLC',
  'Phi-3-mini-4k-instruct-q4f16_1-MLC',
]

/** Eksperimen peringkat bawah — hanya bila semua kandidat di atas gagal. */
export const LOWER_PRIORITY_EXPERIMENTS = [
  'Llama-3.2-1B-Instruct-q4f16_1-MLC',
  'SmolLM2-1.7B-Instruct-q4f16_1-MLC',
]

/** Syarat yang WAJIB dipenuhi implementasi model lokal. */
export const LOCAL_MODEL_REQUIREMENTS = [
  'Diunduh sekali saat ada WiFi; setelah itu jalan penuh tanpa internet.',
  'Lazy-load: kode model TIDAK ikut bundle awal (dynamic import saat diaktifkan). Bundle awal PWA tidak bertambah >50 KB.',
  'Jalan di Web Worker (CreateWebWorkerMLCEngine) supaya generasi tidak membekukan UI kasir.',
  'Tidak pernah memblokir parser — kalau model gagal dimuat, Agen tetap jalan dengan parser + template.',
  'Tidak ada API key / kredensial di repo atau bundle.',
  'Jawaban model TIDAK BOLEH mengarang angka — angka stok/laba selalu dari store lokal (lihat verifyNumbersAgainstParser).',
  'Diuji dengan internet benar-benar dimatikan (mode pesawat) sebelum diklaim "offline" — prosedur T1–T10.',
]

/** System prompt pembatas peran model (anti-halusinasi angka). */
export const LOCAL_MODEL_SYSTEM_PROMPT =
  'Kamu asisten toko. Jawab singkat Bahasa Indonesia. ' +
  'JANGAN menghitung dan JANGAN menyebut angka yang tidak ada di DATA berikut. ' +
  'Bila tidak tahu, katakan tidak tahu.'

/** Prompt tes Bahasa Indonesia (T2/T4/T6/T7) — dari research/model-offline.md §10.4. */
export const OFFLINE_TEST_PROMPTS_ID = [
  'Berapa cup terjual hari ini?',
  'Omzet hari ini berapa?',
  'Varian apa yang paling laris hari ini?',
  'Untung hari ini berapa?',
  'Bandingkan dengan kemarin.',
  'Jam berapa paling ramai?',
  'Besok sebaiknya masak berapa cup?',
  'Minggu ini total omzet berapa?',
  'Apakah varian jahe lebih laku dari original?',
  'Buatkan kalimat promosi singkat untuk hari ini.',
]

// ── Pagar kemampuan (Langkah 0 rencana integrasi) ─────────────────────
/**
 * Deteksi kemampuan perangkat untuk model offline.
 * @returns {Promise<{ supported: boolean, eligible: boolean, reason: string, webgpu: boolean, shaderF16: boolean, ramGB: number|null, androidVersion: number|null, modelId: string|null }>}
 *   supported — WebGPU adapter berhasil dibuat.
 *   eligible — boleh menampilkan opsi eksperimen (adapter OK + shader-f16
 *     + RAM ≥4 GB; HP bos Infinix NOTE 50 Pro diharapkan melaporkan 8).
 *     RAM tidak terbaca tapi adapter ada → "coba dengan risiko", tetap
 *     hanya Qwen2.5-0.5B (default).
 */
export async function detectOfflineAICapability() {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : ''
  const androidMatch = ua.match(/Android\s(\d+)/)
  const androidVersion = androidMatch ? Number(androidMatch[1]) : null
  const ramGB =
    typeof navigator !== 'undefined' && typeof navigator.deviceMemory === 'number'
      ? navigator.deviceMemory
      : null

  let webgpu = false
  let shaderF16 = false
  try {
    if (typeof navigator !== 'undefined' && navigator.gpu) {
      const adapter = await navigator.gpu.requestAdapter()
      webgpu = Boolean(adapter)
      if (adapter) {
        try {
          shaderF16 = adapter.features.has('shader-f16')
        } catch {
          shaderF16 = false
        }
      }
    }
  } catch {
    webgpu = false
  }

  if (!webgpu) {
    return {
      supported: false, eligible: false, webgpu: false, shaderF16: false, ramGB, androidVersion,
      modelId: null,
      reason:
        'HP ini belum mendukung Agen AI offline (WebGPU tidak tersedia — butuh Android 12+ dan GPU yang didukung Chrome). Agen tetap jalan penuh dengan parser offline.',
    }
  }
  if (!shaderF16) {
    return {
      supported: true, eligible: false, webgpu: true, shaderF16: false, ramGB, androidVersion,
      modelId: null,
      reason:
        'WebGPU tersedia tapi GPU ini tidak mendukung shader-f16 yang dibutuhkan model q4f16 — varian q4f32 butuh VRAM lebih besar. Agen tetap jalan penuh dengan parser offline.',
    }
  }
  if (ramGB !== null && ramGB < 4) {
    return {
      supported: true, eligible: false, webgpu: true, shaderF16: true, ramGB, androidVersion,
      modelId: null,
      reason: `RAM perangkat ±${ramGB} GB — terlalu kecil untuk model offline (butuh ≥4 GB). Agen tetap jalan penuh dengan parser offline.`,
    }
  }
  const modelId = 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC'
  return {
    supported: true,
    eligible: true,
    webgpu: true,
    shaderF16: true,
    ramGB,
    androidVersion,
    modelId,
    reason:
      ramGB === null
        ? 'WebGPU tersedia, RAM tidak terbaca — eksperimen Qwen2.5-0.5B bisa dicoba dengan risiko (unduhan ~360 MB, hanya via WiFi).'
        : `Perangkat lolos pagar kemampuan (WebGPU + shader-f16 tersedia, RAM ±${ramGB} GB). Eksperimen Qwen2.5-0.5B (~360 MB) bisa dicoba — tetap opt-in, bukan bawaan.`,
  }
}

export function getLocalModelStatus() {
  return {
    available: false,
    status: LOCAL_MODEL_STATUS,
    label: 'Agen AI Offline (Eksperimen)',
    detail:
      'Vonis evaluator REVISI 28 Nov 2026 22:40 WIB (HP bos: Infinix NOTE 50 Pro, 8 GB, Android 16): ' +
      'LAYAK DICOBA sebagai fitur utama dengan model default Qwen2.5-0.5B-Instruct via WebLLM (~360 MB, VRAM 945 MB). ' +
      'Qwen2.5-1.5B hanya opsi upgrade eksperimen; SmolLM2-360M cadangan paling ringan. ' +
      'BELUM TERUJI di HP nyata — slot ini belum terbukti jalan; kriteria lolos tes mode pesawat: ' +
      'T4 ≥10 tok/dtk dan TTFT <3 detik, T5 0 crash dalam 10 pertanyaan, T6 ≥8/10 jawaban Bahasa Indonesia benar, T7 0 halusinasi angka. ' +
      'Agen tetap jalan penuh dengan parser deterministik + template pintar — tanpa internet, tanpa biaya.',
  }
}

export function isLocalModelReady() {
  return false // Belum ada model yang terunduh/diaktifkan di v2.
}

/**
 * Anti-halusinasi angka: periksa angka-angka dalam jawaban model terhadap
 * angka yang diizinkan (hasil parser/store). Angka yang tidak ada di daftar
 * yang diizinkan DIHAPUS beserta kalimatnya — kegagalan paling berbahaya
 * untuk kasir adalah angka karangan.
 * @param {string} text — jawaban mentah model
 * @param {Array<number|string>} allowedNumbers — angka dari parser/store
 * @returns {{ text: string, removed: number }} teks bersih + jumlah kalimat yang dibuang
 */
export function verifyNumbersAgainstParser(text, allowedNumbers) {
  const allowed = new Set(
    (allowedNumbers || []).map((n) => String(n).replace(/[.,]/g, (m) => (m === ',' ? '.' : ''))),
  )
  const sentences = String(text || '').split(/(?<=[.!?])\s+/)
  let removed = 0
  const kept = sentences.filter((s) => {
    const nums = s.match(/\d[\d.,]*/g) || []
    const bad = nums.some((n) => !allowed.has(n.replace(/[.,]/g, (m) => (m === ',' ? '.' : ''))))
    if (bad) {
      removed++
      return false
    }
    return true
  })
  return { text: kept.join(' ').trim(), removed }
}

// ── Slot loader (tahap lanjutan — BELUM ADA di v2) ────────────────────
// Package @mlc-ai/web-llm SENGAJA belum dipasang (zero-dependency) dan
// TIDAK BOLEH di-import di file ini — dynamic import ke package yang
// belum terpasang membuat `vite build` GAGAL (terbukti 28 Nov 2026).
// Saat tahap integrasi penuh tiba (setelah v2 + tes mode pesawat lolos):
//   1) npm install @mlc-ai/web-llm
//   2) tambahkan di sini: const { CreateMLCEngine } = await import('@mlc-ai/web-llm')
//      (lazy — di dalam handler "Aktifkan Agen AI", BUKAN import atas file)
//   3) jalankan engine di Web Worker (CreateWebWorkerMLCEngine).
// Sampai saat itu, askLocalModel() di bawah adalah satu-satunya jalur
// model — dan ia mengembalikan "belum tersedia" dengan jujur.

/**
 * Tanya ke model lokal. SLOT — belum aktif di v2.
 * @returns {Promise<{ ok: boolean, text?: string, reason?: string }>}
 */
export async function askLocalModel(/* question, contextSummary, allowedNumbers */) {
  return {
    ok: false,
    reason:
      'Model AI offline (eksperimen) belum diaktifkan di perangkat ini. ' +
      'Untuk sekarang aku jawab dengan parser + data toko (offline, tanpa biaya).',
  }
}
