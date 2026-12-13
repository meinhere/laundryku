import {
  createContext, useCallback, useContext, useEffect, useRef, useState,
  type ReactNode,
} from 'react'
import { CheckCircle2, TriangleAlert, X } from 'lucide-react'
import { PAYMENT_STATUS_LABEL, PICKUP_STATUS_LABEL, STAGE_LABEL } from './api'

/* ================= NumberField =================
 * Input angka yang ramah diketik (pelajaran ArenaKu):
 * - Boleh dikosongkan → onChange(null), tidak memunculkan 0 paksa.
 * - Hanya digit (plus satu koma/titik desimal bila allowDecimal,
 *   plus tanda minus di depan bila allowNegative); nol depan di-strip.
 * - onChange terpanggil setelah debounce 600 ms dengan nilai terparse.
 * - Saat blur nilai di-clamp ke [min, max]; di luar rentang tampil pesan
 *   inline Bahasa Indonesia ("Minimal 0,1", "Maksimal 50", …).
 * - optional: kosong sah (null) tanpa pesan wajib diisi.
 */

export interface NumberFieldProps {
  label: string
  value: number | null
  onChange: (value: number | null) => void
  min: number
  max: number
  step?: number
  allowDecimal?: boolean
  allowNegative?: boolean
  optional?: boolean
  suffix?: string
  hint?: string
  /** Pesan error dari form induk; menimpa pesan rentang internal. */
  error?: string
  disabled?: boolean
  debounceMs?: number
}

function formatId(n: number, allowDecimal: boolean): string {
  if (!allowDecimal) return String(Math.trunc(n))
  const s = String(n)
  return s.replace('.', ',')
}

function parseText(text: string): number | null {
  if (text === '' || text === '-' || text === ',' || text === '-,') return null
  const n = Number(text.replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

export function NumberField({
  label, value, onChange, min, max, step, allowDecimal = false,
  allowNegative = false, optional = false, suffix, hint, error: externalError,
  disabled = false, debounceMs = 600,
}: NumberFieldProps) {
  const [text, setText] = useState(value === null ? '' : formatId(value, allowDecimal))
  const [focused, setFocused] = useState(false)
  const [rangeError, setRangeError] = useState('')
  const timer = useRef<number | undefined>(undefined)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  useEffect(() => {
    if (!focused) setText(value === null ? '' : formatId(value, allowDecimal))
  }, [value, focused, allowDecimal])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const decimals = allowDecimal ? 2 : 0
  const roundStep = useCallback(
    (n: number) => {
      const stepped = step ? Math.round(n / step) * step : n
      return Number(stepped.toFixed(decimals))
    },
    [step, decimals],
  )

  const rangeMessage = useCallback(
    (n: number) => {
      if (n < min) return `Minimal ${formatId(min, allowDecimal)}${suffix ? ` ${suffix}` : ''}.`
      if (n > max) return `Maksimal ${formatId(max, allowDecimal)}${suffix ? ` ${suffix}` : ''}.`
      return ''
    },
    [min, max, allowDecimal, suffix],
  )

  function sanitize(raw: string): string {
    let s = raw
    let negative = false
    if (allowNegative && s.trimStart().startsWith('-')) negative = true
    s = s.replace(/[^0-9.,]/g, '')
    if (allowDecimal) {
      // Satu pemisah desimal saja; koma/titik pertama dipertahankan.
      const firstSep = s.search(/[.,]/)
      if (firstSep >= 0) {
        const intPart = s.slice(0, firstSep)
        const fracPart = s.slice(firstSep + 1).replace(/[.,]/g, '').slice(0, 2)
        s = `${intPart},${fracPart}`
      }
    } else {
      s = s.replace(/[.,]/g, '')
    }
    // Strip nol depan (tetapi "0" tunggal / "0,5" tetap sah).
    s = s.replace(/^0+(?=\d)/, '')
    if (negative) s = `-${s}`
    return s
  }

  function emitParsed(raw: string) {
    const parsed = parseText(raw)
    if (parsed === null) {
      onChangeRef.current(null)
      return
    }
    onChangeRef.current(roundStep(parsed))
  }

  function handleChange(rawValue: string) {
    const clean = sanitize(rawValue)
    setText(clean)
    const parsed = parseText(clean)
    setRangeError(parsed === null ? '' : rangeMessage(parsed))
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => emitParsed(clean), debounceMs)
  }

  function handleBlur() {
    setFocused(false)
    window.clearTimeout(timer.current)
    const parsed = parseText(text)
    if (parsed === null) {
      onChangeRef.current(null)
      setText('')
      setRangeError(optional ? '' : `${label} wajib diisi.`)
      return
    }
    const clamped = roundStep(Math.min(max, Math.max(min, parsed)))
    setText(formatId(clamped, allowDecimal))
    onChangeRef.current(clamped)
    setRangeError('')
  }

  const shownError = externalError ?? (rangeError || undefined)

  return (
    <label className="flex flex-col gap-1">
      <span className="lk-label">{label}</span>
      <span className="relative block">
        <input
          type="text"
          inputMode={allowDecimal || allowNegative ? 'decimal' : 'numeric'}
          autoComplete="off"
          className="lk-input font-mono"
          style={suffix ? { paddingRight: '3.2rem' } : undefined}
          value={text}
          disabled={disabled}
          aria-invalid={shownError ? true : undefined}
          aria-label={label}
          onFocus={() => setFocused(true)}
          onBlur={handleBlur}
          onChange={(e) => handleChange(e.target.value)}
        />
        {suffix && (
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 font-mono text-xs font-bold text-ink/50">
            {suffix}
          </span>
        )}
      </span>
      {shownError ? (
        <span className="text-xs font-semibold text-coral">{shownError}</span>
      ) : hint ? (
        <span className="text-xs text-ink/55">{hint}</span>
      ) : null}
    </label>
  )
}

/* ================= Toast ================= */

interface ToastItem { id: number; kind: 'ok' | 'error'; message: string }
const ToastContext = createContext<(kind: 'ok' | 'error', message: string) => void>(() => {})

export function useToast() {
  return useContext(ToastContext)
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const push = useCallback((kind: 'ok' | 'error', message: string) => {
    const id = Date.now() + Math.random()
    setToasts((prev) => [...prev.slice(-3), { id, kind, message }])
    window.setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4500)
  }, [])
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="no-print pointer-events-none fixed right-3 bottom-3 z-[70] flex w-[min(92vw,360px)] flex-col gap-2" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`animate-toast pointer-events-auto flex items-start gap-2 rounded-md border-2 px-3.5 py-3 text-sm font-semibold shadow-[4px_4px_0_#0e3b33] ${
              t.kind === 'ok' ? 'border-ink bg-mint-soft text-pine' : 'border-coral bg-[#fdeee9] text-[#8f2f12]'
            }`}
          >
            {t.kind === 'ok' ? <CheckCircle2 size={18} className="mt-0.5 shrink-0" /> : <TriangleAlert size={18} className="mt-0.5 shrink-0" />}
            <span className="flex-1">{t.message}</span>
            <button
              className="shrink-0 rounded p-0.5 hover:bg-black/10"
              aria-label="Tutup pesan"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
            >
              <X size={15} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

/* ================= Modal & konfirmasi ================= */

export function Modal({
  title, onClose, children, wide = false,
}: {
  title: string; onClose: () => void; children: ReactNode; wide?: boolean
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/55 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`animate-rise max-h-[92dvh] w-full overflow-y-auto rounded-t-xl border-2 border-ink bg-cream shadow-[6px_6px_0_#0e3b33] sm:rounded-lg ${wide ? 'max-w-3xl' : 'max-w-lg'}`}>
        <div className="sticky top-0 flex items-center justify-between gap-3 border-b-2 border-ink bg-cream px-5 py-3.5">
          <h3 className="font-display text-lg font-extrabold tracking-wide uppercase">{title}</h3>
          <button className="lk-btn lk-btn-ghost lk-btn-sm" onClick={onClose} aria-label="Tutup">
            <X size={16} />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}

export function ConfirmDialog({
  title, message, confirmLabel, danger = true, pending = false, onConfirm, onCancel, children,
}: {
  title: string; message: string; confirmLabel: string; danger?: boolean
  pending?: boolean; onConfirm: () => void; onCancel: () => void; children?: ReactNode
}) {
  return (
    <Modal title={title} onClose={onCancel}>
      <p className="text-sm leading-relaxed text-ink/80">{message}</p>
      {children}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button className="lk-btn lk-btn-ghost" onClick={onCancel} disabled={pending}>Batal</button>
        <button
          className={`lk-btn ${danger ? 'lk-btn-coral' : 'lk-btn-primary'}`}
          onClick={onConfirm}
          disabled={pending}
        >
          {pending ? 'Memproses…' : confirmLabel}
        </button>
      </div>
    </Modal>
  )
}

/* ================= Badge & status ================= */

const STAGE_CLASS: Record<string, string> = {
  diterima: 'bg-sand text-ink',
  antri_cuci: 'bg-[#fdeec9] text-[#7a4d0a]',
  dicuci: 'bg-[#d9ecf7] text-[#14506e]',
  setrika_lipat: 'bg-[#e7ddf7] text-[#4a2d7a]',
  siap_diambil: 'bg-mint text-ink',
  selesai: 'bg-ink text-mint',
}

export function StageBadge({ stage, status }: { stage: string; status?: string }) {
  if (status === 'dibatalkan') {
    return <span className="lk-badge bg-[#fdeee9] text-[#9c3312]">Dibatalkan</span>
  }
  return (
    <span className={`lk-badge ${STAGE_CLASS[stage] ?? 'bg-sand text-ink'}`}>
      {STAGE_LABEL[stage] ?? stage}
    </span>
  )
}

export function PaymentBadge({ status }: { status: string }) {
  const cls =
    status === 'lunas' ? 'bg-mint-soft text-pine'
    : status === 'dp' ? 'bg-[#fdeec9] text-[#7a4d0a]'
    : 'bg-[#fdeee9] text-[#9c3312]'
  return <span className={`lk-badge ${cls}`}>{PAYMENT_STATUS_LABEL[status] ?? status}</span>
}

export function PickupBadge({ status }: { status: string }) {
  const cls =
    status === 'menunggu' ? 'bg-[#fdeec9] text-[#7a4d0a]'
    : status === 'dikonfirmasi' ? 'bg-[#d9ecf7] text-[#14506e]'
    : status === 'kurir_berangkat' ? 'bg-[#e7ddf7] text-[#4a2d7a]'
    : status === 'selesai' || status === 'terkonversi' ? 'bg-mint-soft text-pine'
    : 'bg-[#fdeee9] text-[#9c3312]'
  return <span className={`lk-badge ${cls}`}>{PICKUP_STATUS_LABEL[status] ?? status}</span>
}

export function OpenBadge({ open }: { open: boolean }) {
  return (
    <span className={`lk-badge ${open ? 'bg-mint text-ink' : 'bg-sand text-ink/60'}`}>
      <span className={`h-2 w-2 rounded-full ${open ? 'bg-moss' : 'bg-coral'}`} aria-hidden="true" />
      {open ? 'Buka' : 'Tutup'}
    </span>
  )
}

/* ================= Skeleton, kosong, paginasi ================= */

export function SkeletonCard({ className = '' }: { className?: string }) {
  return <div className={`skeleton rounded-md ${className}`} aria-hidden="true" />
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Memuat data">
      <SkeletonCard className="h-9 w-full" />
      {Array.from({ length: rows }).map((_, i) => (
        <SkeletonCard key={i} className="h-11 w-full" />
      ))}
    </div>
  )
}

export function EmptyState({ title, message }: { title: string; message: string }) {
  return (
    <div className="px-4 py-10 text-center">
      <p className="font-display text-lg font-extrabold tracking-wide uppercase">{title}</p>
      <p className="mx-auto mt-1.5 max-w-sm text-sm text-ink/65">{message}</p>
    </div>
  )
}

export function Pagination({
  page, lastPage, total, onPage,
}: {
  page: number; lastPage: number; total: number; onPage: (p: number) => void
}) {
  if (lastPage <= 1) {
    return total > 0 ? <p className="mt-3 font-mono text-xs text-ink/55">{total} data</p> : null
  }
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
      <p className="font-mono text-xs text-ink/55">
        Halaman {page} dari {lastPage} · {total} data
      </p>
      <div className="flex gap-1.5">
        <button className="lk-btn lk-btn-ghost lk-btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Sebelumnya
        </button>
        <button className="lk-btn lk-btn-ghost lk-btn-sm" disabled={page >= lastPage} onClick={() => onPage(page + 1)}>
          Berikutnya
        </button>
      </div>
    </div>
  )
}

/** Field teks biasa dengan label & error. */
export function TextField({
  label, value, onChange, placeholder, error, hint, type = 'text', inputMode, autoComplete, disabled,
}: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string
  error?: string; hint?: string; type?: string; inputMode?: 'tel' | 'email' | 'text'
  autoComplete?: string; disabled?: boolean
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="lk-label">{label}</span>
      <input
        type={type}
        className="lk-input"
        value={value}
        placeholder={placeholder}
        inputMode={inputMode}
        autoComplete={autoComplete}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {error ? (
        <span className="text-xs font-semibold text-coral">{error}</span>
      ) : hint ? (
        <span className="text-xs text-ink/55">{hint}</span>
      ) : null}
    </label>
  )
}

export function SectionTitle({ no, title, right }: { no: string; title: string; right?: ReactNode }) {
  return (
    <div className="mb-5 flex items-center gap-3">
      <span className="font-mono text-sm font-bold text-moss">{no}</span>
      <h2 className="font-display text-xl font-extrabold tracking-wide uppercase sm:text-2xl">{title}</h2>
      <span className="h-0.5 flex-1 bg-ink" aria-hidden="true" />
      {right}
    </div>
  )
}
