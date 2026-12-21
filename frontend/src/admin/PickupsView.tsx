import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Ban, PackagePlus, RotateCcw } from 'lucide-react'
import {
  PICKUP_STATUS_LABEL, api, formatJam, formatQty, formatTanggalKalender,
  formatTanggalSingkat, rupiah, type PickupRequest,
} from '../api'
import {
  ConfirmDialog, EmptyState, Modal, NumberField, Pagination, PickupBadge,
  TableSkeleton, useToast,
} from '../ui'

const NEXT_STATUS: Record<string, { to: string; label: string }> = {
  menunggu: { to: 'dikonfirmasi', label: 'Konfirmasi' },
  dikonfirmasi: { to: 'kurir_berangkat', label: 'Kurir berangkat' },
  kurir_berangkat: { to: 'selesai', label: 'Selesai dijemput' },
}
const CONVERTIBLE = ['dikonfirmasi', 'kurir_berangkat', 'selesai']
const CANCELLABLE = ['menunggu', 'dikonfirmasi', 'kurir_berangkat']

function ConvertModal({
  request, onClose, onConverted,
}: {
  request: PickupRequest
  onClose: () => void
  onConverted: (orderId: number) => void
}) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const servicesQuery = useQuery({ queryKey: ['admin-services'], queryFn: api.services })
  const activeServices = (servicesQuery.data?.data ?? []).filter((s) => s.is_active)

  const [serviceId, setServiceId] = useState<number>(request.service.id)
  const [qty, setQty] = useState<number | null>(request.estimated_qty)
  const [error, setError] = useState('')
  const [resultCode, setResultCode] = useState<string | null>(null)
  const [resultOrderId, setResultOrderId] = useState<number | null>(null)

  const service = activeServices.find((s) => s.id === serviceId) ?? request.service
  const isKg = service.unit === 'kg'

  const convert = useMutation({
    mutationFn: () => api.pickupConvert(request.id, { qty: qty!, service_id: serviceId }),
    onSuccess: (data) => {
      setResultCode(data.order.code)
      setResultOrderId(data.order.id)
      toast('ok', `Permintaan ${request.code} menjadi order ${data.order.code}.`)
      queryClient.invalidateQueries({ queryKey: ['pickups'] })
      queryClient.invalidateQueries({ queryKey: ['orders'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
    onError: (e: Error) => setError(e.message),
  })

  return (
    <Modal title="Konversi Jadi Order" onClose={onClose}>
      {resultCode ? (
        <div className="space-y-4">
          <p className="lk-alert-ok">
            Permintaan jemput <span className="font-mono font-bold">{request.code}</span> berhasil menjadi order.
          </p>
          <div className="text-center">
            <p className="lk-label">Kode nota order</p>
            <p className="font-mono text-3xl font-bold tracking-wider">{resultCode}</p>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button className="lk-btn lk-btn-ghost" onClick={onClose}>Tutup</button>
            {resultOrderId !== null && (
              <button className="lk-btn lk-btn-primary" onClick={() => onConverted(resultOrderId)}>
                Lihat order <ArrowRight size={15} />
              </button>
            )}
          </div>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (qty === null) { setError('Jumlah final wajib diisi.'); return }
            if (isKg && (qty < 0.1 || qty > 50)) { setError('Jumlah kg harus antara 0,1 dan 50.'); return }
            if (!isKg && (qty < 1 || qty > 100)) { setError('Jumlah pcs harus antara 1 dan 100.'); return }
            setError('')
            convert.mutate()
          }}
          noValidate
        >
          <p className="text-sm leading-relaxed text-ink/75">
            Permintaan <span className="font-mono font-bold">{request.code}</span> dari{' '}
            <strong>{request.customer_name}</strong> ({request.outlet.name}) akan menjadi order antar.
            Harga dihitung ulang server dari jumlah final.
          </p>
          <label className="flex flex-col gap-1">
            <span className="lk-label">Layanan</span>
            <select
              className="lk-input"
              value={serviceId}
              onChange={(e) => setServiceId(Number(e.target.value))}
            >
              {activeServices.map((s) => (
                <option key={s.id} value={s.id}>{s.name} — {rupiah(s.price)}/{s.unit}</option>
              ))}
            </select>
          </label>
          <NumberField
            key={service.unit}
            label={isKg ? 'Berat final' : 'Jumlah final'}
            value={qty}
            onChange={setQty}
            min={isKg ? 0.1 : 1}
            max={isKg ? 50 : 100}
            step={isKg ? 0.01 : 1}
            allowDecimal={isKg}
            suffix={isKg ? 'kg' : 'pcs'}
            hint={`Estimasi pelanggan: ${formatQty(request.estimated_qty, request.service.unit)}`}
          />
          {error && <p className="lk-alert-error">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="lk-btn lk-btn-ghost" onClick={onClose} disabled={convert.isPending}>Batal</button>
            <button type="submit" className="lk-btn lk-btn-primary" disabled={convert.isPending}>
              {convert.isPending ? 'Mengonversi…' : 'Konversi jadi order'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}

export default function PickupsView({ onOpenOrder }: { onOpenOrder: (id: number) => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [outletId, setOutletId] = useState<number | null>(null)
  const [status, setStatus] = useState('')
  const [date, setDate] = useState('')
  const [page, setPage] = useState(1)
  const [convertTarget, setConvertTarget] = useState<PickupRequest | null>(null)
  const [cancelTarget, setCancelTarget] = useState<PickupRequest | null>(null)

  const outletsQuery = useQuery({ queryKey: ['admin-outlets'], queryFn: api.outlets })
  const pickupsQuery = useQuery({
    queryKey: ['pickups', outletId, status, date, page],
    queryFn: () =>
      api.pickups({
        outlet_id: outletId ?? undefined,
        status: status || undefined,
        date: date || undefined,
        page,
        per_page: 15,
      }),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['pickups'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  }

  const changeStatus = useMutation({
    mutationFn: ({ id, to }: { id: number; to: string }) => api.pickupStatus(id, to),
    onSuccess: (data, vars) => {
      const code = data.request?.code ?? `#${vars.id}`
      const status = data.request?.status ?? vars.to
      toast('ok', `Permintaan ${code} sekarang: ${PICKUP_STATUS_LABEL[status] ?? status}.`)
      setCancelTarget(null)
      invalidate()
    },
    onError: (e: Error) => toast('error', e.message),
  })

  const data = pickupsQuery.data

  return (
    <div className="space-y-4">
      <h3 className="font-display text-xl font-extrabold tracking-wide uppercase">Antar-Jemput</h3>

      <div className="lk-card grid gap-3 p-4 sm:grid-cols-3">
        <label className="flex flex-col gap-1">
          <span className="lk-label">Outlet</span>
          <select className="lk-input" value={outletId ?? ''} onChange={(e) => { setOutletId(e.target.value === '' ? null : Number(e.target.value)); setPage(1) }}>
            <option value="">Semua outlet</option>
            {(outletsQuery.data?.data ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="lk-label">Status</span>
          <select className="lk-input" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}>
            <option value="">Semua status</option>
            {Object.entries(PICKUP_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="lk-label">Tanggal jemput</span>
          <input type="date" lang="id-ID" className="lk-input" value={date} onChange={(e) => { setDate(e.target.value); setPage(1) }} />
        </label>
      </div>

      <section className="lk-card p-4 sm:p-5" aria-label="Daftar permintaan jemput">
        {pickupsQuery.isLoading ? (
          <TableSkeleton rows={6} />
        ) : pickupsQuery.isError ? (
          <p className="lk-alert-error flex flex-wrap items-center justify-between gap-2">
            <span>{(pickupsQuery.error as Error).message}</span>
            <button className="lk-btn lk-btn-ghost lk-btn-sm" onClick={() => pickupsQuery.refetch()}>
              <RotateCcw size={13} /> Muat ulang
            </button>
          </p>
        ) : !data || data.data.length === 0 ? (
          <EmptyState
            title="Tidak ada permintaan"
            message="Belum ada permintaan antar-jemput yang cocok dengan filter ini."
          />
        ) : (
          <>
            <div className="table-scroll">
              <table className="lk-table">
                <thead>
                  <tr>
                    <th>Kode</th><th>Pelanggan</th><th>Jadwal</th><th>Layanan</th>
                    <th>Estimasi</th><th>Status</th><th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {data.data.map((r) => {
                    const next = NEXT_STATUS[r.status]
                    return (
                      <tr key={r.id}>
                        <td className="font-mono text-xs font-bold whitespace-nowrap">
                          {r.code}
                          <br /><span className="font-sans font-normal text-ink/55">{r.outlet.name}</span>
                        </td>
                        <td>
                          <span className="font-semibold">{r.customer_name}</span>
                          <br /><span className="font-mono text-xs text-ink/55">{r.whatsapp}</span>
                          <br /><span className="text-xs text-ink/60">{r.address}</span>
                          {r.note && <><br /><span className="text-xs text-ink/60">“{r.note}”</span></>}
                        </td>
                        <td className="whitespace-nowrap">
                          {formatTanggalSingkat(r.scheduled_date)}
                          <br /><span className="font-mono text-xs">{formatJam(r.slot_start)}–{formatJam(r.slot_end)}</span>
                        </td>
                        <td>
                          {r.service.name}
                          <br /><span className="font-mono text-xs text-ink/55">±{formatQty(r.estimated_qty, r.service.unit)}</span>
                        </td>
                        <td className="font-mono text-xs whitespace-nowrap">{rupiah(r.estimated_total)}</td>
                        <td>
                          <PickupBadge status={r.status} />
                          {r.order_id && (
                            <button className="mt-1 block text-xs font-bold text-moss underline" onClick={() => onOpenOrder(r.order_id!)}>
                              Lihat order
                            </button>
                          )}
                        </td>
                        <td>
                          <div className="flex flex-wrap gap-1.5">
                            {next && (
                              <button
                                className="lk-btn lk-btn-primary lk-btn-sm"
                                disabled={changeStatus.isPending}
                                onClick={() => changeStatus.mutate({ id: r.id, to: next.to })}
                              >
                                {next.label}
                              </button>
                            )}
                            {CONVERTIBLE.includes(r.status) && (
                              <button className="lk-btn lk-btn-mint lk-btn-sm" onClick={() => setConvertTarget(r)}>
                                <PackagePlus size={13} /> Jadi order
                              </button>
                            )}
                            {CANCELLABLE.includes(r.status) && (
                              <button className="lk-btn lk-btn-danger lk-btn-sm" onClick={() => setCancelTarget(r)}>
                                <Ban size={13} /> Batalkan
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={data.meta.current_page} lastPage={data.meta.last_page} total={data.meta.total} onPage={setPage} />
          </>
        )}
      </section>

      {convertTarget && (
        <ConvertModal
          request={convertTarget}
          onClose={() => setConvertTarget(null)}
          onConverted={(orderId) => { setConvertTarget(null); onOpenOrder(orderId) }}
        />
      )}

      {cancelTarget && (
        <ConfirmDialog
          title="Batalkan Permintaan Jemput"
          message={`Permintaan ${cancelTarget.code} dari ${cancelTarget.customer_name} (${formatTanggalKalender(cancelTarget.scheduled_date)}, ${formatJam(cancelTarget.slot_start)}–${formatJam(cancelTarget.slot_end)}) akan dibatalkan dan slotnya dilepas.`}
          confirmLabel="Ya, batalkan"
          pending={changeStatus.isPending}
          onCancel={() => setCancelTarget(null)}
          onConfirm={() => changeStatus.mutate({ id: cancelTarget.id, to: 'dibatalkan' })}
        />
      )}
    </div>
  )
}
