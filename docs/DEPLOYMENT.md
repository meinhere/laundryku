# Panduan Deploy LaundryKu (Render + Neon + Vercel)

Jalur gratis yang sama dengan ArenaKu: backend Docker di Render, database
PostgreSQL di Neon, frontend di Vercel. Ikuti berurutan. Untuk server klien
(VPS), lihat bagian terakhir.

## 1. Neon (database)

1. Buat project Neon (region Singapore bila tersedia), database `laundryku`.
2. Salin **connection string DIRECT** — host **tanpa** `-pooler`.
   String pooler (PgBouncer transaction pooling) dapat memutus prepared
   statement PDO Laravel dan memunculkan SQLSTATE[25P02] saat migrasi.
   Satu instance Render tidak membutuhkan pooling.
3. Simpan string itu untuk `DATABASE_URL` di Render. Jangan commit ke git.

## 2. Render (backend)

1. Render Dashboard → **New → Blueprint** → pilih repo `meinhere/laundryku`.
   `render.yaml` membuat service `laundryku-api` (Docker, free, Singapore).
2. Isi env yang `sync: false`:
   - `APP_KEY` — buat lokal: `php artisan key:generate --show`
   - `APP_URL` — `https://laundryku-api-bvox.onrender.com` (setelah service jadi)
   - `FRONTEND_URL` — domain Vercel, mis. `https://laundryku.vercel.app`
   - `DATABASE_URL` — string DIRECT Neon dari langkah 1 (config pgsql
     membaca `DATABASE_URL` langsung; dijaga test `DeployConfigTest`)
   - `ADMIN_PASSWORD` — kata sandi admin demo, min. 12 karakter, jangan dibagikan
   - `SCHEDULER_SECRET` — ter-generate otomatis; salin nilainya untuk GitHub Secret
3. `SEED_DEMO=true` hanya untuk deploy pertama. Setelah data demo masuk dan
   login admin berhasil, ubah ke `false` lalu redeploy.
4. Verifikasi live (ganti domain bila berbeda):
   - `curl https://laundryku-api-bvox.onrender.com/up` → 200
   - `curl https://laundryku-api-bvox.onrender.com/api/public/catalog` → JSON katalog berisi outlet & layanan
   - `curl https://laundryku-api-bvox.onrender.com/api/public/track/LK-CUCI8A2K` → tahap Setrika & Lipat
   - Login admin dari frontend; ubah tahap order contoh; lacak publik berubah.
   - Timing login: ukur respons email terdaftar vs tidak terdaftar (keduanya
     harus sama-sama ±sebanding, bukan yang tidak terdaftar jauh lebih cepat).

Catatan Render free: instance tidur setelah idle; kunjungan pertama butuh
beberapa detik (cold start). Buka halaman 1–2 menit sebelum demo ke klien.
Burst bersamaan dapat memunculkan 502 di edge free tier (0,1 CPU) — itu
pemicu upgrade plan, bukan lubang keamanan.

## 3. Vercel (frontend)

1. Import repo `meinhere/laundryku`, Root Directory = `frontend`.
2. `frontend/vercel.json` me-rewrite `/api/*` ke backend Render sehingga
   browser melihat satu origin dan cookie httpOnly SameSite=Lax bekerja
   (cookie first-party). Bila domain backend berbeda dari
   `laundryku-api.onrender.com`, sesuaikan destination di `vercel.json`.
3. Setelah deploy, set `FRONTEND_URL` di Render ke domain Vercel final lalu
   redeploy backend (CORS satu origin).
4. Verifikasi: buka beranda (katalog tampil setelah warm-up), lacak
   `LK-CUCI8A2K`, login admin, majukan tahap, lacak berubah.

## 4. Scheduler sweep (permintaan jemput kedaluwarsa)

Render free tidak punya scheduler persisten. Sweep dipicu GitHub Actions:

1. Tambahkan file workflow `sweep-workflow-laundryku.yml` (disimpan terpisah
   di berkas goal karena izin workflow aplikasi GitHub terbatas) ke
   `.github/workflows/sweep.yml` lewat GitHub web.
2. Settings → Secrets and variables → Actions, isi:
   - `SCHEDULER_SECRET` — sama persis dengan env Render
   - `LAUNDRYKU_API_URL` — mis. `https://laundryku-api-bvox.onrender.com`
3. Workflow berjalan tiap jam dan bisa dipicu manual (workflow_dispatch).
   Permintaan jemput `menunggu` berumur > 48 jam menjadi `kedaluwarsa`.

## 5. Backup & operasional

- Neon: aktifkan backup/point-in-time restore sesuai plan; uji restore ke
  branch Neon sebelum klien pertama memakai sistem ini untuk data asli.
- Render: log level `warning`; pantau 502 berulang sebagai sinyal upgrade.
- Ganti kata sandi admin demo sebelum data klien asli masuk; buat akun admin
  klien dan hapus/nonaktifkan akun demo.
- HTTPS: Render & Vercel menyediakan TLS otomatis; pastikan `COOKIE_SECURE`
  dan `SESSION_SECURE_COOKIE` tetap `true`.

## 6. Alternatif VPS (server klien)

Satu VPS Linux: PHP 8.3+, Composer, Node 20+, PostgreSQL/MySQL, Nginx.
Backend: `composer install --no-dev`, `php artisan migrate --force`,
`config:cache`/`route:cache`/`view:cache`, storage & bootstrap/cache
writable. Frontend: `npm ci && npm run build`, sajikan `dist/`; proxy `/api`
ke backend satu domain. Cron per jam: `php artisan schedule:run`. Pasang
TLS Let's Encrypt dan redirect HTTP→HTTPS. Batasi `trustProxies` ke reverse
proxy lokal (jangan `*`). Backup database harian + uji restore.
