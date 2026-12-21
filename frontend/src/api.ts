// Klien API LaundryKu. Semua panggilan ke `/api/...` relatif:
// dev/preview ditangani proxy Vite, produksi ditangani rewrite Vercel
// (lihat vite.config.ts & vercel.json), sehingga browser selalu melihat
// satu origin dan cookie httpOnly SameSite=Lax bekerja.
//
// Autentikasi admin memakai cookie httpOnly dari server: JavaScript tidak
// pernah memegang token. Mutasi mengirim header X-Requested-With sebagai
// perlindungan CSRF (diwajibkan backend untuk mutasi via cookie).

export type Unit = 'kg' | 'pcs'
export type Stage = 'diterima' | 'antri_cuci' | 'dicuci' | 'setrika_lipat' | 'siap_diambil' | 'selesai'
export type OrderStatus = 'aktif' | 'selesai' | 'dibatalkan'
export type PaymentStatus = 'belum_bayar' | 'dp' | 'lunas'
export type DeliveryType = 'antar' | 'ambil_sendiri'
export type PaymentMethod = 'tunai' | 'transfer' | 'qris'
export type PickupStatus =
  | 'menunggu' | 'dikonfirmasi' | 'kurir_berangkat' | 'selesai'
  | 'terkonversi' | 'dibatalkan' | 'kedaluwarsa'

export const STAGES: { key: Stage; label: string }[] = [
  { key: 'diterima', label: 'Diterima' },
  { key: 'antri_cuci', label: 'Antri Cuci' },
  { key: 'dicuci', label: 'Dicuci' },
  { key: 'setrika_lipat', label: 'Setrika & Lipat' },
  { key: 'siap_diambil', label: 'Siap Diambil' },
  { key: 'selesai', label: 'Selesai' },
]
export const STAGE_LABEL: Record<string, string> = Object.fromEntries(STAGES.map((s) => [s.key, s.label]))
export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  belum_bayar: 'Belum bayar', dp: 'DP sebagian', lunas: 'Lunas',
}
export const PICKUP_STATUS_LABEL: Record<string, string> = {
  menunggu: 'Menunggu', dikonfirmasi: 'Dikonfirmasi', kurir_berangkat: 'Kurir berangkat',
  selesai: 'Selesai dijemput', terkonversi: 'Jadi order', dibatalkan: 'Dibatalkan', kedaluwarsa: 'Kedaluwarsa',
}
export const DELIVERY_LABEL: Record<string, string> = {
  antar: 'Diantar', ambil_sendiri: 'Ambil sendiri',
}
export const METHOD_LABEL: Record<string, string> = {
  tunai: 'Tunai', transfer: 'Transfer', qris: 'QRIS',
}

export interface PublicSettings {
  business_name: string
  whatsapp: string
  delivery_fee: number
  free_delivery_min_kg: number
  points_per_kg: number
  redeem_points: number
  redeem_kg: number
  slot_capacity: number
  example_tracking_code: string
}
export interface CatalogOutlet {
  id: number; name: string; address: string; phone: string
  open_time: string; close_time: string; is_open_now: boolean; slot_capacity: number | null
}
export interface CatalogService {
  id: number; name: string; unit: Unit; price: number
  duration_days: number; is_redeem_reference: boolean
}
export interface Catalog {
  settings: PublicSettings
  outlets: CatalogOutlet[]
  services: CatalogService[]
}

export interface TrackStage { key: string; label: string; at: string | null }
export interface TrackOrder {
  code: string; stage: string; stage_label: string; stages: TrackStage[]
  outlet_name: string; service_name: string; qty: number; unit: Unit
  total: number; paid_amount: number; remaining: number; payment_status: string
  delivery_type: string; received_at: string; estimated_at: string
  masked_name: string; masked_wa: string; status: string
}

export interface PickupSlot { start: string; end: string; remaining: number; available: boolean }
export interface PickupSlotsResponse { date: string; slots: PickupSlot[] }

export interface PickupCreateResult {
  request: {
    code: string; outlet_name: string; service_name: string; estimated_qty: number
    unit: Unit; scheduled_date: string; slot_start: string; slot_end: string; status: string
  }
  estimate: { subtotal: number; delivery_fee: number; total: number }
  whatsapp_message: string
  whatsapp_url: string
}

export interface PointsHistoryItem { delta: number; reason: string; order_code: string | null; at: string }
export interface PublicPoints {
  found: boolean; masked_name: string | null; points: number
  redeem_points: number; redeem_kg: number; can_redeem: boolean
  history: PointsHistoryItem[]
}

export interface AdminUser { id: number; name: string; email: string }

export interface DashboardOutlet {
  id: number; name: string; orders_today: number; revenue_today: number
  active_orders: number; ready_orders: number; pickup_pending: number
}
export interface Dashboard {
  date: string
  totals: { orders_today: number; revenue_today: number; active_orders: number; ready_orders: number; pickup_pending: number }
  by_stage: Record<string, number>
  outlets: DashboardOutlet[]
}

export interface OrderPayment { id: number; amount: number; method: string; note: string | null; created_at: string }
export interface OrderEvent { stage: string; label: string; actor: string; note: string | null; at: string }
export interface Order {
  id: number; code: string
  outlet: { id: number; name: string }
  customer: { id: number; name: string; whatsapp: string; points: number }
  service_id: number | null
  service: { name: string; unit: Unit; price: number }
  qty: number; subtotal: number; discount: number; delivery_fee: number; total: number
  paid_amount: number; remaining: number; payment_status: string
  stage: string; stage_label: string; status: string
  delivery_type: string; received_at: string; estimated_at: string
  completed_at: string | null; cancelled_reason: string | null
  points_awarded: number; points_redeemed: number; note: string | null
  payments: OrderPayment[]; events: OrderEvent[]; created_at: string
}

export interface PaginationMeta { current_page: number; last_page: number; total: number; per_page: number }
export interface Paginated<T> { data: T[]; meta: PaginationMeta }

export interface PickupRequest {
  id: number; code: string
  outlet: { id: number; name: string }
  customer_name: string; whatsapp: string; address: string
  service: { id: number; name: string; unit: Unit }
  estimated_qty: number; scheduled_date: string; slot_start: string; slot_end: string
  status: string; estimated_subtotal: number; estimated_delivery_fee: number; estimated_total: number
  note: string | null; order_id: number | null; created_at: string
}

export interface AdminService {
  id: number; name: string; unit: Unit; price: number
  duration_days: number; is_active: boolean; is_redeem_reference: boolean
}
export interface AdminOutlet {
  id: number; name: string; address: string; phone: string
  open_time: string; close_time: string; slot_capacity: number | null; is_active: boolean
}

export interface CustomerListItem { id: number; name: string; whatsapp: string; points: number; orders_count: number }
export interface LedgerItem { id: number; delta: number; reason: string; balance_after: number; order_code: string | null; at: string }
export interface CustomerDetail extends CustomerListItem { ledger: LedgerItem[] }

export interface ReportOutletRow { outlet_id: number; name: string; orders: number; kg: number; revenue: number }
export interface ReportDay { date: string; orders: number; kg: number; revenue: number; outlets: ReportOutletRow[] }
export interface Report { days: ReportDay[]; totals: { orders: number; kg: number; revenue: number } }

/** Error API dengan status HTTP & peta error per-field (bila 422). */
export class ApiError extends Error {
  status: number
  fieldErrors: Record<string, string[]>
  isNetwork: boolean
  constructor(message: string, status: number, fieldErrors: Record<string, string[]> = {}, isNetwork = false) {
    super(message)
    this.status = status
    this.fieldErrors = fieldErrors
    this.isNetwork = isNetwork
  }
}

/**
 * Retry sabar untuk query publik pertama (katalog): backend Render free
 * tidur setelah ±15 menit dan bangun dalam 25–60 detik, kadang dengan 502
 * cepat di tengah jalan. Retry bawaan menyerah sebelum server bangun dan
 * pengunjung pertama melihat error (pola teramati live di ArenaKu
 * 2026-12-21). Kegagalan sementara (jaringan atau 5xx) dicoba ulang sampai
 * ±1 menit; error 4xx tidak diulang.
 */
export function retrySabar(failureCount: number, error: unknown): boolean {
  const sementara = error instanceof ApiError ? (error.isNetwork || error.status >= 500) : true
  return sementara && failureCount < 12
}
export const jedaRetrySabar = (attempt: number) => Math.min(1000 * 2 ** attempt, 5000)

/** Label Bahasa Indonesia untuk nama field dari backend. */
const FIELD_LABELS: Record<string, string> = {
  customer_name: 'Nama pelanggan', whatsapp: 'Nomor WhatsApp', customer_wa: 'Nomor WhatsApp',
  name: 'Nama', email: 'Email', password: 'Kata sandi', address: 'Alamat', phone: 'Telepon',
  outlet_id: 'Outlet', service_id: 'Layanan', qty: 'Jumlah', estimated_qty: 'Estimasi jumlah',
  scheduled_date: 'Tanggal jemput', slot_start: 'Jam jemput', date: 'Tanggal',
  delivery_type: 'Cara serah terima', note: 'Catatan', reason: 'Alasan',
  amount: 'Jumlah pembayaran', method: 'Metode pembayaran', delta: 'Penyesuaian poin',
  price: 'Harga', unit: 'Satuan', duration_days: 'Durasi pengerjaan',
  open_time: 'Jam buka', close_time: 'Jam tutup', slot_capacity: 'Kapasitas slot',
  delivery_fee: 'Ongkos antar', free_delivery_min_kg: 'Minimum gratis ongkir',
  points_per_kg: 'Poin per kg', redeem_points: 'Poin untuk tukar', redeem_kg: 'Kg gratis tukar poin',
  business_name: 'Nama usaha', example_tracking_code: 'Kode contoh lacak',
  expected_stage: 'Tahap order', status: 'Status', code: 'Kode nota',
}

/**
 * Terjemahkan pesan validasi Bahasa Inggris dari backend menjadi Bahasa
 * Indonesia. Backend mengirim pesan Bahasa Indonesia (lang/id), jadi ini
 * jaring pengaman untuk pesan yang belum tercakup.
 */
export function translateErrorMessage(raw: string, field?: string): string {
  raw = raw.replace(/\(and (\d+) more errors?\)/, '(dan $1 kesalahan lagi)')
  const label = field ? (FIELD_LABELS[field] ?? field) : null
  const patterns: [RegExp, string][] = [
    [/^The .+ field is required\.$/, `${label ?? 'Field ini'} wajib diisi.`],
    [/^The .+ field must be an integer\.$/, `${label ?? 'Field ini'} harus berupa angka bulat.`],
    [/^The .+ field must be a number\.$/, `${label ?? 'Field ini'} harus berupa angka.`],
    [/^The .+ field must not be greater than ([\d.]+)\.$/, `${label ?? 'Field ini'} maksimal $1.`],
    [/^The .+ field must be at least ([\d.]+)\.$/, `${label ?? 'Field ini'} minimal $1.`],
    [/^The .+ field must be between ([\d.]+) and ([\d.]+)\.$/, `${label ?? 'Field ini'} harus antara $1 dan $2.`],
    [/^The .+ field must be a valid email address\.$/, 'Format email tidak valid.'],
    [/^The .+ field must be a valid date\.$/, `${label ?? 'Tanggal'} tidak valid.`],
    [/^The selected .+ is invalid\.$/, `${label ?? 'Pilihan'} tidak valid.`],
    [/^The given data was invalid\.$/, 'Data yang dikirim tidak valid. Periksa kembali isian Anda.'],
    [/^Unauthenticated\.$/, 'Sesi berakhir. Silakan masuk lagi.'],
    [/^Too Many Attempts\.$/, 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.'],
  ]
  for (const [pattern, replacement] of patterns) {
    if (pattern.test(raw)) return raw.replace(pattern, replacement)
  }
  return raw
}

function statusFallback(status: number): string {
  switch (status) {
    case 401: return 'Sesi berakhir. Silakan masuk lagi.'
    case 403: return 'Akses ditolak. Anda tidak berhak melakukan tindakan ini.'
    case 404: return 'Data tidak ditemukan.'
    case 409: return 'Data sudah berubah. Muat ulang lalu coba lagi.'
    case 422: return 'Data yang dikirim tidak valid. Periksa kembali isian Anda.'
    case 429: return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.'
    default:
      return status >= 500
        ? 'Server sedang bermasalah. Coba lagi beberapa saat lagi.'
        : `Permintaan gagal (${status}).`
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...options.headers,
      },
    })
  } catch {
    throw new ApiError(
      'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.',
      0, {}, true,
    )
  }
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) {
    const errors = (body?.errors ?? {}) as Record<string, string[]>
    const firstEntry = Object.entries(errors)[0]
    const firstField = firstEntry?.[0]
    const firstError = firstEntry?.[1]?.[0]
    const raw =
      (typeof firstError === 'string' ? firstError : null) ??
      (typeof body?.message === 'string' ? body.message : null) ??
      statusFallback(res.status)
    throw new ApiError(translateErrorMessage(raw, firstField), res.status, errors)
  }
  return body as T
}

/**
 * Beberapa endpoint kontrak menulis "→ 200 order" tanpa menyebut pembungkus.
 * Normalisasi agar klien menerima bentuk {order: …} maupun objek langsung.
 */
function unwrap<T>(body: unknown, key: string): T {
  if (body && typeof body === 'object' && key in (body as Record<string, unknown>)) {
    return (body as Record<string, unknown>)[key] as T
  }
  return body as T
}

function qs(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v))
  }
  const s = sp.toString()
  return s ? `?${s}` : ''
}

export const api = {
  // ---- Publik ----
  catalog: () => request<Catalog>('/public/catalog'),
  track: (code: string) =>
    request<{ found: boolean; order: TrackOrder }>(`/public/track/${encodeURIComponent(code.trim().toUpperCase())}`),
  pickupSlots: (outletId: number, date: string) =>
    request<PickupSlotsResponse>(`/public/pickup-slots${qs({ outlet_id: outletId, date })}`),
  createPickup: (payload: {
    outlet_id: number; customer_name: string; whatsapp: string; address: string
    service_id: number; estimated_qty: number; scheduled_date: string; slot_start: string; note?: string
  }) => request<PickupCreateResult>('/public/pickup-requests', { method: 'POST', body: JSON.stringify(payload) }),
  points: (wa: string) => request<PublicPoints>(`/public/points${qs({ wa })}`),

  // ---- Admin: auth ----
  login: (email: string, password: string) =>
    request<{ user: AdminUser }>('/admin/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  logout: () => request<{ message: string }>('/admin/logout', { method: 'POST', body: '{}' }),
  me: () => request<{ user: AdminUser }>('/admin/me'),

  // ---- Admin: dashboard ----
  dashboard: (outletId?: number | null) =>
    request<Dashboard>(`/admin/dashboard${qs({ outlet_id: outletId ?? undefined })}`),

  // ---- Admin: order ----
  orders: (params: { outlet_id?: number; stage?: string; status?: string; search?: string; page?: number; per_page?: number }) =>
    request<Paginated<Order>>(`/admin/orders${qs(params)}`),
  order: (id: number) => request<{ order: Order }>(`/admin/orders/${id}`),
  createOrder: async (payload: {
    outlet_id: number; customer_name: string; whatsapp: string; service_id: number
    qty: number; delivery_type: string; note?: string
  }) => ({ order: unwrap<Order>(await request('/admin/orders', { method: 'POST', body: JSON.stringify(payload) }), 'order') }),
  advanceOrder: async (id: number, expectedStage: string) =>
    ({ order: unwrap<Order>(await request(`/admin/orders/${id}/advance`, { method: 'POST', body: JSON.stringify({ expected_stage: expectedStage }) }), 'order') }),
  cancelOrder: async (id: number, reason: string) =>
    ({ order: unwrap<Order>(await request(`/admin/orders/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) }), 'order') }),
  payOrder: (id: number, payload: { amount: number; method: string; note?: string }) =>
    request<{ payment: OrderPayment; order: Order }>(`/admin/orders/${id}/payments`, { method: 'POST', body: JSON.stringify(payload) }),
  redeemPoints: async (id: number) =>
    ({ order: unwrap<Order>(await request(`/admin/orders/${id}/redeem-points`, { method: 'POST', body: '{}' }), 'order') }),

  // ---- Admin: antar-jemput ----
  pickups: (params: { outlet_id?: number; status?: string; date?: string; page?: number; per_page?: number }) =>
    request<Paginated<PickupRequest>>(`/admin/pickup-requests${qs(params)}`),
  pickupStatus: async (id: number, status: string) =>
    ({ request: unwrap<PickupRequest>(await request(`/admin/pickup-requests/${id}/status`, { method: 'POST', body: JSON.stringify({ status }) }), 'request') }),
  pickupConvert: (id: number, payload: { qty?: number; service_id?: number }) =>
    request<{ order: Order; request: PickupRequest }>(`/admin/pickup-requests/${id}/convert`, { method: 'POST', body: JSON.stringify(payload) }),

  // ---- Admin: layanan & outlet ----
  services: () => request<{ data: AdminService[] }>('/admin/services'),
  createService: (payload: Omit<AdminService, 'id'>) =>
    request<{ service: AdminService }>('/admin/services', { method: 'POST', body: JSON.stringify(payload) }),
  updateService: (id: number, payload: Omit<AdminService, 'id'>) =>
    request<{ service: AdminService }>(`/admin/services/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteService: (id: number) => request<{ message: string }>(`/admin/services/${id}`, { method: 'DELETE' }),

  outlets: () => request<{ data: AdminOutlet[] }>('/admin/outlets'),
  createOutlet: (payload: Omit<AdminOutlet, 'id'>) =>
    request<{ outlet: AdminOutlet }>('/admin/outlets', { method: 'POST', body: JSON.stringify(payload) }),
  updateOutlet: (id: number, payload: Omit<AdminOutlet, 'id'>) =>
    request<{ outlet: AdminOutlet }>(`/admin/outlets/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteOutlet: (id: number) => request<{ message: string }>(`/admin/outlets/${id}`, { method: 'DELETE' }),

  // ---- Admin: pelanggan ----
  customers: (params: { search?: string; page?: number; per_page?: number }) =>
    request<Paginated<CustomerListItem>>(`/admin/customers${qs(params)}`),
  customer: (id: number) => request<{ customer: CustomerDetail }>(`/admin/customers/${id}`),
  adjustPoints: async (id: number, payload: { delta: number; reason: string }) =>
    ({ customer: unwrap<CustomerDetail>(await request(`/admin/customers/${id}/points`, { method: 'POST', body: JSON.stringify(payload) }), 'customer') }),

  // ---- Admin: laporan & pengaturan ----
  reports: (days = 7) => request<Report>(`/admin/reports${qs({ days })}`),
  settings: () => request<{ settings: PublicSettings }>('/admin/settings'),
  updateSettings: async (payload: Partial<PublicSettings>) =>
    ({ settings: unwrap<PublicSettings>(await request('/admin/settings', { method: 'PUT', body: JSON.stringify(payload) }), 'settings') }),
}

// ---------- Format tampilan (zona Asia/Jakarta) ----------

const rupiahFmt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 })
export const rupiah = (n: number) => `Rp${rupiahFmt.format(Math.round(n))}`

const qtyFmt = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 2 })
/** Qty kg tampil 1–2 desimal koma Indonesia (cth. 5,0 / 5,25); pcs bilangan bulat. */
export function formatQty(qty: number, unit: Unit): string {
  return unit === 'kg' ? `${qtyFmt.format(qty)} kg` : `${Math.round(qty)} pcs`
}
export function formatKg(kg: number): string {
  return `${qtyFmt.format(kg)} kg`
}

const tanggalFmt = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
})
const tanggalSingkatFmt = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric',
})
const jamFmt = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hour12: false,
})

/** "Senin, 15 Desember 2026" dari ISO server. */
export function formatTanggal(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : tanggalFmt.format(d)
}
export function formatTanggalSingkat(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : tanggalSingkatFmt.format(d)
}
/** "15 Des 2026 · 14.30 WIB" */
export function formatTanggalJam(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return `${tanggalSingkatFmt.format(d)} · ${jamFmt.format(d).replace(':', '.')} WIB`
}
/** Tanggal kalender "2026-12-15" (tanpa zona) → "Senin, 15 Desember 2026". */
export function formatTanggalKalender(date: string): string {
  const d = new Date(`${date}T00:00:00+07:00`)
  return Number.isNaN(d.getTime()) ? date : tanggalFmt.format(d)
}
/** "07:00" → "07.00" */
export const formatJam = (hhmm: string) => hhmm.slice(0, 5).replace(':', '.')

/** Hari ini menurut Asia/Jakarta sebagai "YYYY-MM-DD". */
export function hariIniJakarta(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())
}
export function tambahHari(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00+07:00`)
  d.setDate(d.getDate() + days)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(d)
}

/** Normalisasi WA sisi klien untuk validasi awal (server tetap otoritatif). */
export function normalisasiWa(raw: string): string {
  let d = raw.replace(/\D/g, '')
  if (d.startsWith('0')) d = `62${d.slice(1)}`
  return d
}
export function waValid(raw: string): boolean {
  return /^62[0-9]{9,13}$/.test(normalisasiWa(raw))
}

/**
 * Pratinjau harga sisi klien mengikuti aturan kontrak:
 * subtotal = round(qty × harga); ongkir antar gratis bila layanan kg dan
 * qty ≥ free_delivery_min_kg. Server tetap otoritatif.
 */
export function hitungHarga(
  service: { unit: Unit; price: number },
  qty: number,
  deliveryType: string,
  settings: { delivery_fee: number; free_delivery_min_kg: number },
): { subtotal: number; delivery_fee: number; total: number } {
  const subtotal = Math.round(qty * service.price)
  const delivery_fee =
    deliveryType === 'antar'
      ? service.unit === 'kg' && qty >= settings.free_delivery_min_kg
        ? 0
        : settings.delivery_fee
      : 0
  return { subtotal, delivery_fee, total: subtotal + delivery_fee }
}
