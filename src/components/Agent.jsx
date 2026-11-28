// ── JualanKu — Tab Agen: chat pencatatan (parser deterministik offline) ──
// LLM Live hanya dipakai kalau parser tidak paham DAN bos sudah menempel
// key di Pengaturan. Key tidak pernah tampil di sini.
import { useEffect, useRef, useState } from 'react'
import { uid } from '../lib/calc.js'
import { EXAMPLE_PROMPTS, applyAgentIntent, parseAgentMessage, buildContextSummary } from '../lib/agent.js'
import { askLlm, hasLlmKey, loadLlmSettings } from '../lib/llm.js'
import { Btn, Card, Skeleton } from './ui.jsx'

function pushChat(state, msg) {
  return { ...state, chat: [...(state.chat || []), msg].slice(-100) }
}

export default function Agent({ state, onSave, go }) {
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false) // menunggu jawaban AI Live
  const [llmError, setLlmError] = useState('') // pesan error AI Live
  const [lastQuestion, setLastQuestion] = useState('')
  const [llm, setLlm] = useState(() => loadLlmSettings())
  const bottomRef = useRef(null)

  const messages = state.chat || []
  const lastAgent = [...messages].reverse().find((m) => m.role === 'agent')

  useEffect(() => { setLlm(loadLlmSettings()) }, [state.chat?.length])
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, busy])

  function addAgentReply(workingState, reply, extra = {}) {
    const next = pushChat(workingState, { id: uid(), role: 'agent', text: reply, ts: Date.now(), ...extra })
    onSave(next)
    return next
  }

  async function askLlmFallback(question, workingState) {
    setBusy(true)
    setLlmError('')
    try {
      const answer = await askLlm(question, buildContextSummary(workingState), loadLlmSettings())
      addAgentReply(workingState, answer)
    } catch (e) {
      setLlmError(e.message || 'AI Live gagal menjawab.')
      setLastQuestion(question)
      addAgentReply(workingState, 'AI Live gagal menjawab — parser offline-ku juga belum paham kalimat ini. Coba contoh: "Jual 4 cup" atau "Laba hari ini berapa?"', { error: true })
    } finally {
      setBusy(false)
    }
  }

  function send(text) {
    const trimmed = (text || '').trim()
    if (!trimmed || busy) return
    setInput('')
    setLlmError('')
    const userMsg = { id: uid(), role: 'user', text: trimmed, ts: Date.now() }
    const working = pushChat(state, userMsg)
    const intent = parseAgentMessage(trimmed, working, lastAgent?.isClarify === true)
    const result = applyAgentIntent(working, intent)
    const next = pushChat(result.state, { id: uid(), role: 'agent', text: result.reply, ts: Date.now(), isClarify: !!result.isClarify })
    onSave(next)
    if (result.needsLlm && hasLlmKey(loadLlmSettings())) {
      askLlmFallback(trimmed, next)
    }
  }

  function retryLlm() {
    if (!lastQuestion) return
    setLlmError('')
    // Jawaban AI sebelumnya sudah tercatat; kirim ulang pertanyaannya.
    askLlmFallback(lastQuestion, state)
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Agen — catat lewat chat</h1>
      <p className="text-sm text-ink-soft">
        {hasLlmKey(llm)
          ? `AI Live aktif (${llm.provider === 'gemini' ? 'Gemini' : 'OpenRouter'}) — kalau aku tidak paham, aku tanya AI. Tanpa internet, catatanku tetap jalan offline.`
          : 'Jalan offline — tanpa internet tetap bisa mencatat. Kalau mau jawaban AI yang lebih luwes, tempel key gratis di Pengaturan → Mode AI Live.'}
      </p>

      {messages.length === 0 ? (
        <Card>
          <p className="font-semibold">Belum ada percakapan</p>
          <p className="mt-1 text-sm text-ink-soft">
            Di sini kamu bisa mencatat jualan, belanja, dan produksi cukup dengan mengetik — seperti chat biasa.
            Nanti percakapanmu muncul di sini, dan catatanmu langsung masuk ke Beranda, Jualan, Stok, dan Laba.
          </p>
          <p className="mt-3 text-sm font-medium">Coba ketuk salah satu contoh di bawah:</p>
        </Card>
      ) : (
        <div className="space-y-3" aria-live="polite">
          {messages.map((m) => (
            <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                m.role === 'user'
                  ? 'bg-primary text-white'
                  : m.error
                    ? 'bg-danger-soft text-ink ring-1 ring-danger-soft'
                    : 'bg-surface text-ink ring-1 ring-border'
              }`}>
                {m.text}
              </div>
            </div>
          ))}
          {busy && (
            <div className="flex justify-start">
              <div className="w-3/4 space-y-2 rounded-2xl bg-surface p-4 ring-1 ring-border">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-2/3" />
                <p className="text-xs text-ink-soft">AI Live sedang menjawab…</p>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      )}

      {llmError && (
        <div className="rounded-2xl bg-danger-soft p-4 ring-1 ring-danger-soft">
          <p className="font-semibold text-money-bad">AI Live gagal menjawab</p>
          <p className="mt-1 text-sm text-ink">{llmError} Periksa key di Pengaturan → Mode AI Live, atau coba lagi — catatan offline tetap jalan.</p>
          <button onClick={retryLlm} className="mt-3 min-h-12 rounded-xl bg-danger px-4 py-2.5 text-sm font-semibold text-white">
            Coba lagi
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {EXAMPLE_PROMPTS.map((ex) => (
          <button key={ex} onClick={() => send(ex)} disabled={busy}
            className="min-h-12 rounded-full bg-surface px-4 py-2.5 text-sm font-medium text-ink ring-1 ring-border disabled:opacity-50">
            {ex}
          </button>
        ))}
      </div>

      <div className="flex gap-2">
        <input
          className="min-h-14 w-full rounded-xl border border-border bg-surface px-4 py-3 text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-[rgba(232,137,12,0.25)]"
          value={input}
          placeholder="Ketik di sini, contoh: Jual 4 cup"
          aria-label="Pesan untuk Agen"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') send(input) }}
          disabled={busy}
        />
        <button onClick={() => send(input)} disabled={busy || !input.trim()}
          className="min-h-14 shrink-0 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">
          Kirim
        </button>
      </div>

      <div className="flex items-center justify-between gap-2">
        <button onClick={() => go('pengaturan')} className="min-h-12 px-1 text-sm font-semibold text-primary underline">
          Atur Mode AI Live di Pengaturan →
        </button>
        {messages.length > 0 && (
          <Btn variant="ghost" onClick={() => {
            if (!window.confirm('Hapus semua percakapan dengan Agen? Data jualan tidak ikut terhapus.')) return
            onSave({ ...state, chat: [] })
          }}>
            Hapus percakapan
          </Btn>
        )}
      </div>
    </div>
  )
}
