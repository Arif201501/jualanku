// scripts/bump-sw-version.mjs — JualanKu v2 (Programer 2).
// Dijalankan sebagai `prebuild` (lihat package.json) SEBELUM vite build.
// Menghitung CACHE_VERSION baru untuk SETIAP build dan menyimpannya di
// scripts/.sw-version.json, yang dibaca scripts/inject-sw.mjs saat postbuild.
//
// Format: v<package.json version>-<WIB YYYYMMDD-HHmmss>-<hash 8 sw.js>
//   contoh: v2.0.0-20261128-221500-a1b2c3d4
// Timestamp WIB menjamin versi NAIK tiap build (tidak ada repo git di sini,
// jadi tidak ada git hash); hash isi sw.js membuat versi berubah juga saat
// isi SW berubah walau dibangun di detik yang sama.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'scripts', '.sw-version.json')

function wibStamp(date = new Date()) {
  // WIB = UTC+7, tanpa dependensi.
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000)
  const p = (n) => String(n).padStart(2, '0')
  return (
    `${wib.getUTCFullYear()}${p(wib.getUTCMonth() + 1)}${p(wib.getUTCDate())}-` +
    `${p(wib.getUTCHours())}${p(wib.getUTCMinutes())}${p(wib.getUTCSeconds())}`
  )
}

const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
const swSource = readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8')
const hash = createHash('sha256').update(swSource).digest('hex').slice(0, 8)
const version = `v${pkg.version}-${wibStamp()}-${hash}`
const payload = { version, builtAt: new Date().toISOString(), pkgVersion: pkg.version, swHash: hash }
writeFileSync(OUT, `${JSON.stringify(payload, null, 2)}\n`)
console.log(`[bump-sw-version] CACHE_VERSION = ${version}`)
