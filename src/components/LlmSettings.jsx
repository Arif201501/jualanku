// ── JualanKu v2 — Pengaturan Mode AI Live + Model Offline (milik Builder 2)
// Section mandiri untuk dipasang di Pengaturan pada tahap integrasi akhir
// (koordinator yang memasang — JANGAN edit Settings.jsx dari sini).
//   import LlmSettings from './LlmSettings.jsx'
//   …di dalam Settings: <LlmSettings />
//
// Aturan kunci:
//  - Key adalah MILIK PENGGUNA SENDIRI (gratis, OpenRouter/Gemini).
//    Disimpan HANYA di localStorage HP ini — tidak pernah di repo/bundle,
//    tidak ada key default/bawaan.
//  - Tanpa key, Agen tetap jalan penuh offline dengan parser.
//  - Model AI offline (eksperimen) hanya INFO di sini — tidak ada tombol
//    unduh/aktivasi sampai integrasi penuh + tes mode pesawat lolos.

import { useEffect, useState } from 'react'
import { Btn, Card, Field, inputCls } from './ui.jsx'
import {
  LLM_PROVIDERS, clearLlmSettings, loadLlmSettings, saveLlmSettings,
} from '../agent/llm.js'
import { detectOfflineAICapability, getLocalModelStatus } from '../agent/model.js'

export default function LlmSettings() {
  const [settings, setSettings] = useState(() => loadLlmSettings())
  const [savedNote, setSavedNote] = useState('')
  const [cap, setCap] = useState(null)

  useEffect(() => {
    let alive = true
    detectOfflineAICapability().then((r) => {
      if (alive) setCap(r)
    }).catch(() => {})
    return () => { alive = false }
  }, [])

  const provider = LLM_PROVIDERS[settings.provider] || LLM_PROVIDERS.openrouter
  const active = Boolean(settings.apiKey)
  const modelStatus = getLocalModelStatus()

  function save() {
    saveLlmSettings(settings)
    setSavedNote('Tersimpan di HP ini.')
  }

  function removeKey() {
    clearLlmSettings()
    setSettings({ provider: 'openrouter', model: '', apiKey: '' })
    setSavedNote('Key dihapus dari HP ini.')
  }

  return (
    <div className="space-y-4">
      <Card>
        <p className="text-base font-bold">Mode AI Live (opsional)</p>
        <p className="mt-1 text-sm text-ink-soft">
          Untuk pertanyaan bebas di luar pola parser ("Gimana naikin omzet?").
          Pencatatan, laba, dan stok tetap dihitung parser offline — AI Live hanya merangkai jawaban.
        </p>

        <div className="mt-3 space-y-3">
          <Field label="Provider">
            <select
              className={inputCls}
              value={settings.provider}
              onChange={(e) => setSettings((s) => ({ ...s, provider: e.target.value }))}
            >
              {Object.entries(LLM_PROVIDERS).map(([id, p]) => (
                <option key={id} value={id}>{p.label}</option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-ink-soft">{provider.hint}</span>
          </Field>

          <Field label="Model (kosongkan = pakai bawaan provider)" hint={`Bawaan: ${provider.defaultModel}`}>
            <input
              className={inputCls}
              value={settings.model}
              onChange={(e) => setSettings((s) => ({ ...s, model: e.target.value }))}
              placeholder={provider.defaultModel}
              autoComplete="off"
            />
          </Field>

          <Field label="API key milikmu sendiri">
            <input
              className={inputCls}
              type="password"
              value={settings.apiKey}
              onChange={(e) => setSettings((s) => ({ ...s, apiKey: e.target.value }))}
              placeholder="Tempel key gratis milikmu di sini"
              autoComplete="off"
            />
            <span className="mt-1 block text-xs text-ink-soft">
              Key hanya tersimpan di HP ini (localStorage). Tidak pernah dikirim ke mana pun
              kecuali provider yang kamu pilih, saat kamu bertanya. Tidak ada key bawaan.
            </span>
          </Field>
        </div>

        <div className="mt-4 flex gap-2">
          <div className="flex-1">
            <Btn onClick={save} disabled={!settings.apiKey.trim()}>Simpan key</Btn>
          </div>
          {active && (
            <Btn variant="danger" onClick={removeKey}>Hapus key</Btn>
          )}
        </div>

        {savedNote && <p className="mt-2 text-sm font-bold text-leaf">{savedNote}</p>}
        <p className="mt-2 text-sm font-bold">
          Status: {active ? `Mode AI Live aktif (${provider.label})` : 'Mode offline (Parser) — Agen jalan tanpa key'}
        </p>
      </Card>

      <Card>
        <p className="text-base font-bold">{modelStatus.label}</p>
        <p className="mt-1 text-sm text-ink-soft">{modelStatus.detail}</p>
        {cap && (
          <p className="mt-2 text-sm font-bold">
            {cap.eligible
              ? `Perangkat ini lolos pagar kemampuan. ${cap.reason}`
              : cap.reason}
          </p>
        )}
        <p className="mt-2 text-xs text-ink-soft">
          Tidak ada tombol unduh di v2 — integrasi penuh menyusul setelah tes mode pesawat (T1–T10) lolos.
          Angka stok/laba tetap dari parser, bukan dari model.
        </p>
      </Card>
    </div>
  )
}
