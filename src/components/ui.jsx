export function DemoBanner() {
  return (
    <div className="rounded-xl bg-accent p-3 text-sm font-semibold text-ink ring-1 ring-accent">
      DATA DEMO — angka di sini hanya contoh, bukan penjualan beneran. Matikan lewat Pengaturan → Hapus semua data (kembali kosong).
    </div>
  )
}

/** Kartu petunjuk langkah berikutnya saat layar masih kosong. */
export function NextStep({ title, text, actionLabel, onAction }) {
  return (
    <div className="rounded-2xl bg-leaf-soft p-4 ring-1 ring-leaf-soft">
      <p className="font-semibold text-leaf">{title}</p>
      <p className="mt-1 text-sm text-ink">{text}</p>
      {actionLabel && onAction && (
        <button onClick={onAction} className="mt-3 min-h-12 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white">
          {actionLabel} →
        </button>
      )}
    </div>
  )
}

export function Card({ children, className = '' }) {
  return <div className={`rounded-2xl bg-surface shadow-sm ring-1 ring-border p-4 ${className}`}>{children}</div>
}

export function Btn({ children, onClick, variant = 'primary', type = 'button', disabled }) {
  // Sentuh (riset Keenable Q5a/Q5c): semua tombol min 48×48 px, aksi utama
  // 56 px (ideal 56–64 px), jarak antar tombol ≥ 8 px (pemakai: gap-2).
  const styles = {
    primary: 'bg-primary text-white hover:bg-primary-hover min-h-14 px-5',
    ghost: 'bg-surface text-ink ring-1 ring-border hover:bg-surface-warm min-h-12 px-4',
    danger: 'bg-danger text-white hover:bg-danger-hover min-h-12 px-4',
    warn: 'bg-accent text-ink hover:bg-accent-soft min-h-12 px-4',
  }[variant]
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`rounded-xl py-2.5 text-sm font-semibold disabled:opacity-50 ${styles}`}>
      {children}
    </button>
  )
}

export function Field({ label, children, hint }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-ink">{label}</span>
      <div className="mt-1">{children}</div>
      {hint && <span className="text-xs text-ink-soft">{hint}</span>}
    </label>
  )
}

export const inputCls =
  'w-full min-h-12 rounded-xl border border-border bg-surface px-3 py-2.5 text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-[rgba(232,137,12,0.25)]'

export function Num({ value, onChange, min, step, placeholder }) {
  return (
    <input type="number" inputMode="decimal" className={inputCls} value={value}
      min={min} step={step} placeholder={placeholder}
      onChange={(e) => {
        if (e.target.value === '') { onChange(''); return }
        const v = Number(e.target.value)
        // Tolak negatif di sumbernya: min=0 → -5 jadi 0 (bukan -5).
        onChange(Number.isFinite(v) && min !== undefined && v < min ? min : v)
      }} />
  )
}

/** Skeleton loading (riset Q5b): bentuk konten yang akan datang, bukan
 *  spinner kosong — dipakai saat Agen menunggu jawaban AI Live. */
export function Skeleton({ className = '' }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-xl bg-border/60 ${className}`} />
}

/** Error state (riset Q5b): spesifik + cara perbaiki + tombol "Coba lagi". */
export function ErrorState({ title, text, onRetry }) {
  return (
    <div className="rounded-2xl bg-danger-soft p-4 ring-1 ring-danger-soft">
      <p className="font-semibold text-money-bad">{title}</p>
      <p className="mt-1 text-sm text-ink">{text}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-3 min-h-12 rounded-xl bg-danger px-4 py-2.5 text-sm font-semibold text-white">
          Coba lagi
        </button>
      )}
    </div>
  )
}
