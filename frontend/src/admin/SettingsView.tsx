import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { RotateCcw, Save } from 'lucide-react'
import { api, waValid, type PublicSettings } from '../api'
import { NumberField, SkeletonCard, TextField, useToast } from '../ui'

interface SettingsForm {
  business_name: string
  whatsapp: string
  delivery_fee: number | null
  free_delivery_min_kg: number | null
  points_per_kg: number | null
  redeem_points: number | null
  redeem_kg: number | null
  slot_capacity: number | null
  example_tracking_code: string
}

export default function SettingsView() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const settingsQuery = useQuery({ queryKey: ['settings'], queryFn: api.settings })
  const [form, setForm] = useState<SettingsForm | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (settingsQuery.data && form === null) {
      const s = settingsQuery.data.settings
      setForm({
        business_name: s.business_name,
        whatsapp: s.whatsapp,
        delivery_fee: s.delivery_fee,
        free_delivery_min_kg: s.free_delivery_min_kg,
        points_per_kg: s.points_per_kg,
        redeem_points: s.redeem_points,
        redeem_kg: s.redeem_kg,
        slot_capacity: s.slot_capacity,
        example_tracking_code: s.example_tracking_code,
      })
    }
  }, [settingsQuery.data, form])

  const save = useMutation({
    mutationFn: () => {
      const payload: Partial<PublicSettings> = {
        business_name: form!.business_name.trim(),
        whatsapp: form!.whatsapp.trim(),
        delivery_fee: form!.delivery_fee!,
        free_delivery_min_kg: form!.free_delivery_min_kg!,
        points_per_kg: form!.points_per_kg!,
        redeem_points: form!.redeem_points!,
        redeem_kg: form!.redeem_kg!,
        slot_capacity: form!.slot_capacity!,
        example_tracking_code: form!.example_tracking_code.trim().toUpperCase(),
      }
      return api.updateSettings(payload)
    },
    onSuccess: (data) => {
      toast('ok', 'Pengaturan tersimpan. Halaman publik langsung memakai nilai terbaru.')
      const s = data.settings
      setForm({
        business_name: s.business_name, whatsapp: s.whatsapp, delivery_fee: s.delivery_fee,
        free_delivery_min_kg: s.free_delivery_min_kg, points_per_kg: s.points_per_kg,
        redeem_points: s.redeem_points, redeem_kg: s.redeem_kg, slot_capacity: s.slot_capacity,
        example_tracking_code: s.example_tracking_code,
      })
      queryClient.invalidateQueries({ queryKey: ['settings'] })
      queryClient.invalidateQueries({ queryKey: ['catalog'] })
    },
    onError: (e: Error) => setError(e.message),
  })

  if (settingsQuery.isError) {
    return (
      <p className="lk-alert-error flex flex-wrap items-center justify-between gap-2">
        <span>{(settingsQuery.error as Error).message}</span>
        <button className="lk-btn lk-btn-ghost lk-btn-sm" onClick={() => settingsQuery.refetch()}>
          <RotateCcw size={13} /> Muat ulang
        </button>
      </p>
    )
  }
  if (settingsQuery.isLoading || form === null) {
    return (
      <div className="space-y-3" aria-busy="true">
        <SkeletonCard className="h-10 w-64" />
        <SkeletonCard className="h-96 w-full" />
      </div>
    )
  }

  function validate(): boolean {
    if (!form) return false
    if (form.business_name.trim().length < 2) { setError('Nama usaha wajib diisi.'); return false }
    if (!waValid(form.whatsapp)) { setError('Format nomor WhatsApp usaha tidak valid. Contoh: 081234567890.'); return false }
    if (form.delivery_fee === null || form.delivery_fee < 0) { setError('Ongkos antar tidak boleh kosong atau negatif.'); return false }
    if (form.free_delivery_min_kg === null || form.free_delivery_min_kg < 0) { setError('Minimum gratis ongkir tidak boleh kosong atau negatif.'); return false }
    if (form.points_per_kg === null || form.points_per_kg < 0) { setError('Poin per kg tidak boleh kosong atau negatif.'); return false }
    if (form.redeem_points === null || form.redeem_points < 1) { setError('Poin untuk tukar minimal 1.'); return false }
    if (form.redeem_kg === null || form.redeem_kg < 1) { setError('Kg gratis tukar poin minimal 1.'); return false }
    if (form.slot_capacity === null || form.slot_capacity < 1) { setError('Kapasitas slot minimal 1.'); return false }
    if (form.example_tracking_code.trim() !== '' && !/^LK-[A-Z0-9]{8}$/.test(form.example_tracking_code.trim().toUpperCase())) {
      setError('Kode contoh lacak harus berformat LK-XXXXXXXX (8 karakter).')
      return false
    }
    setError('')
    return true
  }

  return (
    <div className="space-y-4">
      <h3 className="font-display text-xl font-extrabold tracking-wide uppercase">Pengaturan</h3>
      <form
        className="lk-card space-y-6 p-5 sm:p-6"
        onSubmit={(e) => { e.preventDefault(); if (validate()) save.mutate() }}
        noValidate
      >
        <section aria-label="Identitas usaha">
          <h4 className="mb-3 font-display text-base font-extrabold tracking-wide uppercase">Identitas Usaha</h4>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Nama usaha"
              value={form.business_name}
              onChange={(v) => setForm({ ...form, business_name: v })}
              placeholder="cth. LaundryKu"
              hint="Tampil sebagai judul utama halaman publik."
            />
            <TextField
              label="WhatsApp usaha"
              value={form.whatsapp}
              onChange={(v) => setForm({ ...form, whatsapp: v })}
              placeholder="08…"
              inputMode="tel"
              hint="Tujuan tombol konfirmasi antar-jemput pelanggan."
            />
          </div>
          <div className="mt-4 max-w-sm">
            <TextField
              label="Kode contoh lacak"
              value={form.example_tracking_code}
              onChange={(v) => setForm({ ...form, example_tracking_code: v.toUpperCase() })}
              placeholder="LK-XXXXXXXX"
              hint="Kode demo yang ditawarkan tombol “Coba kode contoh” di halaman Lacak."
            />
          </div>
        </section>

        <section className="receipt-sep pt-6" aria-label="Ongkos antar">
          <h4 className="mb-3 font-display text-base font-extrabold tracking-wide uppercase">Ongkos Antar</h4>
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField
              label="Ongkos antar"
              value={form.delivery_fee}
              onChange={(v) => setForm({ ...form, delivery_fee: v })}
              min={0}
              max={1000000}
              suffix="Rp"
            />
            <NumberField
              label="Minimum gratis ongkir"
              value={form.free_delivery_min_kg}
              onChange={(v) => setForm({ ...form, free_delivery_min_kg: v })}
              min={0}
              max={50}
              step={0.1}
              allowDecimal
              suffix="kg"
              hint="Layanan kg dengan jumlah mencapai angka ini bebas ongkos antar."
            />
          </div>
        </section>

        <section className="receipt-sep pt-6" aria-label="Skema poin">
          <h4 className="mb-3 font-display text-base font-extrabold tracking-wide uppercase">Skema Poin</h4>
          <div className="grid gap-4 sm:grid-cols-3">
            <NumberField
              label="Poin per kg"
              value={form.points_per_kg}
              onChange={(v) => setForm({ ...form, points_per_kg: v })}
              min={0}
              max={100}
              suffix="poin"
              hint="Per kg utuh order selesai."
            />
            <NumberField
              label="Poin untuk tukar"
              value={form.redeem_points}
              onChange={(v) => setForm({ ...form, redeem_points: v })}
              min={1}
              max={10000}
              suffix="poin"
            />
            <NumberField
              label="Kg gratis tukar poin"
              value={form.redeem_kg}
              onChange={(v) => setForm({ ...form, redeem_kg: v })}
              min={1}
              max={50}
              step={0.1}
              allowDecimal
              suffix="kg"
              hint="Nilai diskon = kg ini × harga layanan acuan tukar."
            />
          </div>
        </section>

        <section className="receipt-sep pt-6" aria-label="Antar-jemput">
          <h4 className="mb-3 font-display text-base font-extrabold tracking-wide uppercase">Antar-Jemput</h4>
          <div className="max-w-sm">
            <NumberField
              label="Kapasitas slot umum"
              value={form.slot_capacity}
              onChange={(v) => setForm({ ...form, slot_capacity: v })}
              min={1}
              max={100}
              suffix="slot"
              hint="Berlaku untuk outlet tanpa kapasitas khusus. Satu slot = blok 2 jam."
            />
          </div>
        </section>

        {error && <p className="lk-alert-error">{error}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="lk-btn lk-btn-primary" disabled={save.isPending}>
            <Save size={15} /> {save.isPending ? 'Menyimpan…' : 'Simpan pengaturan'}
          </button>
          <p className="text-xs text-ink/55">Setelah disimpan, katalog halaman publik langsung diperbarui.</p>
        </div>
      </form>
    </div>
  )
}
