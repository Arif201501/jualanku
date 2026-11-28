// tests/pwa.test.js — JualanKu v2: manifest + service worker (cek statis).
// SYARAT (web.dev Rich Install UI + MDN + tren-2026 Tren 6):
//   manifest: nama lengkap, short_name, description, display standalone,
//   start_url, theme/background color, ikon 192 + 512, screenshots TERISI:
//   2 narrow (390×844) + 1 wide (1280×720), rasio SAMA per form factor,
//   sisi 320–3840 px, rasio sisi ≤ 2,3.
//   sw.js: install NON-atomik (Promise.allSettled — satu aset gagal tidak
//   boleh mematikan SW), cache-first aset + network-first navigasi,
//   CACHE_VERSION naik tiap build (placeholder __CACHE_VERSION__ yang
//   diganti scripts/inject-sw.mjs saat postbuild — BUKAN hardcode "v1").
// CATATAN KEJUJURAN (dari koordinator, 28 Nov 21:50 WIB): klaim "v1 sudah
// punya screenshot manifest / SW non-atomik" di brief Keenable SALAH —
// v1 commit cc17443: screenshots [] KOSONG dan sw.js cache.addAll ATOMIK.
// Jadi test ini menguji perbaikan NYATA, bukan mempertahankan yang sudah ada.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pub = (p) => path.join(ROOT, 'public', p)
const manifest = JSON.parse(readFileSync(pub('manifest.webmanifest'), 'utf8'))
const swRaw = readFileSync(pub('sw.js'), 'utf8')
// Cek negatif (addAll atomik, versi statis v1) harus jalan atas KODE,
// bukan atas komentar — sw.js sengaja mendokumentasikan v1 di komentarnya
// (pelajaran QC r4: jangan pakai substring yang juga muncul di teks statis).
const sw = swRaw
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|\s)\/\/.*$/gm, '$1')

/** Dimensi PNG asli dari header IHDR (tanpa dependensi). */
function pngSize(file) {
  const buf = readFileSync(file)
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${file} bukan PNG`)
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

test('manifest: nama UNIVERSAL, short_name, description, display, start_url', () => {
  // Keputusan bos 28 Nov 22:02 WIB: JualanKu universal — nama aplikasi
  // tetap "JualanKu"; manifest generik (bukan "kembang tahu saja"), preset
  // default disebut sebagai contoh di description.
  assert.equal(manifest.name, 'JualanKu — Aplikasi Jualan UMKM')
  assert.ok(manifest.short_name && manifest.short_name.length > 0)
  assert.equal(manifest.short_name, 'JualanKu')
  assert.ok(manifest.description && manifest.description.length > 20)
  assert.ok(manifest.description.includes('Kembang Tahu Linlin'), 'preset default disebut sebagai contoh')
  assert.ok(/usaha apa saja|UMKM/i.test(manifest.description), 'description harus generik')
  assert.equal(manifest.display, 'standalone')
  assert.ok(manifest.start_url, 'start_url wajib ada')
  assert.ok(manifest.scope, 'scope wajib ada')
  assert.match(manifest.theme_color, /^#[0-9a-fA-F]{6}$/)
  assert.match(manifest.background_color, /^#[0-9a-fA-F]{6}$/)
})

test('manifest: ikon 192 + 512 ada filenya (bukan cuma deklarasi)', () => {
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2)
  for (const size of ['192x192', '512x512']) {
    const icon = manifest.icons.find((i) => (i.sizes || '').split(' ').includes(size))
    assert.ok(icon, `ikon ${size} tidak dideklarasikan`)
    const file = pub(icon.src.replace(/^\.\//, ''))
    assert.ok(existsSync(file), `file ikon ${size} tidak ada: ${icon.src}`)
    const dim = pngSize(file)
    const [w, h] = size.split('x').map(Number)
    assert.equal(dim.width, w)
    assert.equal(dim.height, h)
  }
  assert.ok(
    manifest.icons.some((i) => (i.purpose || '').includes('maskable')),
    'perlu minimal 1 ikon maskable (Android adaptive icon)',
  )
})

test('manifest: screenshots TERISI — 2 narrow + 1 wide, rasio sama per form factor', () => {
  assert.ok(Array.isArray(manifest.screenshots), 'screenshots harus array')
  assert.ok(manifest.screenshots.length >= 3, `screenshots: ${manifest.screenshots.length} (minta ≥3: 2 narrow + 1 wide)`)
  const narrows = manifest.screenshots.filter((s) => (s.form_factor || 'narrow') === 'narrow')
  const wides = manifest.screenshots.filter((s) => s.form_factor === 'wide')
  assert.ok(narrows.length >= 2, `narrow: ${narrows.length} (minta ≥2)`)
  assert.ok(wides.length >= 1, `wide: ${wides.length} (minta ≥1)`)
  const seen = new Set()
  for (const shot of manifest.screenshots) {
    const file = pub(shot.src.replace(/^\.\//, ''))
    assert.ok(existsSync(file), `file screenshot tidak ada: ${shot.src}`)
    const [w, h] = shot.sizes.split('x').map(Number)
    assert.ok(w >= 320 && w <= 3840 && h >= 320 && h <= 3840, `ukuran ${shot.sizes} di luar 320–3840`)
    assert.ok(Math.max(w, h) / Math.min(w, h) <= 2.3, `rasio ${shot.sizes} > 2,3`)
    const dim = pngSize(file)
    assert.equal(dim.width, w, `${shot.src}: lebar PNG ≠ deklarasi`)
    assert.equal(dim.height, h, `${shot.src}: tinggi PNG ≠ deklarasi`)
    seen.add(`${shot.form_factor || 'narrow'}:${shot.sizes}`)
  }
  // Semua narrow HARUS berasio sama; semua wide HARUS berasio sama.
  assert.equal(new Set(narrows.map((s) => s.sizes)).size, 1, 'narrow harus satu ukuran yang sama')
  assert.equal(new Set(wides.map((s) => s.sizes)).size, 1, 'wide harus satu ukuran yang sama')
  assert.ok(seen.size >= 2)
})

test('sw.js: install NON-atomik — Promise.allSettled, TANPA cache.addAll', () => {
  assert.ok(sw.includes('Promise.allSettled'), 'install harus pakai Promise.allSettled')
  assert.ok(!sw.includes('cache.addAll'), 'cache.addAll ATOMIK dilarang (v1) — satu aset gagal = SW mati')
  assert.ok(!sw.includes('.addAll('), 'addAll apa pun dilarang di install')
})

test('sw.js: strategi cache-first aset + network-first navigasi + bersih-bersih cache lama', () => {
  assert.match(sw, /addEventListener\(['"]fetch['"]/, 'harus ada fetch handler')
  assert.match(sw, /addEventListener\(['"]activate['"]/, 'harus ada activate handler')
  assert.match(sw, /caches\.delete|caches\.keys/, 'activate harus menghapus cache lama')
  assert.match(sw, /mode\s*===\s*['"]navigate['"]/, 'navigasi harus dikenali (network-first)')
  assert.match(sw, /cache\.match| caches\.match/, 'harus ada baca cache (cache-first/fallback)')
  assert.match(sw, /skipWaiting|clients\.claim/, 'lifecycle: skipWaiting/claim')
})

test('sw.js: CACHE_VERSION bukan hardcode statis — placeholder diganti tiap build', () => {
  assert.ok(!sw.includes('jualanku-v1'), 'versi statis "jualanku-v1" (v1) dilarang')
  assert.ok(
    sw.includes('__CACHE_VERSION__') || /jualanku-v2-/.test(sw),
    'harus ada placeholder __CACHE_VERSION__ (diganti inject-sw saat build)',
  )
})

test('sw.js: tidak ada URL absolut / domain hardcode yang mengikat satu host', () => {
  assert.ok(!sw.includes('github.io'), 'SW tidak boleh hardcode github.io')
  assert.ok(!sw.includes('http://') || sw.includes('https://'), 'hindari http:// di SW')
})
