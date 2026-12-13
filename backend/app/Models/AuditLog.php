<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AuditLog extends Model
{
    public $timestamps = false;

    protected $fillable = ['user_id', 'actor', 'action', 'entity_type', 'entity_id', 'before', 'after', 'ip', 'created_at'];

    protected $casts = ['before' => 'array', 'after' => 'array', 'created_at' => 'datetime'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Catat mutasi admin. Dipanggil di dalam transaksi mutasi yang sama
     * agar audit tidak pernah tercatat untuk perubahan yang gagal.
     */
    public static function record(?User $user, string $action, string $entityType, ?int $entityId, ?array $before = null, ?array $after = null, ?string $ip = null): void
    {
        static::create([
            'user_id' => $user?->id,
            'actor' => $user?->email ?? 'system',
            'action' => $action,
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'before' => $before,
            'after' => $after,
            'ip' => $ip,
            'created_at' => now(),
        ]);
    }
}
