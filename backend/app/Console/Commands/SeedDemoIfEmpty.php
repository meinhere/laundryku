<?php

namespace App\Console\Commands;

use App\Models\Outlet;
use Database\Seeders\DemoSeeder;
use Illuminate\Console\Command;

/**
 * Pasang data demo HANYA bila database masih kosong.
 *
 * Dipakai entrypoint container saat SEED_DEMO=true (hosting gratis tanpa
 * shell): deploy pertama mengisi data demo, deploy berikutnya tidak
 * menimpa apa pun karena outlet sudah ada. Penjaga produksi DemoSeeder
 * tetap berlaku: di APP_ENV=production ADMIN_PASSWORD wajib kuat.
 */
class SeedDemoIfEmpty extends Command
{
    protected $signature = 'laundryku:seed-demo-if-empty';

    protected $description = 'Jalankan DemoSeeder hanya bila belum ada outlet (untuk deploy pertama)';

    public function handle(): int
    {
        if (Outlet::query()->exists()) {
            $this->info('Data sudah ada; seed demo dilewati.');

            return self::SUCCESS;
        }

        $this->call(DemoSeeder::class);
        $this->info('Data demo terpasang.');

        return self::SUCCESS;
    }
}
