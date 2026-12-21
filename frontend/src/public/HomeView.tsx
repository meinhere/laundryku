import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight, Clock, Gift, MapPin, MessageCircle, PackageSearch,
  Phone, RotateCcw, Shirt, TriangleAlert, Truck,
} from 'lucide-react'
import { ApiError, api, formatJam, formatQty, rupiah } from '../api'
import { OpenBadge, SectionTitle, SkeletonCard } from '../ui'
import type { PublicRoute } from '../routes'

function CatalogSectionsSkeleton({ waking }: { waking: boolean }) {
  return (
    <div aria-busy="true">
      <SkeletonCard className="mb-3 h-8 w-56" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => <SkeletonCard key={i} className="h-36 w-full" />)}
      </div>
      <SkeletonCard className="mt-10 mb-3 h-8 w-48" />
      <div className="grid gap-4 sm:grid-cols-2">
        {[0, 1].map((i) => <SkeletonCard key={i} className="h-32 w-full" />)}
      </div>
      {waking && (
        <p className="mt-4 flex items-center gap-2 font-mono text-xs text-ink/60" aria-live="polite">
          <Clock size={14} className="shrink-0" /> Server sedang bangun, katalog dimuat sebentar lagi…
        </p>
      )}
    </div>
  )
}

function StatSkeleton() {
  return <span className="skeleton inline-block h-9 w-16 rounded-md align-middle" aria-hidden="true" />
}

export default function HomeView({ onNavigate }: { onNavigate: (v: PublicRoute) => void }) {
  const catalogQuery = useQuery({ queryKey: ['catalog'], queryFn: api.catalog })

  // Hero tampil seketika dari fallback; angka katalog menyusul tanpa
  // menahan heading, CTA, dan struktur halaman saat server bangun.
  const ready = catalogQuery.data !== undefined
  const settings = catalogQuery.data?.settings
  const outlets = catalogQuery.data?.outlets ?? []
  const services = catalogQuery.data?.services ?? []
  const openCount = outlets.filter((o) => o.is_open_now).length
  const minPrice = services.length ? Math.min(...services.map((s) => s.price)) : null
  const waDigits = (settings?.whatsapp ?? '').replace(/\D/g, '')

  const [waking, setWaking] = useState(false)
  const [wasPending, setWasPending] = useState(catalogQuery.isPending)
  if (catalogQuery.isPending !== wasPending) {
    setWasPending(catalogQuery.isPending)
    if (!catalogQuery.isPending) setWaking(false)
  }
  useEffect(() => {
    if (!catalogQuery.isPending) return
    const t = window.setTimeout(() => setWaking(true), 3000)
    return () => window.clearTimeout(t)
  }, [catalogQuery.isPending])

  return (
    <>
      {/* ---------- HERO ---------- */}
      <section className="clothesline relative overflow-hidden bg-ink text-paper">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:py-20">
          <p className="animate-rise font-mono text-xs font-bold tracking-[0.25em] text-mint uppercase">
            Laundry Antar-Jemput & Lacak Nota
          </p>
          <h1
            className="animate-rise mt-3 max-w-3xl font-display text-5xl leading-[0.95] font-black tracking-tight uppercase sm:text-7xl"
            style={{ animationDelay: '80ms' }}
          >
            {settings?.business_name ?? 'LaundryKu'}
          </h1>
          <p className="animate-rise mt-4 max-w-xl text-base leading-relaxed text-paper/85 sm:text-lg" style={{ animationDelay: '160ms' }}>
            Titip cucian, pantau tahapnya dari kode nota, dan minta jemput tanpa antre di outlet.
            Setiap kilogram yang selesai jadi poin yang bisa ditukar gratis cuci.
          </p>

          <dl className="animate-rise mt-10 flex flex-wrap gap-x-10 gap-y-6" style={{ animationDelay: '240ms' }}>
            <div className="border-l-2 border-mint pl-3">
              <dd className="font-mono text-3xl font-bold text-mint sm:text-4xl">{ready ? `${openCount}/${outlets.length}` : <StatSkeleton />}</dd>
              <dt className="mt-1 text-[11px] font-bold tracking-[0.14em] text-paper/70 uppercase">Outlet sedang buka</dt>
            </div>
            <div className="border-l-2 border-mint pl-3">
              <dd className="font-mono text-3xl font-bold text-mint sm:text-4xl">{ready ? (minPrice !== null ? rupiah(minPrice) : '—') : <StatSkeleton />}</dd>
              <dt className="mt-1 text-[11px] font-bold tracking-[0.14em] text-paper/70 uppercase">Harga mulai dari</dt>
            </div>
            <div className="border-l-2 border-mint pl-3">
              <dd className="font-mono text-3xl font-bold text-mint sm:text-4xl">{ready ? `${settings!.points_per_kg} poin` : <StatSkeleton />}</dd>
              <dt className="mt-1 text-[11px] font-bold tracking-[0.14em] text-paper/70 uppercase">Per kg selesai</dt>
            </div>
          </dl>

          <div className="animate-rise mt-10 flex flex-wrap gap-3" style={{ animationDelay: '320ms' }}>
            <button className="lk-btn lk-btn-mint font-display tracking-wide uppercase" onClick={() => onNavigate('lacak')}>
              <PackageSearch size={17} /> Lacak cucian
            </button>
            <button className="lk-btn lk-btn-ghost font-display tracking-wide uppercase" onClick={() => onNavigate('jemput')}>
              <Truck size={17} /> Pesan antar-jemput
            </button>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-10">
        {catalogQuery.isPending ? (
          <CatalogSectionsSkeleton waking={waking} />
        ) : catalogQuery.isError ? (
          <div className="lk-card mx-auto max-w-md p-6 text-center">
            <TriangleAlert className="mx-auto mb-3 text-coral" size={36} />
            <h2 className="font-display text-xl font-extrabold uppercase">Katalog belum bisa dimuat</h2>
            <p className="mt-2 text-sm text-ink/70">{(catalogQuery.error as ApiError).message}</p>
            {(catalogQuery.error as ApiError).isNetwork && (
              <p className="mt-2 text-sm font-semibold text-ink/80">
                Server demo mungkin sedang bangun, tunggu beberapa detik lalu coba lagi.
              </p>
            )}
            <button className="lk-btn lk-btn-mint mt-4" onClick={() => catalogQuery.refetch()}>
              <RotateCcw size={16} /> Coba lagi
            </button>
          </div>
        ) : (
          <>
        {/* ---------- LAYANAN ---------- */}
        <section aria-label="Layanan">
          <SectionTitle no="01" title="Layanan & Harga" />
          {services.length === 0 ? (
            <div className="lk-card-flat">
              <p className="px-4 py-10 text-center text-sm text-ink/65">Belum ada layanan aktif. Hubungi admin untuk info harga.</p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {services.map((s) => (
                <article key={s.id} className="lk-card flex flex-col p-5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex h-10 w-10 items-center justify-center rounded-md border-2 border-ink bg-mint-soft" aria-hidden="true">
                      <Shirt size={20} className="text-pine" />
                    </span>
                    {s.is_redeem_reference && (
                      <span className="lk-badge bg-mint text-ink"><Gift size={12} /> Acuan tukar poin</span>
                    )}
                  </div>
                  <h3 className="mt-3 font-display text-lg leading-tight font-extrabold tracking-wide uppercase">{s.name}</h3>
                  <p className="mt-2 font-mono text-2xl font-bold">
                    {rupiah(s.price)}
                    <span className="text-sm font-semibold text-ink/55"> /{s.unit}</span>
                  </p>
                  <p className="mt-1.5 flex items-center gap-1.5 text-sm text-ink/70">
                    <Clock size={14} className="text-moss" />
                    Selesai ±{s.duration_days} hari
                  </p>
                  <div className="receipt-sep mt-4 pt-3">
                    <button
                      className="lk-btn lk-btn-ghost lk-btn-sm w-full"
                      onClick={() => onNavigate('jemput')}
                    >
                      Jemput layanan ini <ArrowRight size={14} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="lk-card-flat p-4">
              <p className="lk-label">Ongkos antar</p>
              <p className="mt-1 font-mono text-lg font-bold">{rupiah(settings!.delivery_fee)}</p>
              <p className="text-xs text-ink/60">Gratis untuk layanan kg mulai {formatQty(settings!.free_delivery_min_kg, 'kg')}.</p>
            </div>
            <div className="lk-card-flat p-4">
              <p className="lk-label">Poin loyalti</p>
              <p className="mt-1 font-mono text-lg font-bold">{settings!.points_per_kg} poin/kg</p>
              <p className="text-xs text-ink/60">Dihitung dari kg utuh setiap order kg selesai.</p>
            </div>
            <div className="lk-card-flat p-4">
              <p className="lk-label">Tukar poin</p>
              <p className="mt-1 font-mono text-lg font-bold">{settings!.redeem_points} poin → {formatQty(settings!.redeem_kg, 'kg')}</p>
              <p className="text-xs text-ink/60">Diskon sebesar harga layanan acuan tukar.</p>
            </div>
          </div>
        </section>

        {/* ---------- OUTLET ---------- */}
        <section className="mt-14" aria-label="Outlet">
          <SectionTitle
            no="02"
            title="Outlet Kami"
            right={waDigits ? (
              <a className="lk-btn lk-btn-mint lk-btn-sm" href={`https://wa.me/${waDigits}`} target="_blank" rel="noreferrer">
                <MessageCircle size={14} /> Chat admin
              </a>
            ) : undefined}
          />
          {outlets.length === 0 ? (
            <div className="lk-card-flat">
              <p className="px-4 py-10 text-center text-sm text-ink/65">Belum ada outlet aktif.</p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {outlets.map((o) => (
                <article key={o.id} className="lk-card p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-lg font-extrabold tracking-wide uppercase">{o.name}</h3>
                    <OpenBadge open={o.is_open_now} />
                  </div>
                  <p className="mt-2.5 flex items-start gap-1.5 text-sm text-ink/75">
                    <MapPin size={15} className="mt-0.5 shrink-0 text-moss" /> {o.address}
                  </p>
                  <p className="mt-1.5 flex items-center gap-1.5 text-sm text-ink/75">
                    <Clock size={15} className="shrink-0 text-moss" />
                    Buka {formatJam(o.open_time)}–{formatJam(o.close_time)} WIB
                  </p>
                  {o.phone && (
                    <p className="mt-1.5 flex items-center gap-1.5 text-sm text-ink/75">
                      <Phone size={15} className="shrink-0 text-moss" />
                      <span className="font-mono">{o.phone}</span>
                    </p>
                  )}
                  <div className="receipt-sep mt-4 flex flex-wrap gap-2 pt-3">
                    <button className="lk-btn lk-btn-primary lk-btn-sm" onClick={() => onNavigate('jemput')}>
                      <Truck size={14} /> Minta jemput di sini
                    </button>
                    <button className="lk-btn lk-btn-ghost lk-btn-sm" onClick={() => onNavigate('lacak')}>
                      <PackageSearch size={14} /> Lacak nota
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

          </>
        )}

        {/* ---------- CARA KERJA ---------- */}
        <section className="mt-14" aria-label="Cara kerja">
          <SectionTitle no="03" title="Cara Kerjanya" />
          <div className="grid gap-8 md:grid-cols-3">
            {[
              {
                no: '01', title: 'Titip atau minta jemput',
                body: 'Datang ke outlet terdekat, atau isi formulir antar-jemput dan pilih jam yang masih tersedia. Kurir datang sesuai slot pilihanmu.',
              },
              {
                no: '02', title: 'Pantau dari kode nota',
                body: 'Setiap order punya kode nota unik. Masukkan kodenya di halaman Lacak untuk melihat tahap cucianmu dari diterima sampai siap diambil.',
              },
              {
                no: '03', title: 'Kumpulkan poin',
                body: ready
                  ? `Order kg yang selesai memberi ${settings!.points_per_kg} poin per kg utuh. Kumpulkan ${settings!.redeem_points} poin untuk menukar ${formatQty(settings!.redeem_kg, 'kg')} gratis.`
                  : 'Order kg yang selesai memberi poin per kg utuh. Kumpulkan poinnya untuk menukar gratis cuci.',
              },
            ].map((step) => (
              <div key={step.no} className="border-t-2 border-ink pt-4">
                <span className="font-mono text-4xl font-bold text-moss">{step.no}</span>
                <h3 className="mt-2 font-display text-lg font-extrabold tracking-wide uppercase">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink/75">{step.body}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  )
}
