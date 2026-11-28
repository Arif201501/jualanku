// scripts/inject-sw.mjs — JualanKu v2 (Programer 2).
// Dijalankan sebagai `postbuild` (lihat package.json) SETELAH vite build.
//   1. Baca CACHE_VERSION dari scripts/.sw-version.json (dibuat prebuild).
//      Bila tidak ada (build dipanggil langsung tanpa prebuild), hitung
//      versi darurat dari package.json + timestamp — JANGAN gagal diam-diam.
//   2. Ganti placeholder __CACHE_VERSION__ di dist/sw.js dengan versi itu.
//   3. Ganti placeholder __PRECACHE_URLS__ dengan daftar LENGKAP aset hasil
//      build (index.html + aset Vite + manifest + ikon + screenshot + favicon)
//      supaya install SW meng-cache shell aplikasi yang benar-benar baru.
//   4. Verifikasi: tidak boleh ada placeholder tersisa di dist/sw.js.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIST = path.join(ROOT, 'dist')
const SW = path.join(DIST, 'sw.js')

function collectFiles(dir, base = '') {
  const out = []
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry)
    const rel = base ? `${base}/${entry}` : entry
    if (statSync(full).isDirectory()) out.push(...collectFiles(full, rel))
    else out.push(rel)
  }
  return out.sort()
}

let version = null
const versionFile = path.join(ROOT, 'scripts', '.sw-version.json')
if (existsSync(versionFile)) {
  version = JSON.parse(readFileSync(versionFile, 'utf8')).version
}
if (!version) {
  const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
  version = `v${pkg.version}-${stamp}-noprebuild`
  console.warn(`[inject-sw] .sw-version.json tidak ada — pakai versi darurat ${version}`)
}

if (!existsSync(SW)) {
  console.error('[inject-sw] GAGAL: dist/sw.js tidak ada (public/sw.js tidak tersalin?)')
  process.exit(1)
}
let sw = readFileSync(SW, 'utf8')
if (!sw.includes('__CACHE_VERSION__') && !sw.includes('__PRECACHE_URLS__')) {
  console.warn('[inject-sw] tidak ada placeholder di dist/sw.js — SW mungkin sudah ter-inject?')
}
sw = sw.replaceAll('__CACHE_VERSION__', version)

// Precache: semua file hasil build, path relatif './...'.
// index.html + manifest didahulukan (shell), lalu aset, ikon, screenshot.
const all = collectFiles(DIST).filter((f) => f !== 'sw.js')
const rank = (f) =>
  f === 'index.html' ? 0
  : f === 'manifest.webmanifest' ? 1
  : f.startsWith('assets/') ? 2
  : f.startsWith('icons/') ? 3
  : f.startsWith('screenshots/') ? 4
  : 5
const precache = all.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)).map((f) => `./${f}`)
sw = sw.replaceAll('__PRECACHE_URLS__', JSON.stringify(precache))

if (sw.includes('__CACHE_VERSION__') || sw.includes('__PRECACHE_URLS__')) {
  console.error('[inject-sw] GAGAL: placeholder masih tersisa di dist/sw.js')
  process.exit(1)
}
writeFileSync(SW, sw)
const swHash = createHash('sha256').update(sw).digest('hex')
console.log(`[inject-sw] CACHE_VERSION = ${version}`)
console.log(`[inject-sw] precache ${precache.length} aset: ${precache.join(', ')}`)
console.log(`[inject-sw] dist/sw.js sha256 = ${swHash}`)
