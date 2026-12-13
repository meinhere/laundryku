<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Service extends Model
{
    protected $fillable = ['name', 'unit', 'price', 'duration_days', 'is_active', 'is_redeem_reference'];

    protected $casts = [
        'price' => 'integer',
        'duration_days' => 'integer',
        'is_active' => 'boolean',
        'is_redeem_reference' => 'boolean',
    ];
}
