<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;

/**
 * Versi cache katalog & pengaturan publik.
 *
 * Katalog publik di-cache singkat, tetapi setiap mutasi yang mengubah isi
 * katalog (layanan, outlet, pengaturan) menaikkan nomor versi sehingga
 * kunci cache lama langsung tidak terpakai — pengunjung berikutnya membaca
 * data segar, bukan menunggu TTL habis. Kunci lama kedaluwarsa sendiri.
 */
class CatalogCache
{
    public const TTL_SECONDS = 60;

    public function version(): int
    {
        return (int) Cache::get($this->versionKey(), 1);
    }

    /** Batalkan seluruh cache katalog (naikkan versi). */
    public function bump(): void
    {
        try {
            // forever: versi tidak boleh hilang saat entri katalog kedaluwarsa,
            // kalau tidak versi kembali ke 1 dan kunci lama bisa hidup lagi.
            Cache::forever($this->versionKey(), $this->version() + 1);
        } catch (\Throwable $e) {
            // Invalidasi gagal tidak boleh menggagalkan mutasi yang sudah
            // berhasil; katalog lama kedaluwarsa sendiri dalam TTL.
            report($e);
        }
    }

    public function catalogKey(): string
    {
        return "catalog:v{$this->version()}";
    }

    public function settingsKey(): string
    {
        return "settings:v{$this->version()}";
    }

    private function versionKey(): string
    {
        return 'catalog:version';
    }
}
