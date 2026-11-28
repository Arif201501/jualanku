import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Pendaftaran service worker (Programer 2 — diizinkan koordinator
// 28 Nov 22:01 WIB). Hanya di build produksi: di mode dev SW tidak
// didaftarkan supaya tidak meng-cache aset dev. SW-nya sendiri di
// public/sw.js (install non-atomik, cache-first aset, network-first
// navigasi). Tanpa baris ini offline tidak aktif walau sw.js sempurna.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .catch((err) => console.warn('[JualanKu] SW gagal didaftarkan:', err))
  })
  // R-K: saat online kembali, minta SW mencoba ulang aset yang gagal
  // di-cache saat install/fetch (daftarnya disimpan SW di IndexedDB).
  window.addEventListener('online', () => {
    navigator.serviceWorker.ready
      .then((reg) => {
        if (reg.active) reg.active.postMessage('retry-failed-assets')
      })
      .catch(() => {})
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
