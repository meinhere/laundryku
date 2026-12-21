import { Suspense, lazy, useState, type ComponentType } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Gift, Home, MapPin, MessageCircle, PackageSearch, ShieldCheck, Truck,
} from 'lucide-react'
import { api, jedaRetrySabar, retrySabar } from './api'
import { ToastProvider } from './ui'
import type { PublicRoute } from './routes'
import HomeView from './public/HomeView'

// View selain beranda dan seluruh area admin dimuat malas: muatan awal
// publik hanya shell aplikasi dan beranda.
const TrackView = lazy(() => import('./public/TrackView'))
const PickupView = lazy(() => import('./public/PickupView'))
const PointsView = lazy(() => import('./public/PointsView'))
const AdminArea = lazy(() => import('./admin/AdminShell'))

function ViewFallback() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10" aria-busy="true">
      <div className="skeleton mb-4 h-8 w-56 rounded-md" />
      <div className="skeleton h-64 w-full rounded-lg" />
    </div>
  )
}

type TopTab = PublicRoute | 'admin'

const PUBLIC_NAV: { key: PublicRoute; label: string; short: string; icon: ComponentType<{ size?: number }> }[] = [
  { key: 'beranda', label: 'Beranda', short: 'Beranda', icon: Home },
  { key: 'lacak', label: 'Lacak', short: 'Lacak', icon: PackageSearch },
  { key: 'jemput', label: 'Antar-Jemput', short: 'Jemput', icon: Truck },
  { key: 'poin', label: 'Cek Poin', short: 'Poin', icon: Gift },
]

function AppShell() {
  const [tab, setTab] = useState<TopTab>('beranda')
  const catalogQuery = useQuery({ queryKey: ['catalog'], queryFn: api.catalog, retry: retrySabar, retryDelay: jedaRetrySabar })

  const businessName = catalogQuery.data?.settings.business_name ?? 'LaundryKu'
  const waDigits = (catalogQuery.data?.settings.whatsapp ?? '').replace(/\D/g, '')

  function navigatePublic(v: PublicRoute) {
    setTab(v)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="paper-tex min-h-screen font-sans text-ink">
      {/* ---------- TOPBAR ---------- */}
      <header className="no-print sticky top-0 z-40 border-b-2 border-ink bg-ink text-paper">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:px-4">
          <button
            onClick={() => navigatePublic('beranda')}
            className="flex min-w-0 items-center gap-2 text-left"
            aria-label="Ke beranda"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm bg-mint font-display text-lg font-black text-ink" aria-hidden="true">
              L
            </span>
            <span className="truncate font-display text-sm leading-none font-black tracking-wide uppercase min-[420px]:text-base sm:text-lg">
              {businessName}
              <span className="mt-0.5 hidden font-mono text-[9px] font-bold tracking-[0.22em] text-mint min-[420px]:block">
                Lacak · Jemput · Poin
              </span>
            </span>
          </button>
          <nav className="inline-flex shrink-0 overflow-hidden rounded-md border border-paper/35" aria-label="Navigasi utama">
            {PUBLIC_NAV.map(({ key, label, short, icon: Icon }) => (
              <button
                key={key}
                onClick={() => navigatePublic(key)}
                aria-pressed={tab === key}
                aria-label={label}
                className={`flex min-h-[40px] items-center gap-1.5 px-2 py-2 font-display text-xs font-bold tracking-wide uppercase transition-colors sm:px-3.5 sm:text-sm ${
                  tab === key ? 'bg-mint text-ink' : 'text-paper/80 hover:text-paper'
                }`}
              >
                <Icon size={15} />
                <span className="hidden sm:inline">{label}</span>
                <span className="hidden min-[420px]:inline sm:hidden">{short}</span>
              </button>
            ))}
            <button
              onClick={() => { setTab('admin'); window.scrollTo({ top: 0 }) }}
              aria-pressed={tab === 'admin'}
              aria-label="Admin"
              className={`flex min-h-[40px] items-center gap-1.5 px-2 py-2 font-display text-xs font-bold tracking-wide uppercase transition-colors sm:px-3.5 sm:text-sm ${
                tab === 'admin' ? 'bg-mint text-ink' : 'text-paper/80 hover:text-paper'
              }`}
            >
              <ShieldCheck size={15} /> <span className="hidden min-[420px]:inline">Admin</span>
            </button>
          </nav>
        </div>
      </header>

      <main>
        {tab === 'beranda' && <HomeView onNavigate={navigatePublic} />}
        {tab === 'lacak' && (
          <Suspense fallback={<ViewFallback />}><TrackView /></Suspense>
        )}
        {tab === 'jemput' && (
          <Suspense fallback={<ViewFallback />}><PickupView /></Suspense>
        )}
        {tab === 'poin' && (
          <Suspense fallback={<ViewFallback />}><PointsView /></Suspense>
        )}
        {tab === 'admin' && (
          <Suspense fallback={<ViewFallback />}><AdminArea /></Suspense>
        )}
      </main>

      {/* ---------- FOOTER ---------- */}
      <footer className="no-print mt-4 border-t-2 border-ink bg-ink text-paper">
        <div className="mx-auto flex max-w-6xl flex-wrap items-start justify-between gap-6 px-4 py-8">
          <div>
            <p className="font-display text-xl font-black tracking-wide uppercase">{businessName}</p>
            {(catalogQuery.data?.outlets ?? []).slice(0, 3).map((o) => (
              <p key={o.id} className="mt-1.5 flex items-center gap-1.5 text-sm text-paper/70">
                <MapPin size={14} className="shrink-0 text-mint" /> {o.name} — {o.address}
              </p>
            ))}
            <p className="mt-2 font-mono text-xs text-paper/50">Lacak dari kode nota · Antar-jemput terjadwal · Poin per kg</p>
          </div>
          {waDigits && (
            <a href={`https://wa.me/${waDigits}`} target="_blank" rel="noreferrer" className="lk-btn lk-btn-mint">
              <MessageCircle size={16} /> Chat Admin
            </a>
          )}
        </div>
        <div className="border-t border-paper/15">
          <p className="mx-auto max-w-6xl px-4 py-3 font-mono text-[11px] text-paper/45">
            {businessName} — sistem operasional laundry. Nama usaha, tarif, dan nomor WhatsApp diatur lewat panel admin.
          </p>
        </div>
      </footer>
    </div>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <AppShell />
    </ToastProvider>
  )
}
