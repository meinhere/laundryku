import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { BarChart3, RotateCcw } from 'lucide-react'
import { api, formatKg, formatTanggalKalender, rupiah } from '../api'
import { EmptyState, SkeletonCard, TableSkeleton } from '../ui'

export default function ReportsView() {
  const [days, setDays] = useState(7)
  const reportQuery = useQuery({ queryKey: ['reports', days], queryFn: () => api.reports(days) })
  const report = reportQuery.data
  const maxRevenue = report ? Math.max(1, ...report.days.map((d) => d.revenue)) : 1

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display text-xl font-extrabold tracking-wide uppercase">Laporan</h3>
        <div className="inline-flex overflow-hidden rounded-md border-2 border-ink bg-cream" role="radiogroup" aria-label="Rentang laporan">
          {[7, 14, 30].map((d) => (
            <button
              key={d}
              role="radio"
              aria-checked={days === d}
              onClick={() => setDays(d)}
              className={`min-h-[40px] px-4 font-display text-sm font-bold tracking-wide uppercase transition-colors ${
                days === d ? 'bg-ink text-mint' : 'text-ink hover:bg-sand'
              }`}
            >
              {d} hari
            </button>
          ))}
        </div>
      </div>

      {reportQuery.isLoading ? (
        <div aria-busy="true">
          <div className="grid grid-cols-3 gap-3">
            {[0, 1, 2].map((i) => <SkeletonCard key={i} className="h-24 w-full" />)}
          </div>
          <SkeletonCard className="mt-5 h-56 w-full" />
          <div className="mt-5"><TableSkeleton rows={5} /></div>
        </div>
      ) : reportQuery.isError ? (
        <p className="lk-alert-error flex flex-wrap items-center justify-between gap-2">
          <span>{(reportQuery.error as Error).message}</span>
          <button className="lk-btn lk-btn-ghost lk-btn-sm" onClick={() => reportQuery.refetch()}>
            <RotateCcw size={13} /> Muat ulang
          </button>
        </p>
      ) : report ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="lk-card p-4">
              <p className="lk-label">Total order ({days} hari)</p>
              <p className="mt-1.5 font-mono text-3xl font-bold">{report.totals.orders}</p>
            </div>
            <div className="lk-card p-4">
              <p className="lk-label">Total kiloan diterima</p>
              <p className="mt-1.5 font-mono text-3xl font-bold">{formatKg(report.totals.kg)}</p>
            </div>
            <div className="lk-card p-4">
              <p className="lk-label">Total omzet (pembayaran)</p>
              <p className="mt-1.5 font-mono text-2xl font-bold sm:text-3xl">{rupiah(report.totals.revenue)}</p>
            </div>
          </div>

          <section className="lk-card p-4 sm:p-5" aria-label="Grafik omzet per hari">
            <h4 className="mb-4 flex items-center gap-2 font-display text-base font-extrabold tracking-wide uppercase">
              <BarChart3 size={18} className="text-moss" /> Omzet per Hari
            </h4>
            {report.days.every((d) => d.revenue === 0) ? (
              <p className="py-6 text-center text-sm text-ink/65">Belum ada pembayaran pada rentang ini.</p>
            ) : (
              <div className="flex items-end gap-1.5 sm:gap-3" role="img" aria-label={`Grafik batang omzet ${days} hari terakhir, tertinggi ${rupiah(maxRevenue)}`}>
                {report.days.map((d) => (
                  <div key={d.date} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                    <span className="hidden font-mono text-[10px] font-bold whitespace-nowrap sm:block">
                      {d.revenue > 0 ? `${Math.round(d.revenue / 1000)}rb` : ''}
                    </span>
                    <div
                      className={`w-full max-w-12 rounded-t-sm border-[1.5px] border-ink transition-all duration-500 ${
                        d.revenue === maxRevenue ? 'bg-mint' : 'bg-moss/60'
                      }`}
                      style={{ height: `${Math.max(4, (d.revenue / maxRevenue) * 140)}px` }}
                      title={`${formatTanggalKalender(d.date)}: ${rupiah(d.revenue)}`}
                    />
                    <span className="font-mono text-[10px] whitespace-nowrap text-ink/60">
                      {d.date.slice(8, 10)}/{d.date.slice(5, 7)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="lk-card p-4 sm:p-5" aria-label="Tabel laporan per tanggal dan outlet">
            <h4 className="mb-3 font-display text-base font-extrabold tracking-wide uppercase">
              Rincian per Tanggal × Outlet
            </h4>
            {report.days.length === 0 ? (
              <EmptyState title="Belum ada data" message="Laporan muncul setelah ada order atau pembayaran tercatat." />
            ) : (
              <div className="table-scroll">
                <table className="lk-table">
                  <thead>
                    <tr><th>Tanggal</th><th>Outlet</th><th>Order</th><th>Kiloan</th><th>Omzet</th></tr>
                  </thead>
                  <tbody>
                    {report.days.flatMap((d) =>
                      d.outlets.length === 0 ? (
                        <tr key={d.date}>
                          <td className="whitespace-nowrap font-semibold">{formatTanggalKalender(d.date)}</td>
                          <td className="text-ink/50">—</td>
                          <td className="font-mono">0</td>
                          <td className="font-mono">{formatKg(0)}</td>
                          <td className="font-mono">{rupiah(0)}</td>
                        </tr>
                      ) : (
                        d.outlets.map((o, i) => (
                          <tr key={`${d.date}-${o.outlet_id}`}>
                            <td className="whitespace-nowrap font-semibold">
                              {i === 0 ? formatTanggalKalender(d.date) : ''}
                            </td>
                            <td>{o.name}</td>
                            <td className="font-mono">{o.orders}</td>
                            <td className="font-mono">{formatKg(o.kg)}</td>
                            <td className="font-mono">{rupiah(o.revenue)}</td>
                          </tr>
                        ))
                      ),
                    )}
                    <tr className="bg-mint-soft font-bold">
                      <td>Total {days} hari</td>
                      <td>Semua outlet</td>
                      <td className="font-mono">{report.totals.orders}</td>
                      <td className="font-mono">{formatKg(report.totals.kg)}</td>
                      <td className="font-mono">{rupiah(report.totals.revenue)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-3 text-xs text-ink/55">
              Kiloan dihitung dari order kg yang diterima pada tanggal tersebut; omzet dari pembayaran yang tercatat pada tanggal tersebut (zona Asia/Jakarta).
            </p>
          </section>
        </>
      ) : null}
    </div>
  )
}
