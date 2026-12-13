import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { RotateCcw, Search, Star, X } from 'lucide-react'
import { api, formatTanggalSingkat } from '../api'
import {
  EmptyState, Modal, NumberField, Pagination, SkeletonCard, TableSkeleton,
  TextField, useToast,
} from '../ui'

function CustomerDetailPanel({ customerId, onClose }: { customerId: number; onClose: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const detailQuery = useQuery({ queryKey: ['customer', customerId], queryFn: () => api.customer(customerId) })
  const [adjustOpen, setAdjustOpen] = useState(false)
  const [delta, setDelta] = useState<number | null>(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')

  const adjust = useMutation({
    mutationFn: () => api.adjustPoints(customerId, { delta: delta!, reason: reason.trim() }),
    onSuccess: (data) => {
      toast('ok', `Poin ${data.customer.name} sekarang ${data.customer.points}.`)
      setAdjustOpen(false)
      setDelta(null)
      setReason('')
      queryClient.invalidateQueries({ queryKey: ['customer', customerId] })
      queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
    onError: (e: Error) => setError(e.message),
  })

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-3" aria-busy="true">
        <SkeletonCard className="h-10 w-64" />
        <SkeletonCard className="h-64 w-full" />
      </div>
    )
  }
  if (detailQuery.isError || !detailQuery.data) {
    return (
      <p className="lk-alert-error flex flex-wrap items-center justify-between gap-2">
        <span>{(detailQuery.error as Error)?.message ?? 'Detail pelanggan gagal dimuat.'}</span>
        <span className="flex gap-2">
          <button className="lk-btn lk-btn-ghost lk-btn-sm" onClick={() => detailQuery.refetch()}>
            <RotateCcw size={13} /> Muat ulang
          </button>
          <button className="lk-btn lk-btn-ghost lk-btn-sm" onClick={onClose}>Kembali</button>
        </span>
      </p>
    )
  }

  const c = detailQuery.data.customer

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-2xl font-extrabold tracking-wide uppercase">{c.name}</h3>
          <p className="font-mono text-sm text-ink/60">{c.whatsapp} · {c.orders_count} order</p>
        </div>
        <button className="lk-btn lk-btn-ghost lk-btn-sm" onClick={onClose}>
          <X size={14} /> Kembali ke daftar
        </button>
      </div>

      <section className="lk-card flex flex-wrap items-center justify-between gap-4 p-5" aria-label="Saldo poin pelanggan">
        <div>
          <p className="lk-label">Saldo poin</p>
          <p className="mt-1 flex items-center gap-2 font-mono text-4xl font-bold">
            <Star size={28} className="text-amber" fill="currentColor" /> {c.points}
          </p>
        </div>
        <button className="lk-btn lk-btn-primary" onClick={() => { setError(''); setAdjustOpen(true) }}>
          Sesuaikan poin
        </button>
      </section>

      <section className="lk-card p-5" aria-label="Riwayat poin pelanggan">
        <h4 className="font-display text-base font-extrabold tracking-wide uppercase">Riwayat Poin</h4>
        {c.ledger.length === 0 ? (
          <p className="mt-3 text-sm text-ink/65">Belum ada riwayat poin untuk pelanggan ini.</p>
        ) : (
          <div className="table-scroll mt-3">
            <table className="lk-table">
              <thead>
                <tr><th>Tanggal</th><th>Keterangan</th><th>Order</th><th>Perubahan</th><th>Saldo akhir</th></tr>
              </thead>
              <tbody>
                {c.ledger.map((l) => (
                  <tr key={l.id}>
                    <td className="whitespace-nowrap">{formatTanggalSingkat(l.at)}</td>
                    <td>{l.reason}</td>
                    <td className="font-mono text-xs">{l.order_code ?? '—'}</td>
                    <td className={`font-mono font-bold ${l.delta >= 0 ? 'text-moss' : 'text-coral'}`}>
                      {l.delta >= 0 ? `+${l.delta}` : l.delta}
                    </td>
                    <td className="font-mono">{l.balance_after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {adjustOpen && (
        <Modal title="Sesuaikan Poin" onClose={() => setAdjustOpen(false)}>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (delta === null || delta === 0) { setError('Penyesuaian poin tidak boleh nol.'); return }
              if (c.points + delta < 0) { setError(`Saldo akhir tidak boleh negatif (saldo sekarang ${c.points} poin).`); return }
              if (reason.trim().length < 3) { setError('Alasan penyesuaian wajib diisi.'); return }
              setError('')
              adjust.mutate()
            }}
            noValidate
          >
            <p className="text-sm text-ink/75">
              Saldo <strong>{c.name}</strong> sekarang <span className="font-mono font-bold">{c.points} poin</span>.
              Isi angka positif untuk menambah, negatif untuk mengurangi.
            </p>
            <NumberField
              label="Penyesuaian poin"
              value={delta}
              onChange={setDelta}
              min={-10000}
              max={10000}
              allowNegative
              suffix="poin"
              hint="Contoh: 10 untuk bonus, −5 untuk koreksi."
            />
            <TextField label="Alasan (wajib)" value={reason} onChange={setReason} placeholder="cth. kompensasi keterlambatan" />
            {delta !== null && delta !== 0 && (
              <p className="lk-alert-ok font-mono">
                Saldo akhir: {c.points} {delta >= 0 ? '+' : '−'} {Math.abs(delta)} = {c.points + delta} poin
              </p>
            )}
            {error && <p className="lk-alert-error">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="lk-btn lk-btn-ghost" onClick={() => setAdjustOpen(false)} disabled={adjust.isPending}>Batal</button>
              <button type="submit" className="lk-btn lk-btn-primary" disabled={adjust.isPending}>
                {adjust.isPending ? 'Menyimpan…' : 'Simpan penyesuaian'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}

export default function CustomersView() {
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState<number | null>(null)

  useEffect(() => {
    const t = window.setTimeout(() => { setSearch(searchInput.trim()); setPage(1) }, 400)
    return () => window.clearTimeout(t)
  }, [searchInput])

  const customersQuery = useQuery({
    queryKey: ['customers', search, page],
    queryFn: () => api.customers({ search: search || undefined, page, per_page: 15 }),
  })

  if (selectedId !== null) {
    return <CustomerDetailPanel customerId={selectedId} onClose={() => setSelectedId(null)} />
  }

  const data = customersQuery.data

  return (
    <div className="space-y-4">
      <h3 className="font-display text-xl font-extrabold tracking-wide uppercase">Pelanggan</h3>

      <div className="lk-card p-4">
        <label className="flex flex-col gap-1">
          <span className="lk-label">Cari nama / nomor WhatsApp</span>
          <span className="relative block max-w-md">
            <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink/45" />
            <input
              className="lk-input"
              style={{ paddingLeft: '2rem' }}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Nama atau 08…"
            />
          </span>
        </label>
      </div>

      <section className="lk-card p-4 sm:p-5" aria-label="Daftar pelanggan">
        {customersQuery.isLoading ? (
          <TableSkeleton rows={6} />
        ) : customersQuery.isError ? (
          <p className="lk-alert-error flex flex-wrap items-center justify-between gap-2">
            <span>{(customersQuery.error as Error).message}</span>
            <button className="lk-btn lk-btn-ghost lk-btn-sm" onClick={() => customersQuery.refetch()}>
              <RotateCcw size={13} /> Muat ulang
            </button>
          </p>
        ) : !data || data.data.length === 0 ? (
          <EmptyState
            title="Tidak ada pelanggan"
            message="Belum ada pelanggan yang cocok. Pelanggan tercatat otomatis saat order pertama dibuat."
          />
        ) : (
          <>
            <div className="table-scroll">
              <table className="lk-table">
                <thead>
                  <tr><th>Nama</th><th>WhatsApp</th><th>Poin</th><th>Total order</th><th>Aksi</th></tr>
                </thead>
                <tbody>
                  {data.data.map((c) => (
                    <tr key={c.id}>
                      <td className="font-semibold">{c.name}</td>
                      <td className="font-mono">{c.whatsapp}</td>
                      <td className="font-mono font-bold">
                        <span className="inline-flex items-center gap-1">
                          <Star size={13} className="text-amber" fill="currentColor" /> {c.points}
                        </span>
                      </td>
                      <td className="font-mono">{c.orders_count}</td>
                      <td>
                        <button className="lk-btn lk-btn-ghost lk-btn-sm" onClick={() => setSelectedId(c.id)}>
                          Detail & poin
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={data.meta.current_page} lastPage={data.meta.last_page} total={data.meta.total} onPage={setPage} />
          </>
        )}
      </section>
    </div>
  )
}
