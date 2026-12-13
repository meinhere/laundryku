import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Gift, Pencil, Plus, PowerOff, RotateCcw } from 'lucide-react'
import { api, rupiah, type AdminService, type Unit } from '../api'
import {
  ConfirmDialog, EmptyState, Modal, NumberField, TableSkeleton, TextField, useToast,
} from '../ui'

interface ServiceForm {
  name: string
  unit: Unit
  price: number | null
  duration_days: number | null
  is_active: boolean
  is_redeem_reference: boolean
}

const EMPTY: ServiceForm = { name: '', unit: 'kg', price: null, duration_days: 2, is_active: true, is_redeem_reference: false }

export default function ServicesView() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const servicesQuery = useQuery({ queryKey: ['admin-services'], queryFn: api.services })
  const [editing, setEditing] = useState<AdminService | 'new' | null>(null)
  const [form, setForm] = useState<ServiceForm>(EMPTY)
  const [error, setError] = useState('')
  const [deactivateTarget, setDeactivateTarget] = useState<AdminService | null>(null)

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-services'] })
    queryClient.invalidateQueries({ queryKey: ['catalog'] })
  }

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        name: form.name.trim(),
        unit: form.unit,
        price: form.price!,
        duration_days: form.duration_days!,
        is_active: form.is_active,
        is_redeem_reference: form.is_redeem_reference,
      }
      return editing === 'new' ? api.createService(payload) : api.updateService((editing as AdminService).id, payload)
    },
    onSuccess: () => {
      toast('ok', editing === 'new' ? 'Layanan baru ditambahkan.' : 'Layanan berhasil diperbarui.')
      setEditing(null)
      invalidate()
    },
    onError: (e: Error) => setError(e.message),
  })

  const deactivate = useMutation({
    mutationFn: (id: number) => api.deleteService(id),
    onSuccess: () => {
      toast('ok', 'Layanan dinonaktifkan. Order lama tidak terpengaruh.')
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
  function openEdit(s: AdminService) {
    setForm({
      name: s.name, unit: s.unit, price: s.price, duration_days: s.duration_days,
      is_active: s.is_active, is_redeem_reference: s.is_redeem_reference,
    })
    setError('')
    setEditing(s)
  }

  const services = servicesQuery.data?.data ?? []

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display text-xl font-extrabold tracking-wide uppercase">Layanan</h3>
        <button className="lk-btn lk-btn-primary" onClick={openNew}>
          <Plus size={16} /> Tambah layanan
        </button>
      </div>

      <section className="lk-card p-4 sm:p-5" aria-label="Daftar layanan">
        {servicesQuery.isLoading ? (
          <TableSkeleton rows={4} />
        ) : servicesQuery.isError ? (
          <p className="lk-alert-error flex flex-wrap items-center justify-between gap-2">
            <span>{(servicesQuery.error as Error).message}</span>
            <button className="lk-btn lk-btn-ghost lk-btn-sm" onClick={() => servicesQuery.refetch()}>
              <RotateCcw size={13} /> Muat ulang
            </button>
          </p>
        ) : services.length === 0 ? (
          <EmptyState title="Belum ada layanan" message="Tambahkan layanan pertama, misalnya Cuci Kering per kg." />
        ) : (
          <div className="table-scroll">
            <table className="lk-table">
              <thead>
                <tr><th>Nama</th><th>Satuan</th><th>Harga</th><th>Durasi</th><th>Status</th><th>Aksi</th></tr>
              </thead>
              <tbody>
                {services.map((s) => (
                  <tr key={s.id} className={s.is_active ? '' : 'opacity-55'}>
                    <td className="font-semibold">
                      {s.name}
                      {s.is_redeem_reference && (
                        <span className="lk-badge ml-2 bg-mint text-ink"><Gift size={11} /> Acuan tukar poin</span>
                      )}
                    </td>
                    <td className="font-mono">{s.unit}</td>
                    <td className="font-mono">{rupiah(s.price)}/{s.unit}</td>
                    <td>{s.duration_days} hari</td>
                    <td>
                      <span className={`lk-badge ${s.is_active ? 'bg-mint-soft text-pine' : 'bg-sand text-ink/60'}`}>
                        {s.is_active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-1.5">
                        <button className="lk-btn lk-btn-ghost lk-btn-sm" onClick={() => openEdit(s)}>
                          <Pencil size={13} /> Ubah
                        </button>
                        {s.is_active && (
                          <button className="lk-btn lk-btn-danger lk-btn-sm" onClick={() => setDeactivateTarget(s)}>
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
          Menonaktifkan layanan hanya menyembunyikannya dari katalog & order baru; riwayat order lama tetap utuh.
          Menandai satu layanan sebagai acuan tukar poin otomatis melepas tanda dari layanan lain.
        </p>
      </section>

      {editing && (
        <Modal title={editing === 'new' ? 'Tambah Layanan' : 'Ubah Layanan'} onClose={() => setEditing(null)}>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (form.name.trim().length < 2) { setError('Nama layanan wajib diisi.'); return }
              if (form.price === null || form.price < 1) { setError('Harga layanan minimal Rp1.'); return }
              if (form.duration_days === null || form.duration_days < 1 || form.duration_days > 14) {
                setError('Durasi pengerjaan harus antara 1 dan 14 hari.')
                return
              }
              setError('')
              save.mutate()
            }}
            noValidate
          >
            <TextField label="Nama layanan" value={form.name} onChange={(v) => setForm({ ...form, name: v })} placeholder="cth. Cuci Kering Lipat" />
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className="lk-label">Satuan</span>
                <select className="lk-input" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value as Unit })}>
                  <option value="kg">Per kg (kiloan)</option>
                  <option value="pcs">Per pcs (satuan)</option>
                </select>
              </label>
              <NumberField
                label="Harga"
                value={form.price}
                onChange={(v) => setForm({ ...form, price: v })}
                min={1}
                max={10000000}
                suffix="Rp"
                hint={`Per ${form.unit}.`}
              />
            </div>
            <NumberField
              label="Durasi pengerjaan"
              value={form.duration_days}
              onChange={(v) => setForm({ ...form, duration_days: v })}
              min={1}
              max={14}
              suffix="hari"
              hint="Estimasi selesai = tanggal terima + durasi ini."
            />
            <div className="space-y-2.5">
              <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 text-sm font-semibold">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-[#1b6a58]"
                  checked={form.is_active}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                />
                Layanan aktif (tampil di katalog)
              </label>
              <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 text-sm font-semibold">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-[#1b6a58]"
                  checked={form.is_redeem_reference}
                  onChange={(e) => setForm({ ...form, is_redeem_reference: e.target.checked })}
                />
                Acuan tukar poin (harga layanan ini jadi nilai diskon tukar poin)
              </label>
            </div>
            {error && <p className="lk-alert-error">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="lk-btn lk-btn-ghost" onClick={() => setEditing(null)} disabled={save.isPending}>Batal</button>
              <button type="submit" className="lk-btn lk-btn-primary" disabled={save.isPending}>
                {save.isPending ? 'Menyimpan…' : 'Simpan layanan'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deactivateTarget && (
        <ConfirmDialog
          title="Nonaktifkan Layanan"
          message={`Layanan “${deactivateTarget.name}” akan disembunyikan dari katalog dan tidak bisa dipilih untuk order baru. Order lama tetap tercatat apa adanya.`}
          confirmLabel="Ya, nonaktifkan"
          pending={deactivate.isPending}
          onCancel={() => setDeactivateTarget(null)}
          onConfirm={() => deactivate.mutate(deactivateTarget.id)}
        />
      )}
    </div>
  )
}
