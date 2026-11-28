// ── JualanKu v2 — Mode LLM Live (OPSIONAL, BYO key) ───────────────────
// Lapis C arsitektur Agen. Pengguna memasukkan API key-nya SENDIRI di
// Pengaturan. Key hanya disimpan di localStorage perangkat pengguna —
// TIDAK PERNAH di-hardcode di repo/bundle, tidak ada key default/bawaan.
// Tanpa key, Agen jalan penuh dengan parser deterministik + template.
// Pola diadaptasi dari WarungKu AI (src/lib/llm.js).
//
// Validasi angka (R-H): jawaban LLM dilewatkan
// verifyNumbersAgainstParser() terhadap angka-angka di ringkasan toko
// (konteks). Kalimat berisi angka yang tidak ada di data toko DIHAPUS;
// bila ada yang dihapus, jawaban diberi label "jawaban AI — cek angka"
// dan angka parser yang diutamakan — "tidak mengarang" bukan cuma janji
// prompt, tapi diperiksa kode.

import { verifyNumbersAgainstParser } from './model.js'

export const LLM_PROVIDERS = {
  openrouter: {
    label: 'OpenRouter (gratis — Ernie)',
    url: 'https://openrouter.ai/api/v1/chat/completions',
    defaultModel: 'baidu/ernie-4.5-21b-a3b-thinking',
    hint: 'Daftar gratis di openrouter.ai, buat key, lalu tempel di sini. Model Ernie gratis.',
  },
  gemini: {
    label: 'Google Gemini (gratis)',
    url: 'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',
    // Default diperbarui 27 Nov 2026: gemini-2.0-flash sudah pensiun;
    // gemini-3.8-flash adalah pengganti yang disarankan API (catatan WarungKu AI).
    defaultModel: 'gemini-3.8-flash',
    hint: 'Buat key gratis di Google AI Studio (aistudio.google.com), lalu tempel di sini.',
  },
}

const KEY_STORAGE = 'jualanku.v2.llm'

export function loadLlmSettings() {
  try {
    const raw = localStorage.getItem(KEY_STORAGE)
    if (!raw) return { provider: 'openrouter', model: '', apiKey: '' }
    const parsed = JSON.parse(raw)
    return {
      provider: parsed.provider || 'openrouter',
      model: parsed.model || '',
      apiKey: parsed.apiKey || '',
    }
  } catch {
    return { provider: 'openrouter', model: '', apiKey: '' }
  }
}

export function saveLlmSettings(s) {
  localStorage.setItem(
    KEY_STORAGE,
    JSON.stringify({
      provider: s.provider || 'openrouter',
      model: (s.model || '').trim(),
      apiKey: (s.apiKey || '').trim(),
    }),
  )
}

export function clearLlmSettings() {
  localStorage.removeItem(KEY_STORAGE)
}

export function isLlmConfigured() {
  return Boolean(loadLlmSettings().apiKey)
}

/**
 * Tanya LLM dengan konteks ringkasan toko (angka nyata dari engine).
 * Melempar Error dengan pesan ramah kalau gagal.
 * @param {Array<number|string>} [allowedNumbers] — angka yang boleh
 *   disebut (bila tidak diisi, diambil dari angka di contextSummary).
 *   Jawaban yang menyebut angka lain dibersihkan + diberi label
 *   "jawaban AI — cek angka".
 */
export async function askLlm(question, contextSummary, settings, allowedNumbers = null) {
  const provider = LLM_PROVIDERS[settings.provider]
  if (!provider) throw new Error('Provider tidak dikenal.')
  if (!settings.apiKey) throw new Error('API key belum diisi. Isi dulu di Pengaturan → Mode AI Live.')
  const model = (settings.model || '').trim() || provider.defaultModel

  const system = [
    'Kamu adalah asisten toko Indonesia. Jawab dengan Bahasa Indonesia santai, singkat, dan praktis.',
    'Pemilik toko bukan akuntan — hindari istilah rumit. Beri saran yang bisa langsung dilakukan hari ini.',
    'Jangan mengarang angka. Pakai hanya angka dari ringkasan di bawah. Kalau tidak tahu, bilang tidak tahu.',
    '',
    'Ringkasan toko:',
    contextSummary,
  ].join('\n')

  if (settings.provider === 'gemini') {
    const url = provider.url.replace('{model}', encodeURIComponent(model))
    const res = await fetch(`${url}?key=${encodeURIComponent(settings.apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `${system}\n\nPertanyaan pemilik toko: ${question}` }] }],
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data?.error?.message || `Gemini error HTTP ${res.status}`)
    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || ''
    if (!text) throw new Error('Gemini tidak mengembalikan jawaban.')
    return verifyLlmAnswer(text, contextSummary, allowedNumbers)
  }

  // OpenRouter (OpenAI-compatible)
  const res = await fetch(provider.url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: question },
      ],
    }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.error?.message || `OpenRouter error HTTP ${res.status}`)
  const text = data?.choices?.[0]?.message?.content || ''
  if (!text) throw new Error('Model tidak mengembalikan jawaban.')
  return verifyLlmAnswer(text, contextSummary, allowedNumbers)
}

/**
 * Validasi angka jawaban LLM terhadap data toko (R-H). Angka yang
 * diizinkan = allowedNumbers bila diisi, kalau tidak, angka-angka yang
 * muncul di ringkasan konteks. Kalimat dengan angka karangan dibuang;
 * bila ada yang dibuang, jawaban diberi label "jawaban AI — cek angka"
 * dan bila tidak ada kalimat yang tersisa, kembalikan ringkasan parser saja.
 */
export function verifyLlmAnswer(text, contextSummary, allowedNumbers = null) {
  const allowed =
    allowedNumbers ||
    (String(contextSummary || '').match(/\d[\d.,]*/g) || []).map((n) =>
      n.replace(/[.,]/g, (m) => (m === ',' ? '.' : '')),
    )
  const { text: clean, removed } = verifyNumbersAgainstParser(text, allowed)
  if (removed === 0) return text
  if (!clean) {
    return (
      'jawaban AI — cek angka: jawaban AI menyebut angka yang tidak ada di data toko, ' +
      'jadi tidak ditampilkan. Angka yang benar dari data toko:\n' +
      String(contextSummary || '')
    )
  }
  return `${clean}\n\n(jawaban AI — cek angka: sebagian kalimat dihapus karena angkanya tidak cocok dengan data toko.)`
}
