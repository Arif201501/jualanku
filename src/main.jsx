import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Pendaftaran service worker kini lewat script inline di index.html
// (sedini mungkin, lepas dari init aplikasi — pelajaran Keuangan
// Keluarga: SW tetap terpasang walau bundle lambat/gagal, dan prompt
// install Chrome tertangkap sebelum React jalan). Di sini tinggal
// pemicu retry aset gagal saat online kembali.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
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
