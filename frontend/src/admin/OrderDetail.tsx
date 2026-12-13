import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight, Ban, Check, Gift, Printer, RotateCcw, Star, Wallet, X,
} from 'lucide-react'
import {
  ApiError, DELIVERY_LABEL, METHOD_LABEL, STAGES, api, formatQty,
  formatTanggal, formatTanggalJam, rupiah, type Order,
} from '../api'
import {
  ConfirmDialog, Modal, NumberField, PaymentBadge, SkeletonCard,
  StageBadge, TextField, useToast,
} from '../ui'

function Receipt({ order, businessName }: { order: Order; businessName: string }) {
  return (
    <div className="print-area rounded-md border-2 border-dashed border-ink/40 bg-cream p-5 font-mono text-sm">
      <div className="text-center">
        <p className="font-display text-xl font-black tracking-wide uppercase">{businessName}</p>
        <p className="text-xs text-ink/60">{order.outlet.name}</p>
        <p className="mt-2 text-2xl font-bold tracking-widest">{order.code}</p>
        <p className="text-xs text-ink/60">Simpan kode ini untuk melacak cucian Anda</p>
      </div>
      <div className="receipt-sep mt-4 space-y-1.5 pt-4">
        <p className="flex justify-between"><span>Pelanggan</span><span className="font-sans font-semibold">{order.customer.name}</span></p>
        <p className="flex justify-between"><span>WhatsApp</span><span>{order.customer.whatsapp}</span></p>
        <p className="flex justify-between"><span>Layanan</span><span className="font-sans font-semibold">{order.service.name}</span></p>
        <p className="flex justify-between"><span>Jumlah</span><span>{formatQty(order.qty, order.service.unit)}</span></p>
        <p className="flex justify-between"><span>Diterima</span><span>{formatTanggalJam(order.received_at)}</span></p>
        <p className="flex justify-between"><span>Estimasi selesai</span><span>{formatTanggal(order.estimated_at)}</span></p>
        <p className="flex justify-between"><span>Serah terima</span><span className="font-sans font-semibold">{DELIVERY_LABEL[order.delivery_type] ?? order.delivery_type}</span></p>
      </div>
      <div className="receipt-sep mt-4 space-y-1.5 pt-4">
        <p className="flex justify-between"><span>Subtotal</span><span>{rupiah(order.subtotal)}</span></p>
        {order.discount > 0 && (
          <p className="flex justify-between"><span>Diskon tukar poin</span><span>−{rupiah(order.discount)}</span></p>
        )}
        <p className="flex justify-between"><span>Ongkos antar</span><span>{order.delivery_fee === 0 ? 'Gratis' : rupiah(order.delivery_fee)}</span></p>
        <p className="flex justify-between text-base font-bold"><span>Total</span><span>{rupiah(order.total)}</span></p>
        <p className="flex justify-between"><span>Sudah bayar</span><span>{rupiah(order.paid_amount)}</span></p>
        <p className="flex justify-between font-bold"><span>Sisa</span><span>{rupiah(order.remaining)}</span></p>
      </div>
      {order.note && <p className="receipt-sep mt-4 pt-3 font-sans text-xs">Catatan: {order.note}</p>}
      <p className="receipt-sep mt-4 pt-3 text-center text-xs text-ink/60">
        Terima kasih sudah mempercayakan cucian Anda.
      </p>
    </div>
  )
}

export default function OrderDetail({
  orderId, onClose,
}: {
  orderId: number
  onClose: () => void
}) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const orderQuery = useQuery({ queryKey: ['order', orderId], queryFn: () => api.order(orderId) })
  const catalogQuery = useQuery({ queryKey: ['catalog'], queryFn: api.catalog })

  const [payOpen, setPayOpen] = useState(false)
  const [payAmount, setPayAmount] = useState<number | null>(null)
  const [payMethod, setPayMethod] = useState('tunai')
  const [payNote, setPayNote] = useState('')
  const [payError, setPayError] = useState('')

  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [redeemOpen, setRedeemOpen] = useState(false)

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['order', orderId] })
    queryClient.invalidateQueries({ queryKey: ['orders'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    queryClient.invalidateQueries({ queryKey: ['customers'] })
    queryClient.invalidateQueries({ queryKey: ['reports'] })
  }

  const advance = useMutation({
    mutationFn: (expectedStage: string) => api.advanceOrder(orderId, expectedStage),
    onSuccess: (data) => {
      toast('ok', `Order ${data.order.code} maju ke tahap ${data.order.stage_label}.`)
      invalidate()
    },
    onError: (e: Error) => {
      if (e instanceof ApiError && e.status === 409) {
        toast('error', 'Tahap order sudah berubah. Data dimuat ulang, periksa tahap terbaru lalu coba lagi.')
        orderQuery.refetch()
        invalidate()
      } else {
        toast('error', e.message)
      }
    },
  })

  const pay = useMutation({
    mutationFn: () => api.payOrder(orderId, { amount: payAmount!, method: payMethod, note: payNote.trim() || undefined }),
    onSuccess: (data) => {
      toast('ok', `Pembayaran ${rupiah(data.payment.amount)} tercatat. Sisa ${rupiah(data.order.remaining)}.`)
      setPayOpen(false)
      setPayAmount(null)
      setPayNote('')
      invalidate()
    },
    onError: (e: Error) => setPayError(e.message),
  })

  const cancel = useMutation({
    mutationFn: () => api.cancelOrder(orderId, cancelReason.trim()),
    onSuccess: (data) => {
      toast('ok', `Order ${data.order.code} dibatalkan.`)
      setCancelOpen(false)
      invalidate()
    },
    onError: (e: Error) => toast('error', e.message),
  })

  const redeem = useMutation({
    mutationFn: () => api.redeemPoints(orderId),
    onSuccess: (data) => {
      toast('ok', `Tukar poin berhasil. Diskon ${rupiah(data.order.discount)}, total baru ${rupiah(data.order.total)}.`)
      setRedeemOpen(false)
      invalidate()
    },
    onError: (e: Error) => {
      toast('error', e.message)
      setRedeemOpen(false)
    },
  })

  if (orderQuery.isLoading) {
    return (
      <div className="space-y-3" aria-busy="true">
        <SkeletonCard className="h-10 w-64" />
        <SkeletonCard className="h-64 w-full" />
        <SkeletonCard className="h-48 w-full" />
      </div>
    )
  }
  if (orderQuery.isError || !orderQuery.data) {
    return (
      <p className="lk-alert-error flex flex-wrap items-center justify-between gap-2">
        <span>{(orderQuery.error as Error)?.message ?? 'Detail order gagal dimuat.'}</span>
        <span className="flex gap-2">
          <button className="lk-btn lk-btn-ghost lk-btn-sm" onClick={() => orderQuery.refetch()}>
            <RotateCcw size={13} /> Muat ulang
          </button>
          <button className="lk-btn lk-btn-ghost lk-btn-sm" onClick={onClose}>Kembali</button>
        </span>
      </p>
    )
  }

  const order = orderQuery.data.order
  const settings = catalogQuery.data?.settings
  const stageIdx = STAGES.findIndex((s) => s.key === order.stage)
  const nextStage = stageIdx >= 0 && stageIdx < STAGES.length - 1 ? STAGES[stageIdx + 1] : null
  const isActive = order.status !== 'dibatalkan' && order.stage !== 'selesai'
  const canRedeem =
    isActive && order.points_redeemed === 0 && settings !== undefined &&
    order.customer.points >= settings.redeem_points

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="font-mono text-2xl font-bold tracking-wider">{order.code}</h3>
          <StageBadge stage={order.stage} status={order.status} />
          <PaymentBadge status={order.payment_status} />
        </div>
        <button className="lk-btn lk-btn-ghost lk-btn-sm" onClick={onClose}>
          <X size={14} /> Kembali ke daftar
        </button>
      </div>

      {order.status === 'dibatalkan' && (
        <p className="lk-alert-error">
          Order dibatalkan{order.cancelled_reason ? `: ${order.cancelled_reason}` : '.'}
        </p>
      )}

      {/* Aksi utama */}
      <div className="lk-card flex flex-wrap items-center gap-2 p-4">
        {isActive && nextStage && (
          <button
            className="lk-btn lk-btn-primary"
            disabled={advance.isPending}
            onClick={() => advance.mutate(order.stage)}
          >
            {advance.isPending ? 'Memproses…' : <>Majukan ke {nextStage.label} <ArrowRight size={15} /></>}
          </button>
        )}
        {order.remaining > 0 && order.status !== 'dibatalkan' && (
          <button className="lk-btn lk-btn-mint" onClick={() => { setPayError(''); setPayAmount(order.remaining); setPayOpen(true) }}>
            <Wallet size={15} /> Catat pembayaran
          </button>
        )}
        {canRedeem && (
          <button className="lk-btn lk-btn-ghost" onClick={() => setRedeemOpen(true)} disabled={redeem.isPending}>
            <Gift size={15} /> Tukar poin
          </button>
        )}
        <button className="lk-btn lk-btn-ghost" onClick={() => window.print()}>
          <Printer size={15} /> Cetak nota
        </button>
        {order.status !== 'dibatalkan' && order.stage !== 'selesai' && (
          <button className="lk-btn lk-btn-danger ml-auto" onClick={() => { setCancelReason(''); setCancelOpen(true) }}>
            <Ban size={15} /> Batalkan order
          </button>
        )}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          {/* Ringkasan */}
          <section className="lk-card p-5" aria-label="Ringkasan order">
            <h4 className="font-display text-base font-extrabold tracking-wide uppercase">Ringkasan</h4>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-ink/60">Pelanggan</dt><dd className="text-right font-semibold">{order.customer.name}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink/60">WhatsApp</dt><dd className="font-mono text-right font-semibold">{order.customer.whatsapp}</dd></div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink/60">Poin pelanggan</dt>
                <dd className="flex items-center gap-1 font-mono font-bold">
                  <Star size={13} className="text-amber" fill="currentColor" /> {order.customer.points}
                </dd>
              </div>
              <div className="flex justify-between gap-3"><dt className="text-ink/60">Outlet</dt><dd className="text-right font-semibold">{order.outlet.name}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink/60">Layanan</dt><dd className="text-right font-semibold">{order.service.name} · {rupiah(order.service.price)}/{order.service.unit}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink/60">Jumlah</dt><dd className="font-mono text-right font-semibold">{formatQty(order.qty, order.service.unit)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink/60">Serah terima</dt><dd className="text-right font-semibold">{DELIVERY_LABEL[order.delivery_type] ?? order.delivery_type}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink/60">Diterima</dt><dd className="text-right font-semibold">{formatTanggalJam(order.received_at)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink/60">Estimasi selesai</dt><dd className="text-right font-semibold">{formatTanggal(order.estimated_at)}</dd></div>
              {order.completed_at && (
                <div className="flex justify-between gap-3"><dt className="text-ink/60">Selesai pada</dt><dd className="text-right font-semibold">{formatTanggalJam(order.completed_at)}</dd></div>
              )}
              {order.points_awarded > 0 && (
                <div className="flex justify-between gap-3"><dt className="text-ink/60">Poin diberikan</dt><dd className="font-mono text-right font-bold text-moss">+{order.points_awarded}</dd></div>
              )}
              {order.points_redeemed > 0 && (
                <div className="flex justify-between gap-3"><dt className="text-ink/60">Poin ditukar</dt><dd className="font-mono text-right font-bold">{order.points_redeemed} poin</dd></div>
              )}
              {order.note && (
                <div className="flex justify-between gap-3"><dt className="text-ink/60">Catatan</dt><dd className="text-right font-semibold">{order.note}</dd></div>
              )}
            </dl>
            <div className="receipt-sep mt-4 space-y-1.5 pt-4 font-mono text-sm">
              <p className="flex justify-between"><span className="text-ink/60">Subtotal</span><span>{rupiah(order.subtotal)}</span></p>
              {order.discount > 0 && <p className="flex justify-between"><span className="text-ink/60">Diskon tukar poin</span><span>−{rupiah(order.discount)}</span></p>}
              <p className="flex justify-between"><span className="text-ink/60">Ongkos antar</span><span>{order.delivery_fee === 0 ? 'Gratis' : rupiah(order.delivery_fee)}</span></p>
              <p className="flex justify-between text-base font-bold"><span>Total</span><span>{rupiah(order.total)}</span></p>
              <p className="flex justify-between"><span className="text-ink/60">Sudah bayar</span><span>{rupiah(order.paid_amount)}</span></p>
              <p className="flex justify-between font-bold"><span>Sisa</span><span>{rupiah(order.remaining)}</span></p>
            </div>
          </section>

          {/* Riwayat tahap */}
          <section className="lk-card p-5" aria-label="Riwayat tahap">
            <h4 className="font-display text-base font-extrabold tracking-wide uppercase">Riwayat Tahap</h4>
            {order.events.length === 0 ? (
              <p className="mt-3 text-sm text-ink/65">Belum ada riwayat tahap tercatat.</p>
            ) : (
              <ol className="timeline mt-4">
                {order.events.map((ev, i) => (
                  <li key={`${ev.stage}-${i}`} className="relative flex gap-4 pb-5 last:pb-0">
                    <span className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-mint" aria-hidden="true">
                      <Check size={14} strokeWidth={3} />
                    </span>
                    <div className="min-w-0 pt-0.5">
                      <p className="font-display text-sm font-extrabold tracking-wide uppercase">{ev.label}</p>
                      <p className="font-mono text-xs text-ink/60">{formatTanggalJam(ev.at)} · {ev.actor}</p>
                      {ev.note && <p className="mt-0.5 text-sm text-ink/75">{ev.note}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {/* Pembayaran */}
          <section className="lk-card p-5" aria-label="Pembayaran">
            <h4 className="font-display text-base font-extrabold tracking-wide uppercase">Pembayaran</h4>
            {order.payments.length === 0 ? (
              <p className="mt-3 text-sm text-ink/65">Belum ada pembayaran tercatat.</p>
            ) : (
              <ul className="mt-3 divide-y divide-sand">
                {order.payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <p className="font-mono font-bold">{rupiah(p.amount)}</p>
                      <p className="font-mono text-xs text-ink/55">{formatTanggalJam(p.created_at)}{p.note ? ` · ${p.note}` : ''}</p>
                    </div>
                    <span className="lk-badge bg-sand text-ink">{METHOD_LABEL[p.method] ?? p.method}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Nota */}
        <section aria-label="Nota">
          <Receipt order={order} businessName={settings?.business_name ?? 'LaundryKu'} />
          <p className="no-print mt-2 text-center text-xs text-ink/55">
            Tombol “Cetak nota” mencetak panel ini saja.
          </p>
        </section>
      </div>

      {/* Modal pembayaran */}
      {payOpen && (
        <Modal title="Catat Pembayaran" onClose={() => setPayOpen(false)}>
          <div className="space-y-4">
            <p className="text-sm text-ink/75">
              Sisa tagihan order <span className="font-mono font-bold">{order.code}</span>:{' '}
              <span className="font-mono font-bold">{rupiah(order.remaining)}</span>
            </p>
            <NumberField
              label="Jumlah pembayaran"
              value={payAmount}
              onChange={setPayAmount}
              min={1}
              max={Math.max(1, order.remaining)}
              suffix="Rp"
              hint={`Maksimal ${rupiah(order.remaining)} (sisa tagihan).`}
              error={payError && payAmount !== null && payAmount > order.remaining ? payError : undefined}
            />
            <label className="flex flex-col gap-1">
              <span className="lk-label">Metode</span>
              <select className="lk-input" value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                <option value="tunai">Tunai</option>
                <option value="transfer">Transfer</option>
                <option value="qris">QRIS</option>
              </select>
            </label>
            <TextField label="Catatan (opsional)" value={payNote} onChange={setPayNote} placeholder="cth. DP awal, pelunasan…" />
            {payError && <p className="lk-alert-error">{payError}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <button className="lk-btn lk-btn-ghost" onClick={() => setPayOpen(false)} disabled={pay.isPending}>Batal</button>
              <button
                className="lk-btn lk-btn-primary"
                disabled={pay.isPending || payAmount === null || payAmount <= 0}
                onClick={() => {
                  if (payAmount === null) { setPayError('Jumlah pembayaran wajib diisi.'); return }
                  if (payAmount > order.remaining) { setPayError(`Pembayaran melebihi sisa tagihan ${rupiah(order.remaining)}.`); return }
                  setPayError('')
                  pay.mutate()
                }}
              >
                {pay.isPending ? 'Menyimpan…' : 'Simpan pembayaran'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Konfirmasi batal */}
      {cancelOpen && (
        <ConfirmDialog
          title="Batalkan Order"
          message={`Order ${order.code} akan dibatalkan dan tidak bisa dilanjutkan. Tahap terakhir tetap tercatat untuk audit.`}
          confirmLabel="Ya, batalkan order"
          pending={cancel.isPending}
          onCancel={() => setCancelOpen(false)}
          onConfirm={() => {
            if (cancelReason.trim().length < 3) {
              toast('error', 'Alasan pembatalan wajib diisi.')
              return
            }
            cancel.mutate()
          }}
        >
          <div className="mt-4">
            <TextField
              label="Alasan pembatalan (wajib)"
              value={cancelReason}
              onChange={setCancelReason}
              placeholder="cth. pelanggan membatalkan via WA"
            />
          </div>
        </ConfirmDialog>
      )}

      {/* Konfirmasi tukar poin */}
      {redeemOpen && settings && (
        <ConfirmDialog
          title="Tukar Poin"
          message={`Tukar ${settings.redeem_points} poin milik ${order.customer.name} (saldo ${order.customer.points} poin) menjadi diskon sebesar harga ${formatQty(settings.redeem_kg, 'kg')} layanan acuan tukar? Tukar poin hanya bisa sekali per order.`}
          confirmLabel="Ya, tukar poin"
          danger={false}
          pending={redeem.isPending}
          onCancel={() => setRedeemOpen(false)}
          onConfirm={() => redeem.mutate()}
        />
      )}
    </div>
  )
}
