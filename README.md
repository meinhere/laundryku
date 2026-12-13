# LaundryKu

Lapisan pelanggan untuk laundry multi-outlet: **lacak cucian berkode nota**,
**form antar-jemput terjadwal per outlet**, **poin digital** pengganti promo
nota fisik, dan **panel admin** operasional. LaundryKu bukan aplikasi kasir —
kasir yang sudah dipakai usaha tidak diganti.

Produk kedua dari rangkaian demo portofolio Sabil (setelah ArenaKu), dibangun
sebagai aplikasi production yang dapat dipasang ulang untuk klien laundry
berikutnya: nama usaha, tarif, outlet, dan skema poin adalah pengaturan.

## Fitur

**Publik (tanpa login, mobile-first)**

- Lacak cucian dengan kode nota: timeline 6 tahap (Diterima → Antri Cuci →
  Dicuci → Setrika & Lipat → Siap Diambil → Selesai), estimasi selesai, sisa
  bayar; nama & nomor WA pelanggan tersamar.
- Katalog layanan & tarif serta daftar outlet dengan status buka/tutup
  (dihitung server, zona Asia/Jakarta).
- Form antar-jemput: pilih outlet & slot 2 jam dengan sisa kapasitas,
  estimasi harga dari server, lalu tombol WhatsApp berisi pesan terstruktur.
- Cek poin digital per nomor WA.

**Admin (login, cookie httpOnly)**

- Dashboard per outlet: order & omzet hari ini, order aktif per tahap, siap
  diambil, permintaan jemput masuk.
- Order: buat (harga & estimasi dihitung server, snapshot tarif), majukan
  tahap dengan perlindungan konflik (409), catat pembayaran (tidak bisa
  melebihi tagihan), batalkan dengan alasan, tukar poin, lihat nota.
- Antar-jemput: antrean per outlet, status kurir, konversi menjadi order
  berkode nota.
- Layanan, outlet, pelanggan & poin (adjust beralasan tercatat), laporan
  7 hari per outlet, pengaturan usaha. Semua mutasi tercatat di audit log.

## Stack

- Backend: Laravel 13 API + Sanctum (cookie httpOnly 12 jam), PostgreSQL
  (Neon) di produksi, SQLite untuk pengembangan & test.
- Frontend: React 19 + TypeScript + Tailwind CSS 4 (Vite), TanStack Query,
  Lucide.
- Deploy: FrankenPHP (Docker) di Render, frontend di Vercel dengan rewrite
  `/api` satu origin. Lihat `docs/DEPLOYMENT.md` dan `render.yaml`.
- Arsitektur & keputusan konkurensi: `docs/ARSITEKTUR.md`. Kontrak API:
  `docs/KONTRAK-API.md`.

## Menjalankan lokal

Prasyarat: PHP 8.3+ (ekstensi pdo_sqlite, pdo_pgsql, mbstring, xml, curl,
zip, bcmath, intl), Composer, Node 20+.

```bash
# Backend
cd backend
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate --seed
php artisan serve          # http://localhost:8000

# Frontend (terminal lain)
cd frontend
npm install
npm run dev                # http://localhost:5173 (proxy /api ke :8000)
```

Data demo lokal: kode lacak contoh **LK-CUCI8A2K**, cek poin contoh
**081234567890** (52 poin), login admin **admin@laundryku.test** /
`laundryku-demo-123` (hanya lokal; seeder menolak berjalan di production
kecuali `ADMIN_PASSWORD` kuat diganti — ganti kata sandi sebelum data asli).

## Pengujian

Hasil pengukuran lokal 13 Desember 2026 (PHP 8.3.32 statis, SQLite, Node 24):

- **Backend: 60 test lulus (353 assertions), 0 gagal** — 56 feature test +
  4 race test. Cakupan: lacak benar/salah/tersamar, tahap berurutan &
  konflik 409, order selesai terkunci, harga server + snapshot tarif,
  estimasi reguler/express, pembayaran tidak melebihi tagihan, poin
  idempoten & tukar poin, kapasitas slot, anti-spam, normalisasi WA,
  lockout login + cabang hash dummy, CSRF 403, logout 401, sweep, konversi
  jemput→order, laporan per outlet, guard seeder production, audit log.
- **Uji balapan 12 proses paralel sungguhan** (SQLite file WAL):

  | Skenario | Sukses | Ditolak | Error |
  |---|---|---|---|
  | Majukan tahap order sama | 1× 200 | 11× 409 | 0 |
  | Tukar poin (saldo cukup 1×) | 1× 200 | 11× 422 | 0 |
  | Bayar 12×Rp10rb, tagihan Rp50rb | 5× 201 | 7× 422 | 0 |
  | Jemput slot kapasitas 5 | 5× 201 | 7× 422 | 0 |

- **Query count**: lacak publik 4 query, dashboard admin 12 query.
- **Latensi lokal** (`php artisan serve`, SQLite): lacak publik p95 25,9 ms
  (20 respons 200; limiter 20/menit/IP terbukti aktif), katalog p95 14,7 ms
  (n=50), dashboard p95 27,5 ms (n=50), daftar order p95 32,1 ms (n=30).
  Target SLO produksi: lacak p95 < 300 ms.
- **Frontend**: `npm run build` sukses (JS 407 kB / gzip 112 kB).
- **Smoke test browser** (Playwright/Chromium, backend+frontend lokal):
  9/9 lulus — beranda termuat, lacak kode contoh, login admin, majukan
  tahap, lacak publik berubah, form jemput menerbitkan kode, cek poin
  52, tanpa pageerror, mobile 390px tanpa overflow horizontal.

**Belum teruji lokal** (tidak ada runtime kontainer & server PostgreSQL di
mesin pengembangan): build image Docker FrankenPHP dan migrasi/jalan di
PostgreSQL. Keduanya dibuktikan pada deploy pertama dengan cek live di
`docs/DEPLOYMENT.md` (health `/up`, katalog, lacak kode contoh, login +
ubah tahap, timing login dua cabang). Migrasi ditulis portabel tanpa SQL
khusus SQLite; serialisasi penulis khusus SQLite (WriteLock) otomatis
dilewati di PostgreSQL yang memakai lock baris.

```bash
cd backend && php artisan test
cd frontend && npm run build
```

## Demo

Screenshot demo disimpan di luar repo (repo murni teks): berkas goal
`laundryku-01-beranda.png`, `laundryku-02-lacak.png`, `laundryku-03-admin.png`,
`laundryku-04-mobile.png`. Catatan demo: backend free tier tidur saat idle —
buka halaman 1–2 menit sebelum menunjukkan ke klien agar data sudah termuat.

## Lisensi

Proyek portofolio pribadi. Data contoh seluruhnya fiktif (brand dummy
LaundryKu).
