<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Outlet extends Model
{
    protected $fillable = ['name', 'address', 'phone', 'open_time', 'close_time', 'slot_capacity', 'is_active'];

    protected $casts = ['is_active' => 'boolean', 'slot_capacity' => 'integer'];

    public function orders(): HasMany
    {
        return $this->hasMany(Order::class);
    }

    public function pickupRequests(): HasMany
    {
        return $this->hasMany(PickupRequest::class);
    }

    /** Kapasitas slot efektif: outlet ?? settings ?? 5. */
    public function effectiveSlotCapacity(int $settingsCapacity): int
    {
        return $this->slot_capacity ?? $settingsCapacity;
    }

    public function isOpenNow(?CarbonImmutable $now = null): bool
    {
        $now ??= CarbonImmutable::now('Asia/Jakarta');
        $t = $now->format('H:i');

        return $t >= $this->open_time && $t < $this->close_time;
    }

    /**
     * Slot jemput 2 jam mulai dari open_time berurutan;
     * slot terakhir mulai ≤ close_time − 2 jam.
     *
     * @return list<array{start:string,end:string}>
     */
    public function slotWindows(): array
    {
        [$oh, $om] = array_map('intval', explode(':', $this->open_time));
        [$ch, $cm] = array_map('intval', explode(':', $this->close_time));
        $start = $oh * 60 + $om;
        $close = $ch * 60 + $cm;
        $slots = [];
        for ($s = $start; $s <= $close - 120; $s += 120) {
            $slots[] = [
                'start' => sprintf('%02d:%02d', intdiv($s, 60), $s % 60),
                'end' => sprintf('%02d:%02d', intdiv($s + 120, 60), ($s + 120) % 60),
            ];
        }

        return $slots;
    }
}
