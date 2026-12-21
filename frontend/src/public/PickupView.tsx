import { useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  CheckCircle2, Copy, MessageCircle, RotateCcw, TriangleAlert, Truck,
} from 'lucide-react'
import {
  api, formatJam, formatQty, formatTanggalKalender, hariIniJakarta, hitungHarga,
  rupiah, tambahHari, waValid, type PickupCreateResult,
} from '../api'
import { NumberField, SectionTitle, SkeletonCard, TextField, useToast } from '../ui'

interface FormErrors {
  outlet?: string; service?: string; qty?: string; date?: string
  slot?: string; name?: string; wa?: string; address?: string
}

function SuccessPanel({ result, onReset }: { result: PickupCreateResult; onReset: () => void }) {
  const toast = useToast()
  const r = result.request

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(result.whatsapp_message)
      toast('ok', 'Pesan WhatsApp berhasil disalin.')
    } catch {
      toast('error', 'Gagal menyalin pesan. Salin manual dari teks di bawah.')
    }
  }

  return (
    <div className="lk-card animate-rise mx-auto max-w-2xl p-5 sm:p-6">
      <p className="flex items-center gap-2 font-display text-xl font-extrabold tracking-wide text-pine uppercase">
        <CheckCircle2 size={22} /> Permintaan jemput tercatat
      </p>
      <div className="mt-4">
        <p className="lk-label">Kode jemput</p>
        <p className="font-mono text-3xl font-bold tracking-wider">{r.code}</p>
      </div>
      <dl className="receipt-sep mt-4 grid gap-2.5 pt-4 text-sm sm:grid-cols-2">
        <div><dt className="lk-label">Outlet</dt><dd className="mt-0.5 font-semibold">{r.outlet_name}</dd></div>
        <div><dt className="lk-label">Layanan</dt><dd className="mt-0.5 font-semibold">{r.service_name} · {formatQty(r.estimated_qty, r.unit)}</dd></div>
        <div><dt className="lk-label">Tanggal</dt><dd className="mt-0.5 font-semibold">{formatTanggalKalender(r.scheduled_date)}</dd></div>
        <div><dt className="lk-label">Jam jemput</dt><dd className="mt-0.5 font-mono font-semibold">{formatJam(r.slot_start)}–{formatJam(r.slot_end)} WIB</dd></div>
      </dl>
      <div className="receipt-sep mt-4 space-y-1.5 pt-4 font-mono text-sm">
        <p className="flex justify-between"><span className="text-ink/60">Estimasi subtotal</span><span>{rupiah(result.estimate.subtotal)}</span></p>
        <p className="flex justify-between"><span className="text-ink/60">Ongkos antar</span><span>{result.estimate.delivery_fee === 0 ? 'Gratis' : rupiah(result.estimate.delivery_fee)}</span></p>
        <p className="flex justify-between text-base font-bold"><span>Estimasi total</span><span>{rupiah(result.estimate.total)}</span></p>
        <p className="pt-1 font-sans text-xs text-ink/60">Total final dihitung dari berat/jumlah sebenarnya saat cucian diterima outlet.</p>
      </div>

      <p className="mt-4 text-sm leading-relaxed text-ink/80">
        Langkah terakhir: kirim konfirmasi ke WhatsApp outlet agar permintaanmu segera diproses admin.
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <a href={result.whatsapp_url} target="_blank" rel="noreferrer" className="lk-btn lk-btn-mint flex-1 font-display tracking-wide uppercase">
          <MessageCircle size={17} /> Kirim ke WhatsApp
        </a>
        <button className="lk-btn lk-btn-ghost" onClick={copyMessage}>
          <Copy size={15} /> Salin pesan
        </button>
      </div>
      <pre className="mt-4 max-h-44 overflow-auto rounded-md border border-sand bg-paper p-3 font-mono text-xs whitespace-pre-wrap">{result.whatsapp_message}</pre>
      <button className="lk-btn lk-btn-ghost lk-btn-sm mt-4" onClick={onReset}>
        <RotateCcw size={13} /> Buat permintaan lain
      </button>
    </div>
  )
}

export default function PickupView() {
  const toast = useToast()
  const catalogQuery = useQuery({ queryKey: ['catalog'], queryFn: api.catalog })
  const today = hariIniJakarta()
  const maxDate = tambahHari(today, 14)

  const [outletId, setOutletId] = useState<number | null>(null)
  const [serviceId, setServiceId] = useState<number | null>(null)
  const [qty, setQty] = useState<number | null>(null)
  const [date, setDate] = useState(today)
  const [slotStart, setSlotStart] = useState('')
  const [name, setName] = useState('')
  const [wa, setWa] = useState('')
  const [address, setAddress] = useState('')
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<FormErrors>({})
  const [serverError, setServerError] = useState('')
  const [result, setResult] = useState<PickupCreateResult | null>(null)

  const catalog = catalogQuery.data
  const service = catalog?.services.find((s) => s.id === serviceId) ?? catalog?.services[0]
  const activeServiceId = service?.id ?? null
  const activeOutletId = outletId ?? catalog?.outlets[0]?.id ?? null
  const isKg = service?.unit === 'kg'

  const slotsQuery = useQuery({
    queryKey: ['pickup-slots', activeOutletId, date],
    queryFn: () => api.pickupSlots(activeOutletId!, date),
    enabled: activeOutletId !== null && date !== '',
  })

  const preview = useMemo(() => {
    if (!service || !catalog || qty === null || qty <= 0) return null
    return hitungHarga(service, qty, 'antar', catalog.settings)
  }, [service, catalog, qty])

  const create = useMutation({
    mutationFn: () =>
      api.createPickup({
        outlet_id: activeOutletId!,
        customer_name: name.trim(),
        whatsapp: wa.trim(),
        address: address.trim(),
        service_id: activeServiceId!,
        estimated_qty: qty!,
        scheduled_date: date,
        slot_start: slotStart,
        note: note.trim() || undefined,
      }),
    onSuccess: (data) => {
      setResult(data)
      setServerError('')
      toast('ok', 'Permintaan antar-jemput berhasil dibuat.')
    },
    onError: (e: Error) => setServerError(e.message),
  })

  function validate(): boolean {
    const next: FormErrors = {}
    if (activeOutletId === null) next.outlet = 'Pilih outlet terlebih dahulu.'
    if (activeServiceId === null) next.service = 'Pilih layanan terlebih dahulu.'
    if (qty === null) next.qty = 'Estimasi jumlah wajib diisi.'
    else if (isKg && (qty < 0.1 || qty > 50)) next.qty = 'Jumlah kg harus antara 0,1 dan 50.'
    else if (!isKg && (qty < 1 || qty > 100)) next.qty = 'Jumlah pcs harus antara 1 dan 100.'
    if (!date) next.date = 'Tanggal jemput wajib diisi.'
    else if (date < today) next.date = 'Tanggal jemput tidak boleh sebelum hari ini.'
    else if (date > maxDate) next.date = 'Tanggal jemput maksimal 14 hari dari hari ini.'
    if (!slotStart) next.slot = 'Pilih jam jemput yang tersedia.'
    if (name.trim().length < 2) next.name = 'Nama wajib diisi (minimal 2 huruf).'
    if (!wa.trim()) next.wa = 'Nomor WhatsApp wajib diisi.'
    else if (!waValid(wa)) next.wa = 'Format nomor WhatsApp tidak valid. Contoh: 081234567890.'
    if (address.trim().length < 8) next.address = 'Alamat jemput wajib diisi lebih lengkap (minimal 8 huruf).'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  function resetForm() {
    setResult(null)
    setQty(null)
    setSlotStart('')
    setNote('')
    setErrors({})
    setServerError('')
  }

  if (catalogQuery.isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10" aria-busy="true">
        <SkeletonCard className="mb-4 h-9 w-64" />
        <SkeletonCard className="h-96 w-full" />
      </div>
    )
  }
  if (catalogQuery.isError) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16">
        <div className="lk-card mx-auto max-w-md p-6 text-center">
          <TriangleAlert className="mx-auto mb-3 text-coral" size={36} />
          <h2 className="font-display text-xl font-extrabold uppercase">Formulir belum bisa dimuat</h2>
          <p className="mt-2 text-sm text-ink/70">{(catalogQuery.error as Error).message}</p>
          <button className="lk-btn lk-btn-mint mt-4" onClick={() => catalogQuery.refetch()}>
            <RotateCcw size={16} /> Coba lagi
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <SectionTitle no="01" title="Pesan Antar-Jemput" />
      <p className="mb-6 max-w-2xl text-sm leading-relaxed text-ink/75 sm:text-base">
        Isi formulir berikut, pilih jam jemput yang masih tersedia, lalu konfirmasi lewat WhatsApp.
        Harga final dihitung dari berat atau jumlah sebenarnya saat cucian diterima.
      </p>

      {result ? (
        <SuccessPanel result={result} onReset={resetForm} />
      ) : (
        <form
          className="grid items-start gap-5 lg:grid-cols-[1fr_340px]"
          onSubmit={(e) => {
            e.preventDefault()
            setServerError('')
            if (validate()) create.mutate()
          }}
          noValidate
        >
          <section className="lk-card space-y-4 p-5 sm:p-6" aria-label="Formulir antar-jemput">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className="lk-label">Outlet</span>
                <select
                  className="lk-input"
                  value={activeOutletId ?? ''}
                  aria-invalid={errors.outlet ? true : undefined}
                  onChange={(e) => { setOutletId(Number(e.target.value)); setSlotStart('') }}
                >
                  {(catalog?.outlets ?? []).map((o) => (
                    <option key={o.id} value={o.id}>{o.name} — {formatJam(o.open_time)}–{formatJam(o.close_time)}</option>
                  ))}
                </select>
                {errors.outlet && <span className="text-xs font-semibold text-coral">{errors.outlet}</span>}
              </label>

              <label className="flex flex-col gap-1">
                <span className="lk-label">Layanan</span>
                <select
                  className="lk-input"
                  value={activeServiceId ?? ''}
                  aria-invalid={errors.service ? true : undefined}
                  onChange={(e) => { setServiceId(Number(e.target.value)); setQty(null) }}
                >
                  {(catalog?.services ?? []).map((s) => (
                    <option key={s.id} value={s.id}>{s.name} — {rupiah(s.price)}/{s.unit}</option>
                  ))}
                </select>
                {errors.service && <span className="text-xs font-semibold text-coral">{errors.service}</span>}
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <NumberField
                key={service?.unit ?? 'kg'}
                label={isKg ? 'Estimasi berat' : 'Estimasi jumlah'}
                value={qty}
                onChange={setQty}
                min={isKg ? 0.1 : 1}
                max={isKg ? 50 : 100}
                step={isKg ? 0.01 : 1}
                allowDecimal={isKg}
                suffix={isKg ? 'kg' : 'pcs'}
                error={errors.qty}
                hint={isKg ? 'Perkiraan saja; ditimbang ulang di outlet.' : 'Perkiraan jumlah potong.'}
              />
              <label className="flex flex-col gap-1">
                <span className="lk-label">Tanggal jemput</span>
                <input
                  type="date"
                  lang="id-ID"
                  className="lk-input"
                  value={date}
                  min={today}
                  max={maxDate}
                  aria-invalid={errors.date ? true : undefined}
                  onChange={(e) => { setDate(e.target.value); setSlotStart('') }}
                />
                {errors.date ? (
                  <span className="text-xs font-semibold text-coral">{errors.date}</span>
                ) : (
                  <span className="text-xs text-ink/55">
                    {date ? `${formatTanggalKalender(date)} · Maksimal 14 hari dari hari ini.` : 'Maksimal 14 hari dari hari ini.'}
                  </span>
                )}
              </label>
            </div>

            <div>
              <span className="lk-label">Jam jemput</span>
              {slotsQuery.isLoading ? (
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3" aria-busy="true">
                  {[0, 1, 2, 3, 4, 5].map((i) => <SkeletonCard key={i} className="h-14 w-full" />)}
                </div>
              ) : slotsQuery.isError ? (
                <p className="lk-alert-error mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span>{(slotsQuery.error as Error).message}</span>
                  <button type="button" className="lk-btn lk-btn-ghost lk-btn-sm" onClick={() => slotsQuery.refetch()}>
                    <RotateCcw size={13} /> Muat ulang
                  </button>
                </p>
              ) : (slotsQuery.data?.slots.length ?? 0) === 0 ? (
                <p className="lk-alert-warn mt-2">Tidak ada jam jemput pada tanggal ini. Coba tanggal lain.</p>
              ) : (
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Pilih jam jemput">
                  {slotsQuery.data!.slots.map((slot) => {
                    const selected = slotStart === slot.start
                    return (
                      <button
                        key={slot.start}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={!slot.available}
                        onClick={() => setSlotStart(slot.start)}
                        className={`rounded-md border-[1.5px] px-2 py-2.5 text-center transition-all ${
                          selected
                            ? 'border-ink bg-mint shadow-[3px_3px_0_#0e3b33]'
                            : slot.available
                              ? 'border-ink bg-cream hover:bg-mint-soft'
                              : 'cursor-not-allowed border-ink/25 bg-sand/60 text-ink/40'
                        }`}
                      >
                        <span className="block font-mono text-sm font-bold">{formatJam(slot.start)}–{formatJam(slot.end)}</span>
                        <span className="block text-[11px] font-semibold">
                          {slot.available ? `Sisa ${slot.remaining} slot` : 'Penuh'}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
              {errors.slot && <p className="mt-1.5 text-xs font-semibold text-coral">{errors.slot}</p>}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Nama"
                value={name}
                onChange={setName}
                placeholder="cth. Sari Wulandari"
                error={errors.name}
                autoComplete="name"
              />
              <TextField
                label="Nomor WhatsApp"
                value={wa}
                onChange={setWa}
                placeholder="08…"
                error={errors.wa}
                inputMode="tel"
                autoComplete="tel"
                hint="Dipakai admin untuk konfirmasi jemput."
              />
            </div>

            <label className="flex flex-col gap-1">
              <span className="lk-label">Alamat jemput</span>
              <textarea
                className="lk-input"
                rows={2}
                value={address}
                placeholder="Jalan, nomor rumah, patokan…"
                aria-invalid={errors.address ? true : undefined}
                onChange={(e) => setAddress(e.target.value)}
              />
              {errors.address && <span className="text-xs font-semibold text-coral">{errors.address}</span>}
            </label>

            <label className="flex flex-col gap-1">
              <span className="lk-label">Catatan (opsional)</span>
              <textarea
                className="lk-input"
                rows={2}
                value={note}
                placeholder="cth. titip di pos satpam, ada noda di kerah…"
                onChange={(e) => setNote(e.target.value)}
              />
            </label>

            {serverError && <p className="lk-alert-error">{serverError}</p>}
          </section>

          <aside className="lk-card p-5 lg:sticky lg:top-20" aria-label="Ringkasan estimasi">
            <h3 className="flex items-center gap-2 font-display text-base font-extrabold tracking-wide uppercase">
              <Truck size={18} className="text-moss" /> Estimasi
            </h3>
            {service && preview ? (
              <div className="mt-3 space-y-2 font-mono text-sm">
                <p className="flex justify-between gap-2"><span className="text-ink/60">Layanan</span><span className="text-right font-sans font-semibold">{service.name}</span></p>
                <p className="flex justify-between"><span className="text-ink/60">Jumlah</span><span>{formatQty(qty!, service.unit)}</span></p>
                <div className="receipt-sep space-y-1.5 pt-3">
                  <p className="flex justify-between"><span className="text-ink/60">Subtotal</span><span>{rupiah(preview.subtotal)}</span></p>
                  <p className="flex justify-between"><span className="text-ink/60">Ongkos antar</span><span>{preview.delivery_fee === 0 ? 'Gratis' : rupiah(preview.delivery_fee)}</span></p>
                  <p className="flex justify-between text-base font-bold"><span>Total estimasi</span><span>{rupiah(preview.total)}</span></p>
                </div>
                <p className="pt-1 font-sans text-xs leading-relaxed text-ink/60">
                  {isKg && catalog && qty! >= catalog.settings.free_delivery_min_kg
                    ? `Ongkos antar gratis karena mencapai ${formatQty(catalog.settings.free_delivery_min_kg, 'kg')}.`
                    : 'Estimasi mengikuti tarif katalog; total final dari server setelah cucian diterima.'}
                </p>
              </div>
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-ink/65">
                Isi estimasi jumlah untuk melihat perkiraan biaya. Ongkos antar gratis untuk layanan kg
                mulai {catalog ? formatQty(catalog.settings.free_delivery_min_kg, 'kg') : '—'}.
              </p>
            )}
            <button
              type="submit"
              className="lk-btn lk-btn-primary mt-5 w-full font-display tracking-wide uppercase"
              disabled={create.isPending}
            >
              {create.isPending ? 'Mengirim…' : 'Kirim permintaan jemput'}
            </button>
            <p className="mt-2.5 text-center text-xs text-ink/55">
              Maksimal 3 permintaan aktif per nomor WhatsApp.
            </p>
          </aside>
        </form>
      )}
    </div>
  )
}
