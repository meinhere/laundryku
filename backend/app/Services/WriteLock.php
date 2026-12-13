<?php

namespace App\Services;

use App\Exceptions\DatabaseBusyException;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Serialisasi penulis untuk SQLite.
 *
 * PHP 8.3 belum mendukung BEGIN IMMEDIATE lewat PDO (Laravel baru
 * menghormati transaction_mode pada PHP 8.4), sehingga transaksi
 * DEFERRED yang membaca lalu menulis bisa gagal "database is locked"
 * saat upgrade lock — busy_timeout tidak menolong pada upgrade.
 * Lock file-cache ini memastikan hanya satu transaksi tulis berjalan
 * pada satu waktu di SQLite; di PostgreSQL/MySQL lock baris
 * (lockForUpdate) sudah cukup dan lock ini dilewati.
 *
 * Re-entrant per proses: transaksi bersarang (mis. konversi jemput
 * yang membuat order) tidak mengambil lock dua kali.
 */
final class WriteLock
{
    private static int $depth = 0;

    public static function run(callable $callback): mixed
    {
        if (DB::connection()->getDriverName() !== 'sqlite' || self::$depth > 0) {
            return $callback();
        }

        $lock = Cache::store('file')->lock('laundryku:write', 15);
        try {
            return $lock->block(10, function () use ($callback) {
                self::$depth++;
                try {
                    return $callback();
                } finally {
                    self::$depth--;
                }
            });
        } catch (LockTimeoutException) {
            throw new DatabaseBusyException;
        }
    }
}
