/* JualanKu — service worker template (cache-first app shell).
 * Daftarkan dari main.jsx / main.ts: navigator.serviceWorker.register('./sw.js')
 * (path relatif — scope SW mengikuti sub-path /jualanku/ di GitHub Pages).
 * Versi cache: naikkan CACHE_VERSION setiap ada perubahan app shell.
 */
const CACHE_VERSION = "jualanku-v2";
const APP_SHELL = [
  "/jualanku/",
  "/jualanku/index.html",
  "/jualanku/manifest.webmanifest",
  "/jualanku/favicon.svg",
  "/jualanku/icons/icon-192.png",
  "/jualanku/icons/icon-512.png",
  "/jualanku/icons/icon-512-maskable.png",
  // Aset build Vite — diisi otomatis oleh scripts/inject-sw-assets.mjs
  // (postbuild) dengan nama file nyata di dist/assets/ (hash Vite).
    "/jualanku/assets/index-CgqpcPbl.js",
  "/jualanku/assets/index-CsWWyB_W.css",
];

// Aset OPSIONAL (screenshot PWA untuk Rich Install UI): besar dan tidak
// dibutuhkan supaya aplikasi jalan — di-cache satu per satu, gagal satu
// tidak menggagalkan yang lain (cache.addAll itu ATOMIK: satu aset gagal
// → seluruh batch batal → SW tidak terpasang → offline mati).
const OPTIONAL_ASSETS = [
  "/jualanku/screenshots/beranda-narrow.png",
  "/jualanku/screenshots/agen-narrow.png",
  "/jualanku/screenshots/beranda-wide.png",
];

// Install: precache shell kritis (addAll — gagal di sini memang harus
// menggagalkan install supaya tidak ada shell setengah jadi), lalu aset
// opsional satu per satu dengan .catch + log nama file yang gagal.
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) =>
        cache.addAll(APP_SHELL).then(() =>
          Promise.all(
            OPTIONAL_ASSETS.map((url) =>
              cache.add(url).catch((err) => {
                console.warn(`[sw] aset opsional gagal di-cache, dilewati: ${url}`, err);
              })
            )
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

// Activate: hapus cache versi lama, ambil alih klien yang terbuka.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Fetch: cache-first untuk app shell & aset statis, network-first untuk
// navigasi halaman (supaya HTML terbaru tetap didapat saat online).
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  // Navigasi (dokumen HTML): coba jaringan dulu, jatuh ke cache, lalu offline.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() =>
          caches
            // ignoreVary: respons server membawa "Vary: Origin" sementara
            // request <script>/<link crossorigin> mengirim header Origin —
            // tanpa ini, caches.match selalu MISS offline dan aplikasi blank.
            .match(request, { ignoreVary: true })
            .then((cached) => cached || caches.match("/jualanku/index.html", { ignoreVary: true }))
            .then(
              (cached) =>
                cached ||
                new Response(
                  "<!doctype html><html lang='id'><head><meta charset='utf-8'>" +
                    "<title>JualanKu — Offline</title></head><body style='font-family:system-ui;padding:24px'>" +
                    "<h1>Kamu sedang offline</h1><p>Buka lagi JualanKu saat ada sinyal. " +
                    "Data jualan tersimpan di HP dan tidak hilang.</p></body></html>",
                  { headers: { "Content-Type": "text/html; charset=utf-8" } }
                )
            )
        )
    );
    return;
  }

  // Aset statis (JS/CSS/gambar/manifest): cache-first, isi cache dari jaringan.
  // ignoreVary: lihat catatan di handler navigasi (Vary: Origin vs crossorigin).
  event.respondWith(
    caches.match(request, { ignoreVary: true }).then(
      (cached) =>
        cached ||
        fetch(request).then((response) => {
          // Hanya cache respons yang sehat & same-origin.
          if (response.ok && new URL(request.url).origin === self.location.origin) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        })
    )
  );
});
