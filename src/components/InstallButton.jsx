// Tombol "Pasang di Layar Utama" — SELALU tampil selama aplikasi belum
// terpasang (pola Keuangan Keluarga v2.1.4). Prompt install Chrome
// (beforeinstallprompt) ditangkap script inline di index.html dan
// disimpan di window.__jualankuInstallPrompt supaya tidak hilang
// sebelum React jalan. Bila prompt tidak tersedia (dibuka dari dalam
// WhatsApp, browser lain, atau Chrome belum menawarkan), tombol tetap
// tampil dan menampilkan instruksi manual.
import { useEffect, useState } from 'react'

function isStandalone() {
  try {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    )
  } catch {
    return false
  }
}

export default function InstallButton() {
  const [installed, setInstalled] = useState(() => isStandalone())
  const [showHelp, setShowHelp] = useState(false)
  const [, setPromptTick] = useState(0)

  useEffect(() => {
    const onPrompt = () => setPromptTick((t) => t + 1)
    const onInstalled = () => setInstalled(true)
    window.addEventListener('jualanku-install-ready', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('jualanku-install-ready', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  if (installed) return null

  async function handleClick() {
    const promptEvent = window.__jualankuInstallPrompt
    if (promptEvent) {
      try {
        await promptEvent.prompt()
        const choice = await promptEvent.userChoice
        if (choice && choice.outcome === 'accepted') setInstalled(true)
        window.__jualankuInstallPrompt = null
        return
      } catch {
        // Prompt gagal dipakai — jatuh ke instruksi manual.
      }
    }
    setShowHelp((v) => !v)
  }

  return (
    <div className="shrink-0 border-b-2 border-line bg-leaf-soft px-4 py-2">
      <button
        type="button"
        onClick={handleClick}
        className="w-full rounded-xl bg-leaf px-4 py-2.5 text-sm font-bold text-white"
      >
        Pasang di Layar Utama
      </button>
      {showHelp && (
        <div className="pt-2 text-sm leading-relaxed text-ink">
          <p className="font-bold">Cara pasang manual:</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>
              Buka link ini di <b>Chrome</b> langsung, jangan dari dalam WhatsApp.
              Kalau sekarang di WhatsApp: ketuk titik tiga di kanan atas, pilih
              “Buka di Chrome” / “Open in Chrome”.
            </li>
            <li>Di Chrome, ketuk menu titik tiga (⋮) di kanan atas.</li>
            <li>
              Pilih <b>“Install app”</b> atau <b>“Tambah ke layar utama”</b>.
            </li>
            <li>Ketuk “Install” / “Tambah”. Ikon JualanKu muncul di layar utama HP.</li>
          </ol>
          <p className="mt-1">
            Kalau menu itu belum muncul, refresh halaman ini sekali, tunggu
            beberapa detik, lalu ketuk tombol hijau ini lagi.
          </p>
        </div>
      )}
    </div>
  )
}
