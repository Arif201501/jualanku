// ── JualanKu v2 — design system (Material 3 Expressive, palet hangat) ─
// Aturan: cream 60% / mocha 30% / oranye aksen 10%; kartu radius 20,
// tombol utama bentuk PIL, tinggi 56px (min-h-14), lebar penuh; semua
// target sentuh min 48px; kontras teks ≥ 4,5:1 (tanpa abu-abu muda);
// satu warna = satu arti (amber = aksi, hijau = laba, merah = habis/rugi).


export const inputCls =
  'w-full min-h-12 rounded-2xl border-2 border-line bg-white px-4 text-base text-ink placeholder:text-ink-soft/75'

/** Tombol utama: pil, 56px, lebar penuh. Satu tombol utama per layar. */
export function Btn({ children, onClick, variant = 'primary', disabled = false, type = 'button' }) {
  const base =
    'inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-base font-bold disabled:opacity-50'
  const styles = {
    primary: 'min-h-14 w-full bg-ginger text-white shadow-sm',
    secondary: 'border-2 border-ginger bg-white text-ginger',
    ghost: 'text-ginger',
    danger: 'border-2 border-danger bg-white text-danger',
    leaf: 'min-h-14 w-full bg-leaf text-white shadow-sm',
  }
  return (
    <button type={type} className={`${base} ${styles[variant] || styles.primary}`} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  )
}

/** Kartu: permukaan tonal (sedikit lebih hangat dari latar), radius 20,
 *  tanpa bayangan tebal. */
export function Card({ children, className = '' }) {
  return (
    <section className={`rounded-[20px] border border-line bg-card p-4 ${className}`}>
      {children}
    </section>
  )
}

/** Label SELALU terlihat di atas input (bukan cuma placeholder). */
export function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-bold text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-soft">{hint}</span>}
    </label>
  )
}

/** Input angka: keyboard numerik. Nilai negatif TIDAK di-clamp diam-diam
 *  (S-B/R-I) — diteruskan mentah ke onChange supaya lapisan simpan
 *  (ops.saveIngredient/saveProduct/setIngredientStock/buyIngredient)
 *  bisa MENOLAK dengan pesan, dan pesan validasi tampil di bawah input. */
export function Num({ value, onChange, min = 0, step, placeholder }) {
  const n = value === '' || value === null ? null : Number(value)
  const isNegative = n !== null && Number.isFinite(n) && n < 0
  return (
    <div>
      <input
        className={`${inputCls} ${isNegative ? 'border-danger' : ''}`}
        type="number"
        inputMode="numeric"
        min={min}
        step={step}
        value={value}
        placeholder={placeholder}
        onChange={(e) => {
          const raw = e.target.value
          if (raw === '') return onChange('')
          const num = Number(raw)
          onChange(Number.isFinite(num) ? num : '')
        }}
      />
      {isNegative && (
        <p className="mt-1 text-xs font-bold text-danger">
          Angka tidak boleh minus — perbaiki sebelum menyimpan.
        </p>
      )}
    </div>
  )
}

/** Stepper +/− besar untuk jumlah (pedagang tidak perlu mengetik). */
export function Stepper({ value, onChange, min = 0, max = null, step = 1, label }) {
  const dec = () => onChange(Math.max(min, (Number(value) || 0) - step))
  const inc = () => {
    const next = (Number(value) || 0) + step
    onChange(max !== null ? Math.min(max, next) : next)
  }
  return (
    <div className="flex items-center gap-2" aria-label={label || 'Jumlah'}>
      <button
        type="button"
        onClick={dec}
        aria-label="Kurangi"
        className="flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-full border-2 border-line bg-white text-2xl font-bold text-ink"
      >
        −
      </button>
      <span className="min-w-12 flex-1 text-center text-2xl font-bold tabular-nums">{value}</span>
      <button
        type="button"
        onClick={inc}
        aria-label="Tambah"
        className="flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-full bg-ginger text-2xl font-bold text-white"
      >
        +
      </button>
    </div>
  )
}

/** Pesan error berbahasa manusia: apa yang salah + apa yang harus dilakukan. */
export function ErrorNote({ text }) {
  if (!text) return null
  return (
    <p className="whitespace-pre-line rounded-2xl bg-danger-soft p-3 text-sm font-medium text-danger">
      {text}
    </p>
  )
}

export function OkNote({ text }) {
  if (!text) return null
  return (
    <p className="whitespace-pre-line rounded-2xl bg-leaf-soft p-3 text-sm font-medium text-leaf">
      {text}
    </p>
  )
}

/** Langkah berikut yang disarankan (kartu kosong → ajakan bertindak). */
export function NextStep({ title, text, actionLabel, onAction }) {
  return (
    <Card>
      <p className="font-bold">{title}</p>
      <p className="mt-1 text-sm text-ink-soft">{text}</p>
      {actionLabel && (
        <div className="mt-3">
          <Btn onClick={onAction}>{actionLabel}</Btn>
        </div>
      )}
    </Card>
  )
}

/** Angka kunci besar (Rupiah, tabular). */
export function BigNumber({ label, value, tone = 'ink', sub }) {
  const tones = {
    ink: 'text-ink',
    leaf: 'text-leaf',
    danger: 'text-danger',
    ginger: 'text-ginger',
  }
  return (
    <div>
      <p className="text-sm font-bold text-ink-soft">{label}</p>
      <p className={`money text-3xl font-bold ${tones[tone] || tones.ink}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-ink-soft">{sub}</p>}
    </div>
  )
}
