<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Customer extends Model
{
    protected $fillable = ['name', 'whatsapp', 'points'];

    protected $casts = ['points' => 'integer'];

    public function orders(): HasMany
    {
        return $this->hasMany(Order::class);
    }

    public function pointLedger(): HasMany
    {
        return $this->hasMany(PointLedger::class);
    }
}
