import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ClipboardList, PackageCheck, PackageOpen, RotateCcw, Truck, Wallet,
} from 'lucide-react'
import { STAGES, api, formatTanggalKalender, rupiah } from '../api'
import { EmptyState, SkeletonCard, TableSkeleton } from '../ui'

export default function DashboardView() {
  const [outletId, setOutletId] = useState<number | null>(null)
  const outletsQuery = useQuery({ queryKey: ['admin-outlets'], queryFn: api.outlets })
  const dashQuery = useQuery({
    queryKey: ['dashboard', outletId],
    queryFn: () => api.dashboard(outletId),
  })

  const dash = dashQuery.data
  const maxStage = dash ? Math.max(1, ...STAGES.map((s) => dash.by_stage[s.key] ?? 0)) : 1

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-xl font-extrabold tracking-wide uppercase">Dashboard</h3>
          {dash && <p className="font-mono text-xs text-ink/60">{formatTanggalKalender(dash.date)}</p>}
        </div>
        <label className="flex items-center gap-2">
          <span className="lk-label">Outlet</span>
          <select
            className="lk-input w-auto"
            value={outletId ?? ''}
            onChange={(e) => setOutletId(e.target.value === '' ? null : Number(e.target.value))}
          >
            <option value="">Semua outlet</option>
            {(outletsQuery.data?.data ?? []).map((o) => (
              <option key={o.id} value={o.id}>{o.name}{o.is_active ? '' : ' (nonaktif)'}</option>
            ))}
          </select>
        </label>
      </div>

      {dashQuery.isLoading ? (
        <div aria-busy="true">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <SkeletonCard key={i} className="h-24 w-full" />)}
          </div>
          <SkeletonCard className="mt-5 h-40 w-full" />
          <div className="mt-5"><TableSkeleton rows={3} /></div>
        </div>
      ) : dashQuery.isError ? (
        <p className="lk-alert-error flex flex-wrap items-center justify-between gap-2">
          <span>{(dashQuery.error as Error).message}</span>
          <button className="lk-btn lk-btn-ghost lk-btn-sm" onClick={() => dashQuery.refetch()}>
            <RotateCcw size={13} /> Muat ulang
          </button>
        </p>
      ) : dash ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="lk-card p-4">
              <p className="lk-label flex items-center gap-1.5"><ClipboardList size={13} /> Order hari ini</p>
              <p className="mt-1.5 font-mono text-3xl font-bold">{dash.totals.orders_today}</p>
              <p className="font-mono text-xs text-ink/55">{dash.totals.active_orders} order aktif</p>
            </div>
            <div className="lk-card p-4">
              <p className="lk-label flex items-center gap-1.5"><Wallet size={13} /> Omzet hari ini</p>
              <p className="mt-1.5 font-mono text-2xl font-bold sm:text-3xl">{rupiah(dash.totals.revenue_today)}</p>
              <p className="font-mono text-xs text-ink/55">pembayaran tercatat hari ini</p>
            </div>
            <div className="lk-card p-4">
              <p className="lk-label flex items-center gap-1.5"><PackageCheck size={13} /> Siap diambil</p>
              <p className="mt-1.5 font-mono text-3xl font-bold text-pine">{dash.totals.ready_orders}</p>
              <p className="font-mono text-xs text-ink/55">menunggu diambil/diantar</p>
            </div>
            <div className="lk-card p-4">
              <p className="lk-label flex items-center gap-1.5"><Truck size={13} /> Jemput menunggu</p>
              <p className="mt-1.5 font-mono text-3xl font-bold text-coral">{dash.totals.pickup_pending}</p>
              <p className="font-mono text-xs text-ink/55">perlu dikonfirmasi</p>
            </div>
          </div>

          <section className="lk-card p-4 sm:p-5" aria-label="Ringkasan per tahap">
            <h4 className="mb-4 flex items-center gap-2 font-display text-base font-extrabold tracking-wide uppercase">
              <PackageOpen size={18} className="text-moss" /> Order per Tahap
            </h4>
            <div className="space-y-2.5">
              {STAGES.map((s) => {
                const count = dash.by_stage[s.key] ?? 0
                return (
                  <div key={s.key} className="flex items-center gap-3">
                    <span className="w-32 shrink-0 text-sm font-semibold">{s.label}</span>
                    <div className="h-5 flex-1 overflow-hidden rounded-sm border-[1.5px] border-ink bg-cream">
                      <div
                        className={`h-full transition-all duration-500 ${s.key === 'siap_diambil' ? 'bg-mint' : s.key === 'selesai' ? 'bg-ink' : 'bg-moss/70'}`}
                        style={{ width: `${(count / maxStage) * 100}%` }}
                      />
                    </div>
                    <span className="w-10 shrink-0 text-right font-mono text-sm font-bold">{count}</span>
                  </div>
                )
              })}
            </div>
          </section>

          <section className="lk-card p-4 sm:p-5" aria-label="Ringkasan per outlet">
            <h4 className="mb-3 font-display text-base font-extrabold tracking-wide uppercase">Per Outlet</h4>
            {dash.outlets.length === 0 ? (
              <EmptyState title="Belum ada outlet" message="Tambahkan outlet lewat menu Outlet agar ringkasan muncul di sini." />
            ) : (
              <div className="table-scroll">
                <table className="lk-table">
                  <thead>
                    <tr>
                      <th>Outlet</th><th>Order hari ini</th><th>Omzet hari ini</th>
                      <th>Order aktif</th><th>Siap diambil</th><th>Jemput menunggu</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dash.outlets.map((o) => (
                      <tr key={o.id}>
                        <td className="font-semibold">{o.name}</td>
                        <td className="font-mono">{o.orders_today}</td>
                        <td className="font-mono">{rupiah(o.revenue_today)}</td>
                        <td className="font-mono">{o.active_orders}</td>
                        <td className="font-mono">{o.ready_orders}</td>
                        <td className="font-mono">{o.pickup_pending}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  )
}
