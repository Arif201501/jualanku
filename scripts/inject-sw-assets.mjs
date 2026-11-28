// JualanKu — postbuild: isi precache sw.js dengan nama file nyata dist/assets/.
// Dijalankan otomatis via `npm run build` (script "postbuild").
// Alasan: nama file Vite ber-hash (index-XXXX.js/css) baru diketahui SETELAH build;
// precache placeholder di public/sw.js diganti di SINI (di dist/sw.js saja),
// jadi source public/sw.js tetap stabil dan build berikutnya selalu sinkron.
// Runtime caching (cache-first di fetch handler sw.js) tetap aktif sebagai
// cadangan untuk aset yang tidak ter-precache.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const swPath = join(dist, 'sw.js')
const assetsDir = join(dist, 'assets')

const files = readdirSync(assetsDir)
  .filter((f) => /\.(js|css)$/.test(f))
  .sort()
if (files.length === 0) {
  console.error('inject-sw-assets: tidak ada aset JS/CSS di dist/assets/')
  process.exit(1)
}

const sw = readFileSync(swPath, 'utf8')
const marker = '/*__VITE_ASSETS__*/'
if (!sw.includes(marker)) {
  console.error('inject-sw-assets: marker tidak ditemukan di dist/sw.js')
  process.exit(1)
}
const injected = files.map((f) => `  "/jualanku/assets/${f}",`).join('\n')
writeFileSync(swPath, sw.replace(marker, injected))
console.log(`inject-sw-assets: precache sw.js diisi ${files.length} aset: ${files.join(', ')}`)
