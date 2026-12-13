<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PointLedger extends Model
{
    protected $table = 'point_ledger';

    protected $fillable = ['customer_id', 'order_id', 'delta', 'reason', 'balance_after'];

    protected $casts = ['delta' => 'integer', 'balance_after' => 'integer'];

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }
}
