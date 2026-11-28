// ── JualanKu — Mode AI Live (OPSIONAL, BYO key) ──
// Pola meniru WarungKu AI (llm.js): pengguna menempel API key-nya SENDIRI
// di Pengaturan. Key hanya tersimpan di localStorage HP pengguna — TIDAK
// PERNAH masuk repo, bundle, atau kode. Tanpa key, chat jalan penuh dengan
// parser deterministik (agent.js). LLM hanya dipakai kalau parser tidak
// paham kalimatnya, dan hanya boleh menjawab dari ringkasan angka nyata.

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
    defaultModel: 'gemini-3.8-flash',
    hint: 'Buat key gratis di Google AI Studio (aistudio.google.com), lalu tempel di sini.',
  },
}

const KEY_STORAGE = 'jualanku.llm'

export function loadLlmSettings() {
  try {
    const raw = localStorage.getItem(KEY_STORAGE)
    if (!raw) return { provider: 'openrouter', model: '', apiKey: '' }
    const parsed = JSON.parse(raw)
    return {
      provider: LLM_PROVIDERS[parsed.provider] ? parsed.provider : 'openrouter',
      model: typeof parsed.model === 'string' ? parsed.model : '',
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
    }
  } catch {
    return { provider: 'openrouter', model: '', apiKey: '' }
  }
}

export function saveLlmSettings(s) {
  localStorage.setItem(KEY_STORAGE, JSON.stringify({
    provider: s.provider,
    model: s.model || '',
    apiKey: s.apiKey || '',
  }))
}

export function clearLlmSettings() {
  localStorage.removeItem(KEY_STORAGE)
}

export function hasLlmKey(settings) {
  return Boolean(settings && (settings.apiKey || '').trim())
}

/**
 * Tanya LLM dengan konteks ringkasan jualan. Kembalikan teks jawaban.
 * Melempar Error dengan pesan polos kalau gagal — pemanggil menampilkan
 * pesan itu dan tetap menawarkan contoh kalimat parser.
 */
export async function askLlm(question, contextSummary, settings) {
  const provider = LLM_PROVIDERS[settings.provider]
  if (!provider) throw new Error('Provider tidak dikenal.')
  if (!settings.apiKey) throw new Error('API key belum diisi. Isi dulu di Pengaturan → Mode AI Live.')
  const model = (settings.model || '').trim() || provider.defaultModel

  const system = [
    'Kamu adalah asisten jualan kembang tahu di Indonesia. Jawab dengan Bahasa Indonesia santai, singkat, dan praktis.',
    'Pemilik warung bukan akuntan — hindari istilah rumit. Satu angka uang sekali: modal, hasil, atau sisa uang — jangan dicampur jadi satu kalimat.',
    'Jangan mengarang angka. Pakai hanya angka dari ringkasan di bawah. Kalau tidak tahu, bilang tidak tahu.',
    'Kalau pertanyaannya soal mencatat (jual/beli/produksi), arahkan ke contoh kalimat yang bisa diketik, mis. "Jual 4 cup".',
    '',
    'Ringkasan jualan:',
    contextSummary,
  ].join('\n')

  if (settings.provider === 'gemini') {
    const url = provider.url.replace('{model}', encodeURIComponent(model))
    const res = await fetch(`${url}?key=${encodeURIComponent(settings.apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `${system}\n\nPertanyaan pemilik warung: ${question}` }] }],
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data?.error?.message || `Gemini error HTTP ${res.status}`)
    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || ''
    if (!text) throw new Error('Gemini tidak mengembalikan jawaban.')
    return text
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
  return text
}
