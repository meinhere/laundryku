import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Gift, Search, Sparkles, Star } from 'lucide-react'
import { api, formatQty, formatTanggalSingkat, waValid } from '../api'
import { SectionTitle, SkeletonCard, TextField } from '../ui'

export default function PointsView() {
  const catalogQuery = useQuery({ queryKey: ['catalog'], queryFn: api.catalog })
  const [wa, setWa] = useState('')
  const [error, setError] = useState('')

  const check = useMutation({
    mutationFn: (w: string) => api.points(w),
    onSuccess: () => setError(''),
    onError: (e: Error) => setError(e.message),
  })

  const settings = catalogQuery.data?.settings
  const result = check.data
  const progress = result && result.redeem_points > 0
    ? Math.min(100, Math.round((result.points / result.redeem_points) * 100))
    : 0

  function submit() {
    if (!wa.trim()) { setError('Masukkan nomor WhatsApp terlebih dahulu.'); return }
    if (!waValid(wa)) { setError('Format nomor WhatsApp tidak valid. Contoh: 081234567890.'); return }
    setError('')
    check.mutate(wa.trim())
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <SectionTitle no="01" title="Cek Poin" />
      <p className="mb-6 max-w-2xl text-sm leading-relaxed text-ink/75 sm:text-base">
        Masukkan nomor WhatsApp yang kamu pakai saat menitipkan cucian untuk melihat saldo poin
        dan riwayat terakhirnya.
      </p>

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <form
            className="lk-card p-5"
            onSubmit={(e) => { e.preventDefault(); submit() }}
            noValidate
          >
            <TextField
              label="Nomor WhatsApp"
              value={wa}
              onChange={setWa}
              placeholder="08…"
              inputMode="tel"
              autoComplete="tel"
              error={error || undefined}
            />
            <button type="submit" className="lk-btn lk-btn-primary mt-4 font-display tracking-wide uppercase" disabled={check.isPending}>
              <Search size={16} /> {check.isPending ? 'Mengecek…' : 'Cek poin'}
            </button>
          </form>

          {check.isPending ? (
            <div aria-busy="true">
              <SkeletonCard className="mb-4 h-36 w-full" />
              <SkeletonCard className="h-48 w-full" />
            </div>
          ) : result ? (
            <div className="animate-rise space-y-5">
              <section className="lk-card p-5 sm:p-6" aria-label="Saldo poin">
                {result.found ? (
                  <>
                    <div className="flex flex-wrap items-end justify-between gap-3">
                      <div>
                        <p className="lk-label">Saldo poin{result.masked_name ? ` · ${result.masked_name}` : ''}</p>
                        <p className="mt-1 flex items-center gap-2 font-mono text-5xl font-bold">
                          <Star size={34} className="text-amber" fill="currentColor" />
                          {result.points}
                        </p>
                      </div>
                      {result.can_redeem ? (
                        <span className="lk-badge bg-mint px-3 py-1.5 text-sm text-ink">
                          <Sparkles size={14} /> Bisa tukar {formatQty(result.redeem_kg, 'kg')} gratis
                        </span>
                      ) : (
                        <span className="lk-badge bg-sand px-3 py-1.5 text-sm text-ink/70">
                          Kurang {Math.max(0, result.redeem_points - result.points)} poin lagi
                        </span>
                      )}
                    </div>
                    <div className="mt-5">
                      <div
                        className="h-4 overflow-hidden rounded-full border-2 border-ink bg-cream"
                        role="progressbar"
                        aria-valuenow={result.points}
                        aria-valuemin={0}
                        aria-valuemax={result.redeem_points}
                        aria-label="Kemajuan menuju tukar poin"
                      >
                        <div className="h-full bg-mint transition-all duration-500" style={{ width: `${progress}%` }} />
                      </div>
                      <p className="mt-1.5 font-mono text-xs text-ink/60">
                        {result.points} dari {result.redeem_points} poin untuk tukar {formatQty(result.redeem_kg, 'kg')} gratis
                      </p>
                    </div>
                    {result.can_redeem && (
                      <p className="lk-alert-ok mt-4">
                        Poinmu cukup! Sampaikan ke admin outlet saat membuat order berikutnya untuk memakai tukar poin
                        (satu kali per order).
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <p className="font-display text-lg font-extrabold tracking-wide uppercase">Nomor belum terdaftar</p>
                    <p className="mt-2 text-sm leading-relaxed text-ink/70">
                      Kami belum menemukan poin untuk nomor ini. Poin mulai terkumpul otomatis setelah order kg
                      pertamamu selesai — pastikan nomor WhatsApp yang sama dipakai di outlet.
                    </p>
                    <p className="mt-3 font-mono text-3xl font-bold">0 poin</p>
                  </>
                )}
              </section>

              {result.found && (
                <section className="lk-card p-5" aria-label="Riwayat poin">
                  <h3 className="font-display text-base font-extrabold tracking-wide uppercase">Riwayat terakhir</h3>
                  {result.history.length === 0 ? (
                    <p className="mt-3 text-sm text-ink/65">Belum ada riwayat poin. Selesaikan satu order kg untuk mulai mengumpulkan.</p>
                  ) : (
                    <ul className="mt-3 divide-y divide-sand">
                      {result.history.map((h, i) => (
                        <li key={`${h.at}-${i}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold">{h.reason}</p>
                            <p className="font-mono text-xs text-ink/55">
                              {formatTanggalSingkat(h.at)}{h.order_code ? ` · ${h.order_code}` : ''}
                            </p>
                          </div>
                          <span className={`font-mono text-base font-bold ${h.delta >= 0 ? 'text-moss' : 'text-coral'}`}>
                            {h.delta >= 0 ? `+${h.delta}` : h.delta}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
            </div>
          ) : (
            <div className="lk-card-flat px-4 py-12 text-center">
              <Gift className="mx-auto mb-3 text-moss" size={36} />
              <p className="font-display text-lg font-extrabold tracking-wide uppercase">Saldo poin muncul di sini</p>
              <p className="mx-auto mt-1.5 max-w-sm text-sm text-ink/65">
                Demi privasi, nama pemilik poin ditampilkan tersamar dan hanya 10 riwayat terakhir yang ditampilkan.
              </p>
            </div>
          )}
        </div>

        <aside className="lk-card p-5 lg:sticky lg:top-20" aria-label="Skema poin">
          <h3 className="font-display text-base font-extrabold tracking-wide uppercase">Skema poin</h3>
          {catalogQuery.isLoading ? (
            <div className="mt-3 space-y-2" aria-busy="true">
              <SkeletonCard className="h-5 w-full" />
              <SkeletonCard className="h-5 w-4/5" />
              <SkeletonCard className="h-5 w-3/5" />
            </div>
          ) : settings ? (
            <ul className="mt-3 space-y-3 text-sm leading-relaxed text-ink/80">
              <li className="flex gap-2">
                <Star size={16} className="mt-0.5 shrink-0 text-amber" fill="currentColor" />
                <span>Setiap order <strong>kg yang selesai</strong> memberi <strong>{settings.points_per_kg} poin per kg utuh</strong> (cth. 5,7 kg = {5 * settings.points_per_kg} poin). Layanan pcs tidak memberi poin.</span>
              </li>
              <li className="flex gap-2">
                <Gift size={16} className="mt-0.5 shrink-0 text-moss" />
                <span>Tukar <strong>{settings.redeem_points} poin</strong> menjadi diskon sebesar harga <strong>{formatQty(settings.redeem_kg, 'kg')}</strong> layanan acuan tukar.</span>
              </li>
              <li className="flex gap-2">
                <Sparkles size={16} className="mt-0.5 shrink-0 text-moss" />
                <span>Tukar poin berlaku <strong>satu kali per order</strong> yang masih aktif, dan tidak bisa membuat total lebih kecil dari yang sudah dibayar.</span>
              </li>
            </ul>
          ) : (
            <p className="mt-3 text-sm text-ink/65">Skema poin belum bisa dimuat. Coba lagi sebentar lagi.</p>
          )}
        </aside>
      </div>
    </div>
  )
}
