import { useState, type ComponentType } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  BarChart3, ClipboardList, Gift, Home, LayoutDashboard, LogOut, MapPin,
  MessageCircle, PackageSearch, Settings, ShieldCheck, Store, Truck, Users,
  WashingMachine,
} from 'lucide-react'
import { ApiError, api } from './api'
import { ToastProvider } from './ui'
import type { AdminRoute, PublicRoute } from './routes'
import HomeView from './public/HomeView'
import TrackView from './public/TrackView'
import PickupView from './public/PickupView'
import PointsView from './public/PointsView'
import DashboardView from './admin/DashboardView'
import OrdersView from './admin/OrdersView'
import PickupsView from './admin/PickupsView'
import ServicesView from './admin/ServicesView'
import OutletsView from './admin/OutletsView'
import CustomersView from './admin/CustomersView'
import ReportsView from './admin/ReportsView'
import SettingsView from './admin/SettingsView'

type TopTab = PublicRoute | 'admin'

const PUBLIC_NAV: { key: PublicRoute; label: string; short: string; icon: ComponentType<{ size?: number }> }[] = [
  { key: 'beranda', label: 'Beranda', short: 'Beranda', icon: Home },
  { key: 'lacak', label: 'Lacak', short: 'Lacak', icon: PackageSearch },
  { key: 'jemput', label: 'Antar-Jemput', short: 'Jemput', icon: Truck },
  { key: 'poin', label: 'Cek Poin', short: 'Poin', icon: Gift },
]

const ADMIN_NAV: { key: AdminRoute; label: string; icon: ComponentType<{ size?: number }> }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'order', label: 'Order', icon: ClipboardList },
  { key: 'jemput', label: 'Antar-Jemput', icon: Truck },
  { key: 'layanan', label: 'Layanan', icon: WashingMachine },
  { key: 'outlet', label: 'Outlet', icon: Store },
  { key: 'pelanggan', label: 'Pelanggan', icon: Users },
  { key: 'laporan', label: 'Laporan', icon: BarChart3 },
  { key: 'pengaturan', label: 'Pengaturan', icon: Settings },
]

function LoginView() {
  const queryClient = useQueryClient()
  const [email, setEmail] = useState(import.meta.env.DEV ? 'admin@laundryku.test' : '')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  const login = useMutation({
    mutationFn: () => api.login(email.trim(), password),
    onSuccess: () => {
      setError('')
      setPassword('')
      queryClient.invalidateQueries({ queryKey: ['me'] })
    },
    onError: (e: Error) => {
      if (e instanceof ApiError && e.status === 401) {
        setError('Email atau kata sandi salah. Periksa kembali lalu coba lagi.')
      } else if (e instanceof ApiError && e.status === 429) {
        setError('Terlalu banyak percobaan masuk. Akun dikunci sementara — tunggu satu menit lalu coba lagi.')
      } else {
        setError(e.message)
      }
    },
  })

  return (
    <form
      className="lk-card animate-rise mx-auto grid max-w-3xl overflow-hidden md:grid-cols-2"
      onSubmit={(e) => { e.preventDefault(); login.mutate() }}
    >
      <div className="clothesline relative hidden min-h-72 bg-ink md:block">
        <div className="absolute bottom-5 left-5 text-paper">
          <p className="font-display text-3xl leading-none font-black tracking-wide uppercase">LaundryKu</p>
          <p className="mt-1 font-mono text-[10px] font-bold tracking-[0.22em] text-mint uppercase">Panel Admin</p>
        </div>
      </div>
      <div className="space-y-3.5 p-6">
        <h2 className="font-display text-2xl font-extrabold tracking-wide uppercase">Masuk Admin</h2>
        <p className="text-sm text-ink/70">
          Kelola order, antar-jemput, layanan, outlet, poin pelanggan, dan laporan dari satu panel.
        </p>
        <label className="block">
          <span className="lk-label mb-1.5 block">Email</span>
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            autoComplete="username"
            inputMode="email"
            className="lk-input"
            aria-invalid={error ? true : undefined}
          />
        </label>
        <label className="block">
          <span className="lk-label mb-1.5 block">Kata sandi</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Kata sandi"
            autoComplete="current-password"
            className="lk-input"
            aria-invalid={error ? true : undefined}
          />
        </label>
        {error && <p className="lk-alert-error">{error}</p>}
        <button className="lk-btn lk-btn-ink w-full py-3 font-display tracking-wide uppercase" disabled={login.isPending || !email || !password}>
          {login.isPending ? 'Memproses…' : 'Masuk'}
        </button>
        {import.meta.env.DEV && (
          <p className="font-mono text-[11px] text-ink/50">
            Khusus pengembangan lokal: admin@laundryku.test / password
          </p>
        )}
      </div>
    </form>
  )
}

function AdminView({ userName, onLogout }: { userName: string; onLogout: () => void }) {
  const [tab, setTab] = useState<AdminRoute>('dashboard')
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null)

  function openOrder(id: number) {
    setSelectedOrderId(id)
    setTab('order')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-2xl font-extrabold tracking-wide uppercase">
          <ShieldCheck size={24} className="text-moss" /> Panel Admin
        </h2>
        <div className="flex items-center gap-3">
          <span className="hidden font-mono text-xs text-ink/60 sm:inline">Masuk sebagai {userName}</span>
          <button onClick={onLogout} className="lk-btn lk-btn-ghost lk-btn-sm">
            <LogOut size={15} /> Keluar
          </button>
        </div>
      </div>

      <nav
        className="flex gap-1 overflow-x-auto rounded-md border-2 border-ink bg-cream p-1"
        aria-label="Menu admin"
      >
        {ADMIN_NAV.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            aria-pressed={tab === key}
            className={`flex min-h-[40px] shrink-0 items-center gap-1.5 rounded px-3 py-2 font-display text-xs font-bold tracking-wide whitespace-nowrap uppercase transition-colors sm:text-sm ${
              tab === key ? 'bg-ink text-mint' : 'text-ink hover:bg-sand'
            }`}
          >
            <Icon size={15} /> {label}
          </button>
        ))}
      </nav>

      {tab === 'dashboard' && <DashboardView />}
      {tab === 'order' && <OrdersView selectedOrderId={selectedOrderId} onSelectOrder={setSelectedOrderId} />}
      {tab === 'jemput' && <PickupsView onOpenOrder={openOrder} />}
      {tab === 'layanan' && <ServicesView />}
      {tab === 'outlet' && <OutletsView />}
      {tab === 'pelanggan' && <CustomersView />}
      {tab === 'laporan' && <ReportsView />}
      {tab === 'pengaturan' && <SettingsView />}
    </div>
  )
}

function AppShell() {
  const [tab, setTab] = useState<TopTab>('beranda')
  const queryClient = useQueryClient()
  const catalogQuery = useQuery({ queryKey: ['catalog'], queryFn: api.catalog })
  // Sesi admin hidup di cookie httpOnly; status login dicek ke server.
  const meQuery = useQuery({ queryKey: ['me'], queryFn: api.me, retry: false })
  const adminUser = meQuery.data?.user ?? null

  const logout = useMutation({
    mutationFn: () => api.logout(),
    onSettled: () => { queryClient.clear() },
  })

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
        {tab === 'lacak' && <TrackView />}
        {tab === 'jemput' && <PickupView />}
        {tab === 'poin' && <PointsView />}
        {tab === 'admin' && (
          <div className="mx-auto max-w-6xl px-3 py-8 sm:px-4">
            {adminUser ? (
              <AdminView userName={adminUser.name} onLogout={() => logout.mutate()} />
            ) : meQuery.isLoading ? (
              <p className="py-10 text-center font-mono text-sm text-ink/60">Memeriksa sesi…</p>
            ) : (
              <LoginView />
            )}
          </div>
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
