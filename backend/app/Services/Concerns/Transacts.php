<?php

namespace App\Services\Concerns;

use App\Exceptions\DatabaseBusyException;
use App\Services\WriteLock;
use Illuminate\Database\DeadlockException;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use PDOException;

/**
 * Transaksi dengan retry terbatas untuk lock/deadlock.
 *
 * DB::transaction(..., attempts: 5) mengulang transaksi saat deadlock
 * terdeteksi. Di SQLite seluruh transaksi tulis diserialisasi WriteLock
 * (lihat alasannya di kelas itu), lalu retry luar dengan jeda acak
 * memecah kerumunan penulis sebelum menyerah sebagai
 * DatabaseBusyException (HTTP 503), bukan 500 mentah.
 */
trait Transacts
{
    protected const TX_ATTEMPTS = 5;

    protected function transact(callable $callback): mixed
    {
        $attempt = 0;
        while (true) {
            try {
                return WriteLock::run(fn () => DB::transaction($callback, self::TX_ATTEMPTS));
            } catch (QueryException|PDOException $e) {
                if (! $this->isLockContention($e)) {
                    throw $e;
                }
                if (++$attempt >= 3) {
                    throw new DatabaseBusyException;
                }
                usleep(random_int(30, 120) * 1000);
            }
        }
    }

    protected function isLockContention(\Throwable $e): bool
    {
        if ($e instanceof DeadlockException) {
            return true;
        }
        $msg = strtolower($e->getMessage());

        return str_contains($msg, 'database is locked')
            || str_contains($msg, 'database table is locked')
            || str_contains($msg, 'deadlock')
            || str_contains($msg, 'lock wait timeout')
            || str_contains($msg, 'could not obtain lock')
            || in_array((string) $e->getCode(), ['40001', '40P01', '55P03', '1213', '1205'], true);
    }
}
