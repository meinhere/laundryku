import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, PowerOff, RotateCcw } from 'lucide-react'
import { api, formatJam, type AdminOutlet } from '../api'
import {
  ConfirmDialog, EmptyState, Modal, NumberField, OpenBadge, TableSkeleton, TextField, useToast,
} from '../ui'

interface OutletForm {
  name: string
  address: string
  phone: string
  open_time: string
  close_time: string
  slot_capacity: number | null
  is_active: boolean
}

const EMPTY: OutletForm = {
  name: '', address: '', phone: '', open_time: '07:00', close_time: '20:00',
  slot_capacity: null, is_active: true,
}

export default function OutletsView() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const outletsQuery = useQuery({ queryKey: ['admin-outlets'], queryFn: api.outlets })
  const catalogQuery = useQuery({ queryKey: ['catalog'], queryFn: api.catalog })
  const [editing, setEditing] = useState<AdminOutlet | 'new' | null>(null)
  const [form, setForm] = useState<OutletForm>(EMPTY)
  const [error, setError] = useState('')
  const [deactivateTarget, setDeactivateTarget] = useState<AdminOutlet | null>(null)

  const openNow = new Map((catalogQuery.data?.outlets ?? []).map((o) => [o.id, o.is_open_now]))
  const defaultCapacity = catalogQuery.data?.settings.slot_capacity

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-outlets'] })
    queryClient.invalidateQueries({ queryKey: ['catalog'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  }

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        name: form.name.trim(),
        address: form.address.trim(),
        phone: form.phone.trim(),
        open_time: form.open_time,
        close_time: form.close_time,
        slot_capacity: form.slot_capacity,
        is_active: form.is_active,
      }
      return editing === 'new' ? api.createOutlet(payload) : api.updateOutlet((editing as AdminOutlet).id, payload)
    },
    onSuccess: () => {
      toast('ok', editing === 'new' ? 'Outlet baru ditambahkan.' : 'Outlet berhasil diperbarui.')
      setEditing(null)
      invalidate()
    },
    onError: (e: Error) => setError(e.message),
  })

  const deactivate = useMutation({
    mutationFn: (id: number) => api.deleteOutlet(id),
    onSuccess: () => {
      toast('ok', 'Outlet dinonaktifkan.')
      setDeactivateTarget(null)
      invalidate()
    },
    onError: (e: Error) => toast('error', e.message),
  })

  function openNew() {
    setForm(EMPTY)
    setError('')
    setEditing('new')
  }
  function openEdit(o: AdminOutlet) {
    setForm({
      name: o.name, address: o.address, phone: o.phone,
      open_time: o.open_time.slice(0, 5), close_time: o.close_time.slice(0, 5),
      slot_capacity: o.slot_capacity, is_active: o.is_active,
    })
    setError('')
    setEditing(o)
  }

  const outlets = outletsQuery.data?.data ?? []

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display text-xl font-extrabold tracking-wide uppercase">Outlet</h3>
        <button className="lk-btn lk-btn-primary" onClick={openNew}>
          <Plus size={16} /> Tambah outlet
        </button>
      </div>

      <section className="lk-card p-4 sm:p-5" aria-label="Daftar outlet">
        {outletsQuery.isLoading ? (
          <TableSkeleton rows={3} />
        ) : outletsQuery.isError ? (
          <p className="lk-alert-error flex flex-wrap items-center justify-between gap-2">
            <span>{(outletsQuery.error as Error).message}</span>
            <button className="lk-btn lk-btn-ghost lk-btn-sm" onClick={() => outletsQuery.refetch()}>
              <RotateCcw size={13} /> Muat ulang
            </button>
          </p>
        ) : outlets.length === 0 ? (
          <EmptyState title="Belum ada outlet" message="Tambahkan outlet pertama agar pelanggan bisa memesan antar-jemput." />
        ) : (
          <div className="table-scroll">
            <table className="lk-table">
              <thead>
                <tr><th>Nama</th><th>Alamat</th><th>Jam operasional</th><th>Kapasitas slot</th><th>Status</th><th>Aksi</th></tr>
              </thead>
              <tbody>
                {outlets.map((o) => (
                  <tr key={o.id} className={o.is_active ? '' : 'opacity-55'}>
                    <td className="font-semibold">
                      {o.name}
                      {o.is_active && openNow.has(o.id) && (
                        <span className="ml-2"><OpenBadge open={openNow.get(o.id)!} /></span>
                      )}
                      {o.phone && <><br /><span className="font-mono text-xs font-normal text-ink/55">{o.phone}</span></>}
                    </td>
                    <td>{o.address}</td>
                    <td className="font-mono whitespace-nowrap">{formatJam(o.open_time)}–{formatJam(o.close_time)} WIB</td>
                    <td className="font-mono">
                      {o.slot_capacity !== null ? o.slot_capacity : `Ikut pengaturan${defaultCapacity ? ` (${defaultCapacity})` : ''}`}
                    </td>
                    <td>
                      <span className={`lk-badge ${o.is_active ? 'bg-mint-soft text-pine' : 'bg-sand text-ink/60'}`}>
                        {o.is_active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-1.5">
                        <button className="lk-btn lk-btn-ghost lk-btn-sm" onClick={() => openEdit(o)}>
                          <Pencil size={13} /> Ubah
                        </button>
                        {o.is_active && (
                          <button className="lk-btn lk-btn-danger lk-btn-sm" onClick={() => setDeactivateTarget(o)}>
                            <PowerOff size={13} /> Nonaktifkan
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-ink/55">
          Jam operasional menentukan slot jemput (blok 2 jam sejak jam buka) dan badge Buka/Tutup di halaman publik.
          Kapasitas slot kosong berarti mengikuti kapasitas umum di Pengaturan.
        </p>
      </section>

      {editing && (
        <Modal title={editing === 'new' ? 'Tambah Outlet' : 'Ubah Outlet'} onClose={() => setEditing(null)}>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (form.name.trim().length < 2) { setError('Nama outlet wajib diisi.'); return }
              if (form.address.trim().length < 5) { setError('Alamat outlet wajib diisi.'); return }
              if (!form.open_time || !form.close_time) { setError('Jam buka dan jam tutup wajib diisi.'); return }
              if (form.close_time <= form.open_time) { setError('Jam tutup harus setelah jam buka.'); return }
              setError('')
              save.mutate()
            }}
            noValidate
          >
            <TextField label="Nama outlet" value={form.name} onChange={(v) => setForm({ ...form, name: v })} placeholder="cth. Outlet Pusat" />
            <label className="flex flex-col gap-1">
              <span className="lk-label">Alamat</span>
              <textarea className="lk-input" rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Jalan, nomor, kota…" />
            </label>
            <TextField label="Telepon" value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} placeholder="08…" inputMode="tel" />
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className="lk-label">Jam buka</span>
                <input type="time" className="lk-input font-mono" value={form.open_time} onChange={(e) => setForm({ ...form, open_time: e.target.value })} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="lk-label">Jam tutup</span>
                <input type="time" className="lk-input font-mono" value={form.close_time} onChange={(e) => setForm({ ...form, close_time: e.target.value })} />
              </label>
            </div>
            <NumberField
              label="Kapasitas slot jemput (opsional)"
              value={form.slot_capacity}
              onChange={(v) => setForm({ ...form, slot_capacity: v })}
              min={1}
              max={100}
              optional
              suffix="slot"
              hint={`Kosongkan untuk mengikuti pengaturan umum${defaultCapacity ? ` (${defaultCapacity} slot)` : ''}.`}
            />
            <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 text-sm font-semibold">
              <input
                type="checkbox"
                className="h-5 w-5 accent-[#1b6a58]"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              />
              Outlet aktif (tampil di halaman publik)
            </label>
            {error && <p className="lk-alert-error">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="lk-btn lk-btn-ghost" onClick={() => setEditing(null)} disabled={save.isPending}>Batal</button>
              <button type="submit" className="lk-btn lk-btn-primary" disabled={save.isPending}>
                {save.isPending ? 'Menyimpan…' : 'Simpan outlet'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deactivateTarget && (
        <ConfirmDialog
          title="Nonaktifkan Outlet"
          message={`Outlet “${deactivateTarget.name}” akan disembunyikan dari halaman publik dan tidak menerima permintaan jemput baru. Data order lama tetap tersimpan.`}
          confirmLabel="Ya, nonaktifkan"
          pending={deactivate.isPending}
          onCancel={() => setDeactivateTarget(null)}
          onConfirm={() => deactivate.mutate(deactivateTarget.id)}
        />
      )}
    </div>
  )
}
