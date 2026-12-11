// ── JualanKu v2 — service worker (offline-first) ─────────────────────
// Perbaikan NYATA atas v1 (commit cc17443 — diverifikasi koordinator):
//   v1: install ATOMIK cache.addAll() — satu aset gagal → SW tidak terpasang
//       → offline mati. CACHE_VERSION statis "jualanku-v1".
//   v2: install NON-atomik (Promise.allSettled per aset), CACHE_VERSION
//       naik OTOMATIS tiap build (placeholder v2.0.0-20261211-223143-836ec21c diganti
//       scripts/inject-sw.mjs saat postbuild — JANGAN hardcode di sini).
//
// Strategi:
//   - Navigasi (mode 'navigate'): network-first, fallback ke index.html
//     yang sudah di-cache → aplikasi tetap terbuka saat offline.
//   - Aset statis (JS/CSS/gambar/manifest): cache-first + update di latar
//     (stale-while-revalidate) → buka kedua dst. instan, tetap segar.
//   - Lainnya (GET se-origin): network-first, fallback cache.
//   - Lintas origin (wa.me, dsb.): tidak disentuh SW.
//   - activate: hapus semua cache 'jualanku-*' lama, lalu clients.claim().
//
// Pendaftaran SW BUKAN di file ini — main.jsx/App.jsx (Programer 1) harus
// memanggil navigator.serviceWorker.register('./sw.js'). Tanpa itu SW
// tidak aktif walau file ini sempurna (dicatat di laporan Programer 2).

//   - Aset gagal di-cache saat install TIDAK hilang: daftarnya disimpan
//     di IndexedDB (R-K) dan dicoba ulang saat online berikutnya (event
//     'online' di klien memicu 'retry-failed-assets', plus retry
//     oportunistik saat fetch gagal) — jangan kembali ke install atomik.

const CACHE_VERSION = 'v2.0.0-20261211-223143-836ec21c'
const CACHE_NAME = `jualanku-${CACHE_VERSION}`
const FAILED_DB = 'jualanku-sw-failed'
const FAILED_STORE = 'assets'

function openFailedDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(FAILED_DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(FAILED_STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function rememberFailed(urls) {
  try {
    const db = await openFailedDb()
    const tx = db.transaction(FAILED_STORE, 'readwrite')
    const store = tx.objectStore(FAILED_STORE)
    for (const u of urls) store.put(Date.now(), u)
    await new Promise((res, rej) => {
      tx.oncomplete = res
      tx.onerror = () => rej(tx.error)
    })
    db.close()
  } catch {
    // IndexedDB tidak tersedia — retry tetap jalan lewat fetch berikutnya.
  }
}

async function takeFailed() {
  try {
    const db = await openFailedDb()
    const tx = db.transaction(FAILED_STORE, 'readwrite')
    const store = tx.objectStore(FAILED_STORE)
    const keys = await new Promise((res, rej) => {
      const r = store.getAllKeys()
      r.onsuccess = () => res(r.result || [])
      r.onerror = () => rej(r.error)
    })
    for (const k of keys) store.delete(k)
    await new Promise((res, rej) => {
      tx.oncomplete = res
      tx.onerror = () => rej(tx.error)
    })
    db.close()
    return keys
  } catch {
    return []
  }
}

/** Coba ulang aset yang pernah gagal — dipanggil saat online kembali. */
async function retryFailedAssets() {
  const urls = await takeFailed()
  if (urls.length === 0) return
  const cache = await caches.open(CACHE_NAME)
  const stillFailed = []
  await Promise.allSettled(
    urls.map(async (url) => {
      try {
        const res = await fetch(url, { cache: 'no-cache' })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        await cache.put(url, res)
      } catch {
        stillFailed.push(url)
      }
    }),
  )
  if (stillFailed.length > 0) await rememberFailed(stillFailed)
  else console.info(`[SW ${CACHE_VERSION}] ${urls.length} aset gagal sebelumnya berhasil di-cache.`)
}

self.addEventListener('message', (event) => {
  if (event.data === 'retry-failed-assets') {
    event.waitUntil(retryFailedAssets())
  }
})

// Klien mengirim pesan ini saat event 'online' (lihat main.jsx) —
// SW tidak bisa mendengar 'online' sendiri dengan andal.
self.addEventListener('sync', (event) => {
  if (event.tag === 'retry-failed-assets') event.waitUntil(retryFailedAssets())
})

// Daftar aset inti — diganti scripts/inject-sw.mjs saat build dengan
// daftar LENGKAP hasil build (index.html + aset Vite + ikon + screenshot).
// Bila placeholder belum diganti (mode dev tanpa build), pakai daftar
// minimal supaya SW tetap bisa dipasang.
const PRECACHE_URLS =
  typeof ["./index.html","./manifest.webmanifest","./assets/index-Bcwo6OtI.js","./assets/index-jp9Bj9f-.css","./icons/icon-192.png","./icons/icon-512-maskable.png","./icons/icon-512.png","./screenshots/beranda-1280x720.png","./screenshots/beranda-390x844.png","./screenshots/jualan-390x844.png","./favicon.svg"] !== 'undefined'
    ? ["./index.html","./manifest.webmanifest","./assets/index-Bcwo6OtI.js","./assets/index-jp9Bj9f-.css","./icons/icon-192.png","./icons/icon-512-maskable.png","./icons/icon-512.png","./screenshots/beranda-1280x720.png","./screenshots/beranda-390x844.png","./screenshots/jualan-390x844.png","./favicon.svg"]
    : ['./', './index.html', './manifest.webmanifest']

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME)
      // NON-ATOMIK: tiap aset di-cache sendiri-sendiri. Satu aset gagal
      // (jaringan goyang saat pertama buka) HANYA dicatat — install tetap
      // berhasil dan SW tetap terpasang, jadi offline tetap hidup.
      const results = await Promise.allSettled(
        PRECACHE_URLS.map(async (url) => {
          const res = await fetch(url, { cache: 'no-cache' })
          if (!res.ok) throw new Error(`HTTP ${res.status} untuk ${url}`)
          await cache.put(url, res)
        }),
      )
      const failed = results.filter((r) => r.status === 'rejected')
      if (failed.length > 0) {
        console.warn(
          `[SW ${CACHE_VERSION}] ${failed.length} dari ${PRECACHE_URLS.length} aset gagal di-cache (install tetap lanjut):`,
          failed.map((r) => String(r.reason && r.reason.message ? r.reason.message : r.reason)),
        )
        // R-K: simpan daftar aset gagal — dicoba ulang saat online
        // berikutnya (pesan 'retry-failed-assets' dari klien).
        const failedUrls = PRECACHE_URLS.filter((_, i) => results[i].status === 'rejected')
        await rememberFailed(failedUrls)
      }
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        keys
          .filter((k) => k.startsWith('jualanku-') && k !== CACHE_NAME)
          .map((k) => caches.delete(k)),
      )
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return // wa.me dsb. — lewatkan

  // Navigasi: network-first, jatuh ke index.html cache saat offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(request)
          const cache = await caches.open(CACHE_NAME)
          cache.put('./index.html', res.clone()).catch(() => {})
          return res
        } catch {
          const cached = await caches.match('./index.html', { ignoreSearch: true })
          if (cached) return cached
          return new Response(
            '<!doctype html><meta charset="utf-8"><title>Offline — JualanKu</title>' +
              '<body style="font-family:sans-serif;padding:2rem">' +
              '<h1>JualanKu — Sedang Offline</h1>' +
              '<p>Tidak ada internet dan aplikasi belum pernah dibuka di HP ini.</p>' +
              '<p>Buka sekali saat online, setelah itu bisa dipakai offline.</p></body>',
            { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
          )
        }
      })(),
    )
    return
  }

  // Aset statis: cache-first, update di latar bila ada jaringan.
  event.respondWith(
    (async () => {
      const cached = await caches.match(request, { ignoreSearch: true })
      const network = fetch(request)
        .then(async (res) => {
          if (res && res.ok) {
            const cache = await caches.open(CACHE_NAME)
            cache.put(request, res.clone()).catch(() => {})
          }
          return res
        })
        .catch(() => null)
      if (cached) return cached
      const res = await network
      if (res) return res
      // Retry oportunistik (R-K): aset yang gagal ini mungkin masuk daftar
      // retry berikutnya — dicoba ulang saat online, bukan diabaikan.
      rememberFailed([request.url]).catch(() => {})
      return new Response('Offline', { status: 503 })
    })(),
  )
})
