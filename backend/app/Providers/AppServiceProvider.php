<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        $this->configureSqlite();

        $tooMany = fn (Request $request, array $headers) => response()->json([
            'message' => 'Terlalu banyak permintaan. Silakan tunggu sebentar lalu coba lagi.',
            'retry_after' => isset($headers['Retry-After']) ? (int) $headers['Retry-After'] : 60,
        ], 429, $headers);

        // Lacak nota & slot jemput: cegah enumerasi kode nota.
        RateLimiter::for('track', fn (Request $request) => Limit::perMinute(20)
            ->by($request->ip())
            ->response($tooMany));

        // Cek poin: cegah enumerasi nomor WA.
        RateLimiter::for('points', fn (Request $request) => Limit::perMinute(20)
            ->by($request->ip())
            ->response($tooMany));

        // Permintaan jemput publik: cegah spam slot dari satu alamat IP.
        RateLimiter::for('pickup-create', fn (Request $request) => Limit::perMinute(10)
            ->by($request->ip())
            ->response($tooMany));

        // Backstop kasar untuk login (lockout per email+IP ada di AuthController).
        RateLimiter::for('login', fn (Request $request) => Limit::perMinute(10)
            ->by($request->ip())
            ->response($tooMany));

        // Endpoint admin: longgar untuk pemakaian normal, tetap menahan penyalahgunaan.
        RateLimiter::for('admin', fn (Request $request) => Limit::perMinute(120)
            ->by($request->user()?->id ?: $request->ip())
            ->response($tooMany));

        // Sweep internal: scheduler sah memanggil tiap jam; batas ini
        // hanya menahan penebakan rahasia dari satu IP.
        RateLimiter::for('sweep', fn (Request $request) => Limit::perMinute(30)
            ->by($request->ip())
            ->response($tooMany));
    }

    /**
     * SQLite: WAL agar pembaca tidak memblokir penulis, busy_timeout agar
     * penulis bersamaan menunggu (bukan langsung gagal "database is locked").
     * Konfigurasi koneksi juga menyetel busy_timeout/journal_mode; PRAGMA
     * di sini memastikan berlaku juga pada koneksi yang dibuat manual.
     */
    private function configureSqlite(): void
    {
        try {
            if (DB::connection()->getDriverName() === 'sqlite') {
                DB::statement('PRAGMA journal_mode=WAL');
                DB::statement('PRAGMA busy_timeout=5000');
                DB::statement('PRAGMA synchronous=NORMAL');
                DB::statement('PRAGMA foreign_keys=ON');
            }
        } catch (\Throwable) {
            // Database belum tersedia (mis. saat install awal): lewati.
        }
    }
}
