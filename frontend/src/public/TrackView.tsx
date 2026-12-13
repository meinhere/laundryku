import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  Ban, Check, Clock, MapPin, PackageSearch, RotateCcw, Search, Sparkles,
} from 'lucide-react'
import {
  DELIVERY_LABEL, api, formatQty, formatTanggal, formatTanggalJam, rupiah,
  type TrackOrder,
} from '../api'
import { PaymentBadge, SectionTitle, SkeletonCard, StageBadge } from '../ui'

function TrackSkeleton() {
  return (
    <div aria-busy="true" aria-label="Melacak nota">
      <SkeletonCard className="mb-4 h-24 w-full" />
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <SkeletonCard className="h-80 w-full" />
        <SkeletonCard className="h-80 w-full" />
      </div>
    </div>
  )
}

function Timeline({ order }: { order: TrackOrder }) {
  const currentIdx = order.stages.findIndex((s) => s.key === order.stage)
  return (
    <ol className="timeline space-y-0">
      {order.stages.map((s, i) => {
        const done = s.at !== null
        const isCurrent = i === currentIdx && order.status !== 'dibatalkan'
        return (
          <li key={s.key} className="relative flex gap-4 pb-6 last:pb-0">
            <span
              className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 ${
                done
                  ? 'border-ink bg-mint text-ink'
                  : 'border-ink/30 bg-cream text-ink/35'
              } ${isCurrent ? 'shadow-[2px_2px_0_#0e3b33]' : ''}`}
              aria-hidden="true"
            >
              {done ? <Check size={15} strokeWidth={3} /> : <Clock size={14} />}
            </span>
            <div className="min-w-0 pt-0.5">
              <p className={`font-display text-base font-extrabold tracking-wide uppercase ${done ? '' : 'text-ink/40'}`}>
                {s.label}
                {isCurrent && order.stage !== 'selesai' && (
                  <span className="lk-badge ml-2 bg-mint text-ink normal-case">Sedang di tahap ini</span>
                )}
              </p>
              <p className="mt-0.5 font-mono text-xs text-ink/60">
                {s.at ? formatTanggalJam(s.at) : 'Belum tercapai'}
              </p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

function ResultPanel({ order }: { order: TrackOrder }) {
  return (
    <div className="animate-rise grid items-start gap-5 lg:grid-cols-[1fr_340px]">
      <section className="lk-card p-5 sm:p-6" aria-label="Tahap cucian">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="lk-label">Kode nota</p>
            <p className="font-mono text-2xl font-bold tracking-wider">{order.code}</p>
          </div>
          <StageBadge stage={order.stage} status={order.status} />
        </div>

        {order.status === 'dibatalkan' && (
          <p className="lk-alert-error mt-4 flex items-start gap-2">
            <Ban size={17} className="mt-0.5 shrink-0" />
            Order ini dibatalkan. Hubungi outlet untuk info lebih lanjut.
          </p>
        )}
        {order.stage === 'siap_diambil' && order.status !== 'dibatalkan' && (
          <p className="lk-alert-ok mt-4 flex items-start gap-2">
            <Sparkles size={17} className="mt-0.5 shrink-0" />
            Cucianmu sudah siap! {order.delivery_type === 'antar' ? 'Kurir akan mengantar sesuai jadwal.' : 'Silakan ambil di outlet dengan menunjukkan kode nota ini.'}
          </p>
        )}

        <div className="receipt-sep mt-5 pt-5">
          <Timeline order={order} />
        </div>
      </section>

      <aside className="lk-card p-5" aria-label="Ringkasan order">
        <h3 className="font-display text-base font-extrabold tracking-wide uppercase">Ringkasan</h3>
        <dl className="mt-3 space-y-2.5 text-sm">
          <div className="flex justify-between gap-3"><dt className="text-ink/60">Nama</dt><dd className="text-right font-semibold">{order.masked_name}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-ink/60">WhatsApp</dt><dd className="font-mono text-right font-semibold">{order.masked_wa}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-ink/60">Outlet</dt><dd className="text-right font-semibold">{order.outlet_name}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-ink/60">Layanan</dt><dd className="text-right font-semibold">{order.service_name}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-ink/60">Jumlah</dt><dd className="font-mono text-right font-semibold">{formatQty(order.qty, order.unit)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-ink/60">Serah terima</dt><dd className="text-right font-semibold">{DELIVERY_LABEL[order.delivery_type] ?? order.delivery_type}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-ink/60">Diterima</dt><dd className="text-right font-semibold">{formatTanggal(order.received_at)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-ink/60">Estimasi selesai</dt><dd className="text-right font-semibold">{formatTanggal(order.estimated_at)}</dd></div>
        </dl>
        <div className="receipt-sep mt-4 space-y-2 pt-4 font-mono text-sm">
          <p className="flex justify-between"><span className="text-ink/60">Total</span><span className="font-bold">{rupiah(order.total)}</span></p>
          <p className="flex justify-between"><span className="text-ink/60">Sudah bayar</span><span className="font-bold">{rupiah(order.paid_amount)}</span></p>
          <p className="flex justify-between"><span className="text-ink/60">Sisa</span><span className="font-bold">{rupiah(order.remaining)}</span></p>
          <p className="flex items-center justify-between"><span className="text-ink/60">Status bayar</span><PaymentBadge status={order.payment_status} /></p>
        </div>
        <p className="mt-4 flex items-start gap-1.5 text-xs leading-relaxed text-ink/60">
          <MapPin size={13} className="mt-0.5 shrink-0" />
          Nama dan nomor WhatsApp disamarkan demi privasi. Tunjukkan kode nota saat mengambil cucian.
        </p>
      </aside>
    </div>
  )
}

export default function TrackView() {
  const catalogQuery = useQuery({ queryKey: ['catalog'], queryFn: api.catalog })
  const [code, setCode] = useState('')
  const [error, setError] = useState('')

  const track = useMutation({
    mutationFn: (c: string) => api.track(c),
    onSuccess: () => setError(''),
    onError: (e: Error) => setError(e.message),
  })

  const exampleCode = catalogQuery.data?.settings.example_tracking_code

  function submit(c: string) {
    const clean = c.trim().toUpperCase()
    if (!clean) {
      setError('Masukkan kode nota terlebih dahulu.')
      return
    }
    setError('')
    track.mutate(clean)
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <SectionTitle no="01" title="Lacak Cucian" />
      <p className="mb-6 max-w-2xl text-sm leading-relaxed text-ink/75 sm:text-base">
        Masukkan kode nota yang tertera pada nota fisik atau pesan WhatsApp dari outlet
        (format <span className="font-mono font-bold">LK-XXXXXXXX</span>) untuk melihat tahap cucianmu secara real-time.
      </p>

      <form
        className="lk-card mb-6 p-5"
        onSubmit={(e) => { e.preventDefault(); submit(code) }}
      >
        <label className="flex flex-col gap-1">
          <span className="lk-label">Kode nota</span>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              className="lk-input flex-1 font-mono text-base tracking-widest uppercase"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="LK-XXXXXXXX"
              autoComplete="off"
              aria-invalid={error ? true : undefined}
            />
            <button type="submit" className="lk-btn lk-btn-primary font-display tracking-wide uppercase" disabled={track.isPending}>
              <Search size={16} /> {track.isPending ? 'Melacak…' : 'Lacak'}
            </button>
          </div>
        </label>
        {error && (
          <p className="lk-alert-error mt-3 flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <button type="button" className="lk-btn lk-btn-ghost lk-btn-sm" onClick={() => submit(code)} disabled={track.isPending}>
              <RotateCcw size={13} /> Coba lagi
            </button>
          </p>
        )}
        {exampleCode && (
          <p className="mt-3 text-sm text-ink/65">
            Belum punya nota?{' '}
            <button
              type="button"
              className="font-bold text-moss underline decoration-2 underline-offset-2 hover:text-pine"
              onClick={() => { setCode(exampleCode); submit(exampleCode) }}
            >
              Coba kode contoh <span className="font-mono">{exampleCode}</span>
            </button>
          </p>
        )}
      </form>

      {track.isPending ? (
        <TrackSkeleton />
      ) : track.data?.order ? (
        <ResultPanel order={track.data.order} />
      ) : (
        <div className="lk-card-flat px-4 py-12 text-center">
          <PackageSearch className="mx-auto mb-3 text-moss" size={36} />
          <p className="font-display text-lg font-extrabold tracking-wide uppercase">Hasil lacak muncul di sini</p>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-ink/65">
            Kamu akan melihat enam tahap cucian beserta waktu setiap tahap, estimasi selesai, dan sisa pembayaran.
          </p>
        </div>
      )}
    </div>
  )
}
