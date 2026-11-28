// ── JualanKu v2 — Tab Agen (milik Builder 2) ──────────────────────────
// Dibaca App.jsx lewat import.meta.glob — default export, props
// { state, onSave, go }. JANGAN ubah kontrak ini.
// Pola UI (riset): balon chat + chip pil bulat berisi aksi nyata
// (maks 3 per baris), tombol kirim besar (56 px), aksi di zona jempol.
// Asisten ringan dari data lokal: ringkasan harian otomatis + pengingat
// stok tampil di kartu atas (dihitung live dari store, bukan disimpan).
// Perintah tulis dikonfirmasi dulu ("Ya, simpan" / "Batal") — Keenable
// aturan 10: POS ber-AI selalu minta konfirmasi sebelum menyimpan.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Card, inputCls } from './ui.jsx'
import { getBusinessProfile } from '../lib/store.js'
import { buildCatalog, parseMessage } from '../agent/parser.js'
import {
  buildChips, buildContextSummary, confirmPending, dailySummary, fullDailySummary,
  handleAgentMessage, mainProduct,
} from '../agent/engine.js'
import { askLlm, isLlmConfigured, loadLlmSettings } from '../agent/llm.js'
import { detectOfflineAICapability } from '../agent/model.js'

const CHAT_KEY = 'jualanku.v2.agent'
const LLM_ON_KEY = 'jualanku.v2.agent.llmOn'

// Chip contoh dibangun dari produk/bahan di state (universal — bukan hardcode).
// Lihat engine.buildChips(state).

function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function loadChat(state) {
  try {
    const raw = localStorage.getItem(CHAT_KEY)
    if (raw) {
      const arr = JSON.parse(raw)
      if (Array.isArray(arr)) return arr.slice(-100)
    }
  } catch {
    // Riwayat rusak → mulai baru, jangan crash.
  }
  return [
    {
      id: uid(),
      role: 'bot',
      text:
        `Halo! Aku Agen — asisten jualan${getBusinessProfile(state)?.name ? ` ${getBusinessProfile(state).name}` : ''}.\n${dailySummary(state)}\n` +
        'Coba ketik "Laba hari ini berapa?" atau ketuk chip contoh di bawah.',
      source: 'parser',
      ts: Date.now(),
    },
  ]
}

export default function AgenTab({ state, onSave, go }) {
  const [messages, setMessages] = useState(() => loadChat(state))
  const [input, setInput] = useState('')
  const [pending, setPending] = useState(null)
  const [busy, setBusy] = useState(false)
  const [llmOn, setLlmOn] = useState(() => {
    try {
      return localStorage.getItem(LLM_ON_KEY) === '1'
    } catch {
      return false
    }
  })
  const [cap, setCap] = useState(null)
  const endRef = useRef(null)

  const llmReady = isLlmConfigured()

  // Pagar kemampuan model offline — dicek sekali; opsi model hanya
  // ditampilkan bila perangkat lolos (vonis evaluator).
  useEffect(() => {
    let alive = true
    detectOfflineAICapability().then((r) => {
      if (alive) setCap(r)
    }).catch(() => {})
    return () => { alive = false }
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_KEY, JSON.stringify(messages.slice(-100)))
    } catch {
      // Penyimpanan penuh / privat — chat tetap jalan di memori.
    }
  }, [messages])

  // ── Geser awal supaya tombol "Hapus riwayat chat" terlihat ──────────
  // Efek lama (scrollIntoView endRef, block:'end') TIDAK PERNAH menampilkan
  // tombol: saat chat pendek endRef sudah terlihat (target scroll <= 0,
  // diukur scrollTop tetap 0 di semua keadaan), dan tombol berada ~100 px
  // DI BAWAH endRef (bagian AI Live) — jadi tombol tetap tertutup komposer
  // sticky (elementFromPoint = INPUT).
  // Perbaikan: hitung posisi scroll ABSOLUT dari posisi nyata tombol dan
  // posisi komposer saat menempel di bawah, lalu setel scrollTop wadah
  // scroll (main) ke posisi itu — tombol utuh 8 px di atas komposer.
  // Pada isi awal hasilnya scrollTop ≈ 62 px (0-penjualan) / 145 px
  // (ada-penjualan, sesudah perapatan ronde 5) — sapaan + kartu ringkasan
  // + chip tetap utuh, hanya H1 "Agen" yang keluar layar. Karena dihitung dari posisi nyata (bukan
  // angka mati), geser ini tetap benar sesudah pesan baru (isi memanjang)
  // dan sesudah riwayat dihapus (isi memendek). Tombol terlihat berarti
  // balon terakhir ikut terlihat (balon ada di atas tombol), jadi perilaku
  // chat lama — pesan baru tetap terlihat — ikut terjaga.
  // useLayoutEffect (bukan useEffect) supaya geser terjadi sebelum paint:
  // tidak ada kedipan tampilan awal. Dijalankan ulang tiap messages /
  // busy / cap / pending berubah: paragraf pagar model (cap, async) dan
  // catatan pending mengubah tinggi isi / komposer setelah mount.
  // ── Jepit MINOR-1 ronde 4 (QC 29 Nov 2026): di hari yang SUDAH ada
  // penjualan, isi kartu ringkasan + sapaan memanjang (scrollHeight 958 →
  // 1041), target absolut ikut naik 104 → 187 — judul kartu "Ringkasan hari
  // ini (otomatis)" terdorong ke atas tepi <main> dan baris pertama isi
  // kartu teriris ~8 px mid-glyph. Jadi target dijepit supaya judul kartu
  // tidak pernah melewati tepi atas <main>: scrollTop maks = posisi konten
  // judul dikurangi tepi atas <main>.
  // Jepit ini HANYA untuk tampilan awal (belum ada pesan baru sejak tab
  // dibuka: messages.length <= jumlah awal) — sesudah pengguna mengirim
  // pesan, target absolut penuh WAJIB berlaku lagi supaya balasan baru +
  // tombol tetap terlihat di atas komposer; menjepit selamanya akan
  // menyembunyikan balasan baru di bawah komposer. Sesudah "Hapus riwayat
  // chat" jumlah pesan kembali 1 (<= jumlah awal) sehingga jepit berlaku
  // lagi — dan di keadaan itu target tanpa jepit memang sudah di bawah
  // batas (diukur 141 < 155), jadi tidak ada perubahan perilaku.
  // ── Perapatan MINOR-1 ronde 5 (29 Nov 2026): trade-off ronde 4
  // DIHAPUS — judul utuh DAN tombol utuh sekaligus kini muat di keadaan
  // ada-penjualan. Jarak konten judul → bawah tombol diukur 633,5 px
  // (ronde 4) → 595,5 px sesudah perapatan (hemat 38 px terukur), sedang
  // ruang tampak antara tepi atas <main> dan komposer menempel ≈ 610 px
  // — sisa ≈ 14,5 px. Diukur di 390×844, tanpa scroll manual:
  // scrollTop awal 145, judul 6 px di bawah tepi <main>, tombol 8,5 px
  // di atas komposer, elementFromPoint = BUTTON. Jepit di bawah tetap
  // dipertahankan sebagai pengaman (judul tidak pernah melewati tepi
  // atas <main>); di keadaan ada-penjualan target absolut kini sudah
  // di bawah batas jepit sehingga jepit tidak lagi aktif di sana.
  const CLEAR_GAP = 8 // px celah tombol di atas komposer
  const initialMsgCountRef = useRef(null)
  function ensureClearButtonVisible() {
    const end = endRef.current
    if (!end) return
    const scroller = end.closest('main')
    if (!scroller) return
    const btn = [...scroller.querySelectorAll('button')].find(
      (b) => b.textContent.trim() === 'Hapus riwayat chat'
    )
    const composer = scroller.querySelector('.sticky.bottom-0')
    if (!btn || !composer) return
    // Posisi komposer saat MENEMPEL di bawah: bawah kotak isi main
    // dikurangi tinggi komposer saat ini (lebih tinggi saat catatan
    // pending tampil). Ini patokannya — BUKAN posisi komposer saat ini:
    // di dekat ujung isi, komposer lepas dari tempelan dan posisinya
    // bukan lagi di bawah layar.
    const padBottom = parseFloat(getComputedStyle(scroller).paddingBottom) || 0
    const stuckTop =
      scroller.getBoundingClientRect().bottom -
      padBottom -
      composer.getBoundingClientRect().height
    const btnBottomContent = btn.getBoundingClientRect().bottom + scroller.scrollTop
    const max = scroller.scrollHeight - scroller.clientHeight
    // Target ABSOLUT (bukan "geser secukupnya"): isi yang memendek
    // (sesudah Hapus) membuat browser menjepit scrollTop ke maxScroll —
    // kalau hanya menggeser saat tombol tertutup, scrollTop tertahan di
    // maxScroll, komposer mengambang dengan ruang kosong di bawahnya dan
    // kartu ringkasan terpotong di atas. Target absolut mengembalikan
    // tampilan ke posisi "tombol 8 px di atas komposer" di semua keadaan.
    let target = Math.max(0, Math.min(btnBottomContent - (stuckTop - CLEAR_GAP), max))
    // Jepit MINOR-1 ronde 4 — hanya tampilan awal (lihat komentar panjang
    // di atas): judul kartu tidak boleh melewati tepi atas <main>.
    const isInitialView =
      initialMsgCountRef.current === null || messages.length <= initialMsgCountRef.current
    if (isInitialView) {
      const title = [...scroller.querySelectorAll('p')].find(
        (p) => p.textContent.trim() === 'Ringkasan hari ini (otomatis)'
      )
      if (title) {
        const titleTopContent = title.getBoundingClientRect().top + scroller.scrollTop
        const maxForTitle = titleTopContent - scroller.getBoundingClientRect().top
        // Jepit ronde 4 HANYA bila tidak menenggelamkan tombol Hapus di
        // bawah komposer: bila target absolut > maxForTitle, judul + tombol
        // tidak bisa muat sekaligus (jarak judul→tombol > ruang tampak
        // antara tepi <main> dan komposer) — tombol MENANG, judul boleh
        // keluar utuh (yang dilarang hanya TERIRIS setengah, lihat snap
        // ronde 5 di bawah). Ditemukan 29 Nov 2026: isi tinggi (batch
        // dibuat hari ini + sapaan segar) membuat target absolut 204,5 >
        // maxForTitle 151 — jepit lama menenggelamkan tombol di bawah
        // komposer (elementFromPoint = INPUT).
        const titleClampOk = target <= maxForTitle
        if (titleClampOk) {
          target = Math.max(0, Math.min(target, maxForTitle))
        }
        // Jepit MINOR-1 ronde 5 (QC 29 Nov 2026): jepit ronde 4 hanya
        // menjaga judul kartu — baris teks blok H1 di atasnya (subjudul /
        // catatan mode) masih bisa mengangkangi tepi atas <main> dan
        // teriris mid-glyph (0-penjualan: subjudul hanya tampak ~4 px;
        // sesudah Hapus: catatan mode teriris puncaknya). Jadi target
        // digeser KE ATAS (scroll lebih) sampai tidak ada elemen teks yang
        // mengangkangi tepi atas: elemen yang mengangkang didorong keluar
        // UTUH di atas tepi (bukan setengah). Arah ke atas aman untuk
        // tombol Hapus (ikut naik menjauhi komposer). Batas atas geser =
        // maxForTitle bila jepit judul berlaku, maxScroll bila tombol yang
        // menang (di sana judul kartu pun diperlakukan seperti teks lain:
        // boleh keluar utuh, jangan teriris). Hanya tampilan awal:
        // sesudah kirim pesan, teks yang tergeser keluar di atas adalah
        // perilaku scroll chat normal.
        const mainTop = scroller.getBoundingClientRect().top
        const snapCap = titleClampOk ? maxForTitle : max
        const textEls = [...scroller.querySelectorAll('h1, h2, h3, p, li')]
          .filter((el) => !el.closest('.sticky'))
        for (let round = 0; round < 10; round++) {
          const bad = textEls.find((el) => {
            const r = el.getBoundingClientRect()
            const top = r.top + scroller.scrollTop - target
            const bottom = r.bottom + scroller.scrollTop - target
            return top < mainTop && bottom > mainTop
          })
          if (!bad) break
          const bottomContent = bad.getBoundingClientRect().bottom + scroller.scrollTop
          target = Math.max(0, Math.min(bottomContent - mainTop + 1, snapCap))
        }
      }
    }
    scroller.scrollTop = target
  }

  useLayoutEffect(() => {
    if (initialMsgCountRef.current === null) initialMsgCountRef.current = messages.length
    ensureClearButtonVisible()
  }, [messages, busy, cap, pending])

  function push(msg) {
    setMessages((prev) => [...prev, { id: uid(), ts: Date.now(), ...msg }])
  }

  function toggleLlm(v) {
    setLlmOn(v)
    try {
      localStorage.setItem(LLM_ON_KEY, v ? '1' : '0')
    } catch {
      // Abaikan.
    }
  }

  async function send(text) {
    const clean = String(text || '').trim()
    if (!clean || busy || pending) return
    setInput('')
    push({ role: 'user', text: clean })

    // Jalur LLM Live: hanya bila parser SAMA SEKALI tidak paham dan
    // pengguna mengaktifkan AI Live + sudah isi key sendiri.
    const { entries } = parseMessage(clean, buildCatalog(state))
    if (entries.length === 0 && llmOn && llmReady) {
      setBusy(true)
      try {
        const ans = await askLlm(clean, buildContextSummary(state), loadLlmSettings())
        push({ role: 'bot', text: ans, source: 'ai' })
      } catch (e) {
        push({
          role: 'bot',
          text: `AI Live gagal: ${e.message}\nAku jawab dengan parser saja — coba "Laba hari ini berapa?" atau ketuk chip di bawah.`,
          source: 'parser',
        })
      } finally {
        setBusy(false)
      }
      return
    }

    const result = handleAgentMessage(state, clean)
    if (result.pending) {
      setPending(result.pending)
      push({
        role: 'bot',
        text: result.messages.join('\n\n'),
        source: 'parser',
        actions: [
          { label: 'Ya, simpan', value: 'confirm' },
          { label: 'Batal', value: 'cancel' },
        ],
      })
    } else if (result.messages.length > 0) {
      push({ role: 'bot', text: result.messages.join('\n\n'), source: 'parser' })
    }
  }

  function handleAction(value) {
    if (value === 'confirm' && pending) {
      const r = confirmPending(state, pending)
      setPending(null)
      if (r.state !== state) onSave(r.state)
      if (r.messages.length > 0) push({ role: 'bot', text: r.messages.join('\n\n'), source: 'parser' })
    } else {
      setPending(null)
      push({ role: 'bot', text: 'Baik, tidak jadi dicatat.', source: 'parser' })
    }
  }

  function clearChat() {
    setMessages([
      {
        id: uid(),
        role: 'bot',
        text: `Halo! Aku Agen — asisten jualan${getBusinessProfile(state)?.name ? ` ${getBusinessProfile(state).name}` : ''}.\n${dailySummary(state)}`,
        source: 'parser',
        ts: Date.now(),
      },
    ])
  }

  const summaryText = fullDailySummary(state)
  const chips = buildChips(state)
  const businessName = getBusinessProfile(state)?.name || ''

  return (
    // pb-32 (128 px): ruang di bawah komposer sticky (~92 px, ~116 px saat
    // catatan pending tampil) supaya kontrol di akhir konten — tombol
    // "Hapus riwayat chat", tautan Pengaturan, balon chat terakhir — bisa
    // digulir sampai tampil utuh di atas komposer, bukan tertutup olehnya.
    <div className="space-y-3 pb-32">
      <div>
        <h1 className="text-xl font-bold">Agen</h1>
        <p className="mt-0.5 text-sm text-ink-soft">
          Asisten jualan{businessName ? ` ${businessName}` : ''} — offline, tanpa biaya.
        </p>
        <p className="mt-1 text-xs font-bold text-leaf">
          Mode offline (Parser) · Angka selalu dari data toko, bukan karangan
        </p>
      </div>

      {/* Ringkasan harian otomatis + pengingat stok — dihitung live dari store. */}
      <Card>
        <p className="text-sm font-bold">Ringkasan hari ini (otomatis)</p>
        <p className="mt-0.5 whitespace-pre-line text-sm">{summaryText}</p>
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            onClick={() => go('laba')}
            className="min-h-11 flex-1 rounded-full border-2 border-ginger bg-white px-3 text-sm font-bold text-ginger"
          >
            Lihat Laba
          </button>
          <button
            type="button"
            onClick={() => go('stok')}
            className="min-h-11 flex-1 rounded-full border-2 border-ginger bg-white px-3 text-sm font-bold text-ginger"
          >
            Lihat Stok
          </button>
        </div>
      </Card>

      {/* Chip contoh — pil bulat, aksi nyata, maks 3 per baris. */}
      <div className="grid grid-cols-3 gap-2" aria-label="Contoh perintah">
        {chips.map((c) => (
          <button
            key={c}
            type="button"
            disabled={busy || Boolean(pending)}
            onClick={() => send(c)}
            className="min-h-11 rounded-full border-2 border-ginger bg-white px-2 text-[13px] font-bold leading-tight text-ginger disabled:opacity-50"
          >
            {c}
          </button>
        ))}
      </div>

      {/* Riwayat chat */}
      <div className="space-y-2.5" aria-live="polite">
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                m.role === 'user'
                  ? 'rounded-br-md bg-stone-200 text-ink'
                  : 'rounded-bl-md bg-cream-deep text-ink'
              }`}
            >
              {m.source === 'ai' && (
                <p className="mb-1">
                  <span className="rounded-full bg-ginger px-2 py-0.5 text-[10px] font-bold text-white">
                    Jawaban AI
                  </span>
                </p>
              )}
              <p className="whitespace-pre-line">{m.text}</p>
              {m.actions && (
                <div className="mt-2.5 flex gap-2">
                  {m.actions.map((a) => (
                    <button
                      key={a.value}
                      type="button"
                      onClick={() => handleAction(a.value)}
                      className={`min-h-12 flex-1 rounded-full px-3 text-sm font-bold ${
                        a.value === 'confirm'
                          ? 'bg-ginger text-white'
                          : 'border-2 border-ginger bg-white text-ginger'
                      }`}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {busy && (
          <div className="flex justify-start">
            <div className="max-w-[85%] rounded-2xl rounded-bl-md bg-cream-deep px-3.5 py-2 text-sm text-ink">
              AI Live sedang menjawab…
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Baris AI Live + model offline (hanya info; tidak ada penawaran yang tidak bisa jalan). */}
      <div className="space-y-1 text-xs text-ink-soft">
        {llmReady ? (
          <label className="flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl border border-line bg-card px-3">
            <input
              type="checkbox"
              checked={llmOn}
              onChange={(e) => toggleLlm(e.target.checked)}
              className="h-5 w-5 accent-[#b45309]"
            />
            <span className="font-bold text-ink">Tanya AI Live kalau aku tidak paham</span>
          </label>
        ) : (
          <p>
            Mode AI Live (opsional, pakai key gratis milikmu) diatur di{' '}
            <button type="button" onClick={() => go('pengaturan')} className="font-bold text-ginger underline">
              Pengaturan
            </button>
            . Tanpa key, Agen tetap jalan offline.
          </p>
        )}
        {cap && !cap.eligible && (
          <p>Agen AI offline (eksperimen) belum didukung HP ini. {cap.reason}</p>
        )}
        {cap && cap.eligible && (
          <p>
            Perangkat ini lolos pagar kemampuan model offline (eksperimen Qwen2.5-0.5B, ~360 MB, hanya via WiFi).
            Integrasi penuh menyusul setelah tes mode pesawat — untuk sekarang Agen memakai parser offline.
          </p>
        )}
        <button type="button" onClick={clearChat} className="font-bold text-ginger underline">
          Hapus riwayat chat
        </button>
      </div>

      {/* Komposer — menempel di bawah (zona jempol), tombol kirim 56 px. */}
      <div className="sticky bottom-0 -mx-4 bg-cream px-4 pb-1 pt-2">
        <label htmlFor="agen-input" className="mb-1 block text-sm font-bold text-ink">
          Tulis perintah atau pertanyaan
        </label>
        <div className="flex gap-2">
          <input
            id="agen-input"
            className={inputCls}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') send(input)
            }}
            placeholder={`Mis. "Jual 4 ${mainProduct(state)?.unit ?? 'unit'}"`}
            disabled={busy || Boolean(pending)}
            autoComplete="off"
          />
          <button
            type="button"
            onClick={() => send(input)}
            disabled={busy || Boolean(pending) || !input.trim()}
            aria-label="Kirim"
            className="flex min-h-14 min-w-14 shrink-0 items-center justify-center rounded-full bg-ginger text-base font-bold text-white disabled:opacity-50"
          >
            Kirim
          </button>
        </div>
        {pending && (
          <p className="mt-1.5 text-xs font-bold text-ginger">
            Jawab dulu di atas: simpan atau batal?
          </p>
        )}
      </div>
    </div>
  )
}
