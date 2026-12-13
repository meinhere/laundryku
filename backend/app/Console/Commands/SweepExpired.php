<?php

namespace App\Console\Commands;

use App\Services\PickupService;
use Illuminate\Console\Command;

/** Mengedaluwarsakan permintaan jemput menunggu berumur > 48 jam. */
class SweepExpired extends Command
{
    protected $signature = 'laundryku:sweep-expired';

    protected $description = 'Kedaluwarsakan permintaan jemput menunggu yang melewati 48 jam';

    public function handle(PickupService $pickups): int
    {
        $count = $pickups->sweepExpired();
        $this->info("{$count} permintaan jemput kedaluwarsa.");

        return self::SUCCESS;
    }
}
