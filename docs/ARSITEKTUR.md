# Arsitektur LaundryKu

LaundryKu adalah lapisan pelanggan untuk laundry multi-outlet: lacak cucian
berkode nota, form antar-jemput terjadwal per outlet, poin digital, dan panel
admin operasional. Ia **bukan** aplikasi kasir — kasir yang sudah dipakai
klien tidak diganti. Monorepo: `backend/` Laravel API, `frontend/` React,
kontrak di `docs/KONTRAK-API.md`.

## 1. Skema database

Satu database untuk satu usaha laundry (beberapa outlet). Uang integer rupiah.
qty `decimal(8,2)` (kg 2 desimal; pcs bilangan bulat). Semua waktu disimpan
UTC dan ditampilkan Asia/Jakarta; `APP_TIMEZONE=Asia/Jakarta`.

| Tabel | Isi penting |
|---|---|
| `outlets` | name, address, phone, open_time, close_time, slot_capacity (nullable), is_active |
| `services` | name, unit (kg/pcs), price, duration_days, is_active, is_redeem_reference |
| `customers` | name, whatsapp (62…, unik), points |
| `orders` | code unik (LK-…), snapshot layanan (nama/unit/harga), qty, subtotal, discount, delivery_fee, total, delivery_type, stage, status, points_awarded, points_redeemed, received_at, estimated_at, completed_at, cancelled_reason, pickup_request_id |
| `order_events` | riwayat tahap per order (stage, actor, note, waktu) |
| `payments` | amount, method (tunai/transfer/qris), note, created_by |
| `pickup_requests` | code unik (JM-…), outlet, pelanggan, alamat, layanan, estimasi qty & harga, scheduled_date, slot_start/end, status, order_id, expires_at |
| `point_ledger` | delta, reason, balance_after, order_id — sumber kebenaran riwayat poin |
| `settings` | kunci-nilai: business_name, whatsapp, delivery_fee, free_delivery_min_kg, points_per_kg, redeem_points, redeem_kg, slot_capacity, example_tracking_code |
| `audit_logs` | actor, action, entity, before/after JSON, ip |
| `users` | admin (Sanctum) |

Tahap order: `diterima → antri_cuci → dicuci → setrika_lipat → siap_diambil
→ selesai`. Pembatalan terpisah (`status=dibatalkan` + alasan) agar tahap
terakhir tetap terbaca di riwayat. Status bayar turunan dari `payments`:
belum_bayar / dp / lunas.

Indeks: `orders.code` unik; `orders(outlet_id, stage)`, `orders(received_at)`,
`orders(customer_id)`; `pickup_requests(outlet_id, scheduled_date, slot_start)`,
`pickup_requests(whatsapp, status)`; `payments(order_id, created_at)`;
`point_ledger(customer_id, created_at)`.

## 2. Keputusan konkurensi (anti balapan)

Semua mutasi kritis berjalan dalam `DB::transaction` dengan retry dan
`lockForUpdate`, urutan kunci konsisten **order → customer** (outlet dikunci
sendiri untuk kapasitas slot):

| Skenario | Mekanisme | Hasil untuk yang kalah |
|---|---|---|
| Dua admin memajukan tahap order yang sama | Klien mengirim `expected_stage`; server mengunci baris order dan membandingkan | 409 "tahap sudah berubah" |
| Pembayaran bersamaan mendekati lunas | Kunci order; jumlah pembayaran dibaca ulang di dalam transaksi | 422 melebihi sisa tagihan |
| Tukar poin bersamaan | Kunci order lalu pelanggan; saldo dibaca ulang; flag `points_redeemed` per order | 422 poin kurang / sudah ditukar |
| Permintaan jemput melebihi kapasitas slot | Kunci baris outlet; hitung permintaan aktif pada slot | 422 slot penuh |
| Order selesai dua kali | Tahap `selesai` mengunci order; `points_awarded` + ledger dalam transaksi yang sama | 422, poin tidak pernah ganda |
| Database terkunci (SQLite) | WAL + `busy_timeout` 5 dtk + retry transaksi; habis retry → 503 `Retry-After` | 503 jujur, bukan 500 |

Uji balapan permanen (`tests/Feature/RaceTest.php`) meluncurkan 12 proses PHP
paralel sungguhan terhadap file SQLite bersama dan memeriksa pemenang persis:
tahap 1 menang, tukar poin 1 menang, pembayaran berhenti tepat di total,
kapasitas slot tepat 5 diterima.

## 3. Keamanan

- Token Sanctum hanya di cookie httpOnly `laundryku_token` (path `/api`,
  SameSite=Lax, 12 jam); JavaScript tidak pernah memegang token.
- Mutasi via cookie wajib header `X-Requested-With: XMLHttpRequest` (CSRF).
- Login: lockout 5 gagal/menit per email+IP → 429; `Hash::check` dihitung
  **di luar** kondisi agar waktu respons email terdaftar/tidak setara
  (pelajaran bug short-circuit ArenaKu; ada test strukturalnya).
- Logout mencabut semua token. CORS satu origin (`FRONTEND_URL`).
- Publik: lacak nota hanya menampilkan tahap/jadwal/sisa bayar dengan nama &
  WA tersamar; kode salah → 404 generik; rate limit per IP pada lacak, cek
  poin, dan pembuatan jemput; anti-spam 3 permintaan aktif per WA.
- Harga, ongkir, estimasi, dan poin selalu dihitung server; snapshot harga
  membuat perubahan tarif tidak mengubah order lama.
- Header keamanan (nosniff, frame deny, CSP, HSTS saat HTTPS) dan
  `Cache-Control: no-store` untuk respons admin.
- Endpoint sweep internal dilindungi `X-Scheduler-Secret` (hash_equals).
- Seeder demo menolak berjalan di production kecuali `ADMIN_PASSWORD` kuat.

## 4. Performa & SLO

- Eager loading pada daftar admin, paginasi (maks 50/halaman), katalog publik
  + settings di-cache dengan invalidasi versi saat admin mengubah data.
- Target SLO produksi: lacak publik p95 < 300 ms, error rate < 0,5%, nol
  poin ganda, nol order selesai berubah, nol pembayaran melebihi tagihan.
- Angka lokal (query count & p95) dicatat di README bagian Pengujian setelah
  pengukuran; angka produksi diukur ulang setelah deploy (lihat
  docs/DEPLOYMENT.md bagian verifikasi live).

## 5. Keputusan stateless

API tidak menyimpan state sesi di filesystem: token di database (Sanctum),
cache/session/queue memakai store `database` di produksi (Neon), sehingga
satu instance Render free dapat diganti/dimulai ulang tanpa kehilangan sesi
atau antrean. Konsekuensinya query cache/session ikut ke database — diterima
karena beban laundry kecil (puluhan–ratusan order/hari) dan filesystem
Render ephemeral. `trustProxies('*')` dipakai karena hanya load balancer
platform yang menjangkau aplikasi; bila pindah ke VPS, batasi ke reverse
proxy lokal.

## 6. Pengujian

- Feature test backend (target ≥35) + race test 12 proses: `php artisan test`.
- Frontend: `npm run build` + smoke test Playwright lokal (lacak → admin
  majukan tahap → lacak berubah → jemput → poin) dengan screenshot setelah
  data termuat, termasuk viewport mobile 390px.
- Jalur yang tidak teruji lokal dinyatakan jujur di README beserta cek live
  yang membuktikannya (build Docker, PostgreSQL Neon, timing login live).
