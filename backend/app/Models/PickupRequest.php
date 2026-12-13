<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PickupRequest extends Model
{
    /** Status yang menghabiskan kapasitas slot. */
    public const CAPACITY_STATUSES = ['menunggu', 'dikonfirmasi', 'kurir_berangkat', 'selesai', 'terkonversi'];

    /** Status aktif untuk anti-spam per WA. */
    public const ACTIVE_STATUSES = ['menunggu', 'dikonfirmasi', 'kurir_berangkat'];

    public const FINAL_STATUSES = ['terkonversi', 'dibatalkan', 'kedaluwarsa'];

    /** Urutan transisi maju. */
    public const FLOW = ['menunggu', 'dikonfirmasi', 'kurir_berangkat', 'selesai'];

    protected $fillable = [
        'code', 'outlet_id', 'customer_name', 'whatsapp', 'address', 'service_id',
        'estimated_qty', 'scheduled_date', 'slot_start', 'slot_end', 'status',
        'estimated_subtotal', 'estimated_delivery_fee', 'estimated_total', 'note',
        'order_id', 'expires_at',
    ];

    protected $casts = [
        'estimated_qty' => 'float',
        'estimated_subtotal' => 'integer',
        'estimated_delivery_fee' => 'integer',
        'estimated_total' => 'integer',
        'scheduled_date' => 'date:Y-m-d',
        'expires_at' => 'datetime',
    ];

    public function outlet(): BelongsTo
    {
        return $this->belongsTo(Outlet::class);
    }

    public function service(): BelongsTo
    {
        return $this->belongsTo(Service::class);
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }
}
