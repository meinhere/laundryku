import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, RotateCcw, Search } from 'lucide-react'
import {
  STAGES, api, formatQty, formatTanggalSingkat, hariIniJakarta, hitungHarga,
  rupiah, tambahHari, waValid, formatTanggalKalender, type DeliveryType,
} from '../api'
import {
  EmptyState, Modal, NumberField, Pagination, PaymentBadge, StageBadge,
  TableSkeleton, TextField, useToast,
} from '../ui'
import OrderDetail from './OrderDetail'

function CreateOrderModal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: number) => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const outletsQuery = useQuery({ queryKey: ['admin-outlets'], queryFn: api.outlets })
  const servicesQuery = useQuery({ queryKey: ['admin-services'], queryFn: api.services })
  const catalogQuery = useQuery({ queryKey: ['catalog'], queryFn: api.catalog })

  const activeOutlets = (outletsQuery.data?.data ?? []).filter((o) => o.is_active)
  const activeServices = (servicesQuery.data?.data ?? []).filter((s) => s.is_active)

  const [outletId, setOutletId] = useState<number | null>(null)
  const [name, setName] = useState('')
  const [wa, setWa] = useState('')
  const [serviceId, setServiceId] = useState<number | null>(null)
  const [qty, setQty] = useState<number | null>(null)
  const [deliveryType, setDeliveryType] = useState<DeliveryType>('ambil_sendiri')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({})

  const service = activeServices.find((s) => s.id === serviceId) ?? activeServices[0]
  const isKg = service?.unit === 'kg'
  const settings = catalogQuery.data?.settings

  const preview = useMemo(() => {
    if (!service || !settings || qty === null || qty <= 0) return null
    return hitungHarga(service, qty, deliveryType, settings)
  }, [service, settings, qty, deliveryType])

  const estimatedDate = service ? tambahHari(hariIniJakarta(), service.duration_days) : null

  const create = useMutation({
    mutationFn: () =>
      api.createOrder({
        outlet_id: (outletId ?? activeOutlets[0]?.id)!,
        customer_name: name.trim(),
        whatsapp: wa.trim(),
        service_id: service!.id,
        qty: qty!,
        delivery_type: deliveryType,
        note: note.trim() || undefined,
      }),
    onSuccess: (data) => {
      toast('ok', `Order ${data.order.code} dibuat dengan total ${rupiah(data.order.total)}.`)
      queryClient.invalidateQueries({ queryKey: ['orders'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['customers'] })
      onCreated(data.order.id)
    },
    onError: (e: Error) => setError(e.message),
  })

  function validate(): boolean {
    const next: Record<string, string> = {}
    if ((outletId ?? activeOutlets[0]?.id) == null) next.outlet = 'Pilih outlet terlebih dahulu.'
    if (name.trim().length < 2) next.name = 'Nama pelanggan wajib diisi.'
    if (!waValid(wa)) next.wa = 'Format nomor WhatsApp tidak valid. Contoh: 081234567890.'
    if (!service) next.service = 'Pilih layanan terlebih dahulu.'
    if (qty === null) next.qty = 'Jumlah wajib diisi.'
    else if (isKg && (qty < 0.1 || qty > 50)) next.qty = 'Jumlah kg harus antara 0,1 dan 50.'
    else if (!isKg && (qty < 1 || qty > 100)) next.qty = 'Jumlah pcs harus antara 1 dan 100.'
    setFieldErr(next)
    return Object.keys(next).length === 0
  }

  return (
    <Modal title="Buat Order Baru" onClose={onClose} wide>
      <form
        className="grid items-start gap-5 md:grid-cols-[1fr_260px]"
        onSubmit={(e) => { e.preventDefault(); setError(''); if (validate()) create.mutate() }}
        noValidate
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="lk-label">Outlet</span>
              <select
                className="lk-input"
                value={outletId ?? activeOutlets[0]?.id ?? ''}
                aria-invalid={fieldErr.outlet ? true : undefined}
                onChange={(e) => setOutletId(Number(e.target.value))}
              >
                {activeOutlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
              {fieldErr.outlet && <span className="text-xs font-semibold text-coral">{fieldErr.outlet}</span>}
            </label>
            <label className="flex flex-col gap-1">
              <span className="lk-label">Layanan</span>
              <select
                className="lk-input"
                value={service?.id ?? ''}
                aria-invalid={fieldErr.service ? true : undefined}
                onChange={(e) => { setServiceId(Number(e.target.value)); setQty(null) }}
              >
                {activeServices.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} — {rupiah(s.price)}/{s.unit} · ±{s.duration_days} hari</option>
                ))}
              </select>
              {fieldErr.service && <span className="text-xs font-semibold text-coral">{fieldErr.service}</span>}
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Nama pelanggan" value={name} onChange={setName} placeholder="cth. Sari Wulandari" error={fieldErr.name} autoComplete="name" />
            <TextField label="Nomor WhatsApp" value={wa} onChange={setWa} placeholder="08…" error={fieldErr.wa} inputMode="tel" autoComplete="tel" hint="Pelanggan lama dikenali otomatis dari nomor ini." />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField
              key={service?.unit ?? 'kg'}
              label={isKg ? 'Berat cucian' : 'Jumlah cucian'}
              value={qty}
              onChange={setQty}
              min={isKg ? 0.1 : 1}
              max={isKg ? 50 : 100}
              step={isKg ? 0.01 : 1}
              allowDecimal={isKg}
              suffix={isKg ? 'kg' : 'pcs'}
              error={fieldErr.qty}
            />
            <div className="flex flex-col gap-1">
              <span className="lk-label">Serah terima</span>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Cara serah terima">
                {([
                  ['ambil_sendiri', 'Ambil sendiri'],
                  ['antar', 'Diantar'],
                ] as [DeliveryType, string][]).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={deliveryType === value}
                    onClick={() => setDeliveryType(value)}
                    className={`min-h-[42px] rounded-md border-[1.5px] px-2 text-sm font-bold transition-all ${
                      deliveryType === value ? 'border-ink bg-mint shadow-[3px_3px_0_#0e3b33]' : 'border-ink bg-cream hover:bg-mint-soft'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <span className="text-xs text-ink/55">
                {deliveryType === 'antar' && settings
                  ? `Ongkos antar ${rupiah(settings.delivery_fee)}; gratis untuk kg ≥ ${formatQty(settings.free_delivery_min_kg, 'kg')}.`
                  : 'Pelanggan mengambil sendiri di outlet.'}
              </span>
            </div>
          </div>

          <label className="flex flex-col gap-1">
            <span className="lk-label">Catatan (opsional)</span>
            <textarea className="lk-input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="cth. pisahkan pakaian putih…" />
          </label>

          {error && <p className="lk-alert-error">{error}</p>}
        </div>

        <aside className="lk-card-flat p-4" aria-label="Pratinjau harga">
          <p className="lk-label">Pratinjau harga</p>
          {service && preview ? (
            <div className="mt-2.5 space-y-1.5 font-mono text-sm">
              <p className="flex justify-between gap-2"><span className="text-ink/60">Layanan</span><span className="text-right font-sans font-semibold">{service.name}</span></p>
              <p className="flex justify-between"><span className="text-ink/60">Jumlah</span><span>{formatQty(qty!, service.unit)}</span></p>
              <div className="receipt-sep space-y-1.5 pt-2.5">
                <p className="flex justify-between"><span className="text-ink/60">Subtotal</span><span>{rupiah(preview.subtotal)}</span></p>
                <p className="flex justify-between"><span className="text-ink/60">Ongkos antar</span><span>{preview.delivery_fee === 0 ? 'Gratis' : rupiah(preview.delivery_fee)}</span></p>
                <p className="flex justify-between text-base font-bold"><span>Total</span><span>{rupiah(preview.total)}</span></p>
              </div>
              {estimatedDate && (
                <p className="pt-1 font-sans text-xs text-ink/60">Estimasi selesai: {formatTanggalKalender(estimatedDate)}</p>
              )}
              <p className="font-sans text-xs text-ink/50">Harga final dihitung server saat order dibuat.</p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-ink/65">Isi jumlah untuk melihat pratinjau harga.</p>
          )}
          <button type="submit" className="lk-btn lk-btn-primary mt-4 w-full" disabled={create.isPending}>
            {create.isPending ? 'Membuat order…' : 'Buat order'}
          </button>
          <button type="button" className="lk-btn lk-btn-ghost mt-2 w-full" onClick={onClose} disabled={create.isPending}>
            Batal
          </button>
        </aside>
      </form>
    </Modal>
  )
}

export default function OrdersView({
  selectedOrderId, onSelectOrder,
}: {
  selectedOrderId: number | null
  onSelectOrder: (id: number | null) => void
}) {
  const [outletId, setOutletId] = useState<number | null>(null)
  const [stage, setStage] = useState('')
  const [status, setStatus] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [createOpen, setCreateOpen] = useState(false)

  useEffect(() => {
    const t = window.setTimeout(() => { setSearch(searchInput.trim()); setPage(1) }, 400)
    return () => window.clearTimeout(t)
  }, [searchInput])

  const outletsQuery = useQuery({ queryKey: ['admin-outlets'], queryFn: api.outlets })
  const ordersQuery = useQuery({
    queryKey: ['orders', outletId, stage, status, search, page],
    queryFn: () =>
      api.orders({
        outlet_id: outletId ?? undefined,
        stage: stage || undefined,
        status: status || undefined,
        search: search || undefined,
        page,
        per_page: 15,
      }),
  })

  if (selectedOrderId !== null) {
    return <OrderDetail orderId={selectedOrderId} onClose={() => onSelectOrder(null)} />
  }

  const data = ordersQuery.data

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display text-xl font-extrabold tracking-wide uppercase">Order</h3>
        <button className="lk-btn lk-btn-primary" onClick={() => setCreateOpen(true)}>
          <Plus size={16} /> Buat order
        </button>
      </div>

      <div className="lk-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1">
          <span className="lk-label">Cari kode / nama / WA</span>
          <span className="relative block">
            <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink/45" />
            <input
              className="lk-input"
              style={{ paddingLeft: '2rem' }}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="LK-… / nama / 08…"
            />
          </span>
        </label>
        <label className="flex flex-col gap-1">
          <span className="lk-label">Outlet</span>
          <select className="lk-input" value={outletId ?? ''} onChange={(e) => { setOutletId(e.target.value === '' ? null : Number(e.target.value)); setPage(1) }}>
            <option value="">Semua outlet</option>
            {(outletsQuery.data?.data ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="lk-label">Tahap</span>
          <select className="lk-input" value={stage} onChange={(e) => { setStage(e.target.value); setPage(1) }}>
            <option value="">Semua tahap</option>
            {STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="lk-label">Status</span>
          <select className="lk-input" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}>
            <option value="">Semua status</option>
            <option value="aktif">Aktif</option>
            <option value="selesai">Selesai</option>
            <option value="dibatalkan">Dibatalkan</option>
          </select>
        </label>
      </div>

      <section className="lk-card p-4 sm:p-5" aria-label="Daftar order">
        {ordersQuery.isLoading ? (
          <TableSkeleton rows={6} />
        ) : ordersQuery.isError ? (
          <p className="lk-alert-error flex flex-wrap items-center justify-between gap-2">
            <span>{(ordersQuery.error as Error).message}</span>
            <button className="lk-btn lk-btn-ghost lk-btn-sm" onClick={() => ordersQuery.refetch()}>
              <RotateCcw size={13} /> Muat ulang
            </button>
          </p>
        ) : !data || data.data.length === 0 ? (
          <EmptyState
            title="Tidak ada order"
            message="Belum ada order yang cocok dengan filter ini. Buat order baru atau longgarkan filter pencarian."
          />
        ) : (
          <>
            <div className="table-scroll">
              <table className="lk-table">
                <thead>
                  <tr>
                    <th>Kode</th><th>Pelanggan</th><th>Layanan</th><th>Tahap</th>
                    <th>Total / Sisa</th><th>Bayar</th><th>Estimasi</th><th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {data.data.map((o) => (
                    <tr key={o.id}>
                      <td className="font-mono text-xs font-bold whitespace-nowrap">
                        {o.code}
                        <br /><span className="font-sans font-normal text-ink/55">{o.outlet.name}</span>
                      </td>
                      <td>
                        <span className="font-semibold">{o.customer.name}</span>
                        <br /><span className="font-mono text-xs text-ink/55">{o.customer.whatsapp}</span>
                      </td>
                      <td>
                        {o.service.name}
                        <br /><span className="font-mono text-xs text-ink/55">{formatQty(o.qty, o.service.unit)}</span>
                      </td>
                      <td><StageBadge stage={o.stage} status={o.status} /></td>
                      <td className="font-mono text-xs whitespace-nowrap">
                        {rupiah(o.total)}
                        <br /><span className="text-ink/55">sisa {rupiah(o.remaining)}</span>
                      </td>
                      <td><PaymentBadge status={o.payment_status} /></td>
                      <td className="whitespace-nowrap">{formatTanggalSingkat(o.estimated_at)}</td>
                      <td>
                        <button className="lk-btn lk-btn-ghost lk-btn-sm" onClick={() => onSelectOrder(o.id)}>
                          Detail
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={data.meta.current_page}
              lastPage={data.meta.last_page}
              total={data.meta.total}
              onPage={setPage}
            />
          </>
        )}
      </section>

      {createOpen && (
        <CreateOrderModal
          onClose={() => setCreateOpen(false)}
          onCreated={(id) => { setCreateOpen(false); onSelectOrder(id) }}
        />
      )}
    </div>
  )
}
