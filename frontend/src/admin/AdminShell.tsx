import { useState, type ComponentType } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  BarChart3, ClipboardList, LayoutDashboard, LogOut, Settings, ShieldCheck,
  Store, Truck, Users, WashingMachine,
} from 'lucide-react'
import { ApiError, api } from '../api'
import type { AdminRoute } from '../routes'
import DashboardView from './DashboardView'
import OrdersView from './OrdersView'
import PickupsView from './PickupsView'
import ServicesView from './ServicesView'
import OutletsView from './OutletsView'
import CustomersView from './CustomersView'
import ReportsView from './ReportsView'
import SettingsView from './SettingsView'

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

/**
 * Area admin dimuat malas sebagai satu chunk: pengunjung publik tidak
 * mengunduh panel admin, dan query sesi hanya berjalan saat tab admin
 * dibuka.
 */
export default function AdminArea() {
  const queryClient = useQueryClient()
  const meQuery = useQuery({ queryKey: ['me'], queryFn: api.me, retry: false })
  const adminUser = meQuery.data?.user ?? null

  const logout = useMutation({
    mutationFn: () => api.logout(),
    onSettled: () => { queryClient.clear() },
  })

  return (
    <div className="mx-auto max-w-6xl px-3 py-8 sm:px-4">
      {adminUser ? (
        <AdminView userName={adminUser.name} onLogout={() => logout.mutate()} />
      ) : meQuery.isLoading ? (
        <p className="py-10 text-center font-mono text-sm text-ink/60">Memeriksa sesi…</p>
      ) : (
        <LoginView />
      )}
    </div>
  )
}
