<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Order extends Model
{
    /** Tahap berurutan; advance hanya boleh maju tepat satu tahap. */
    public const STAGES = ['diterima', 'antri_cuci', 'dicuci', 'setrika_lipat', 'siap_diambil', 'selesai'];

    public const STAGE_LABELS = [
        'diterima' => 'Diterima',
        'antri_cuci' => 'Antri Cuci',
        'dicuci' => 'Dicuci',
        'setrika_lipat' => 'Setrika & Lipat',
        'siap_diambil' => 'Siap Diambil',
        'selesai' => 'Selesai',
    ];

    protected $fillable = [
        'code', 'outlet_id', 'customer_id', 'service_id', 'service_name', 'service_unit',
        'service_price', 'qty', 'subtotal', 'discount', 'delivery_fee', 'total',
        'delivery_type', 'stage', 'status', 'points_awarded', 'points_redeemed',
        'received_at', 'estimated_at', 'completed_at', 'cancelled_reason', 'note',
        'pickup_request_id',
    ];

    protected $casts = [
        'qty' => 'float',
        'service_price' => 'integer',
        'subtotal' => 'integer',
        'discount' => 'integer',
        'delivery_fee' => 'integer',
        'total' => 'integer',
        'points_awarded' => 'integer',
        'points_redeemed' => 'integer',
        'received_at' => 'datetime',
        'estimated_at' => 'datetime',
        'completed_at' => 'datetime',
    ];

    public function outlet(): BelongsTo
    {
        return $this->belongsTo(Outlet::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function service(): BelongsTo
    {
        return $this->belongsTo(Service::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class)->orderBy('created_at')->orderBy('id');
    }

    public function events(): HasMany
    {
        return $this->hasMany(OrderEvent::class)->orderBy('created_at')->orderBy('id');
    }

    public function pickupRequest(): BelongsTo
    {
        return $this->belongsTo(PickupRequest::class);
    }

    public function paidAmount(): int
    {
        if (isset($this->attributes['payments_sum_amount'])) {
            return (int) $this->attributes['payments_sum_amount'];
        }
        if ($this->relationLoaded('payments')) {
            return (int) $this->payments->sum('amount');
        }

        return (int) $this->payments()->sum('amount');
    }

    public function paymentStatus(?int $paid = null): string
    {
        $paid ??= $this->paidAmount();
        if ($paid <= 0) {
            return 'belum_bayar';
        }

        return $paid >= $this->total ? 'lunas' : 'dp';
    }

    public function nextStage(): ?string
    {
        $i = array_search($this->stage, self::STAGES, true);
        if ($i === false || $i >= count(self::STAGES) - 1) {
            return null;
        }

        return self::STAGES[$i + 1];
    }

    public function isActive(): bool
    {
        return $this->status === 'aktif' && $this->stage !== 'selesai';
    }
}
