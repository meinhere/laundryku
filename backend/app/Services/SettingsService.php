<?php

namespace App\Services;

use App\Models\Setting;
use Illuminate\Support\Facades\Cache;

/**
 * Pengaturan bisnis dari tabel settings, dibaca dengan cache berversi.
 * Nilai bawaan dipakai bila baris belum ada (mis. sebelum seed).
 */
class SettingsService
{
    public const DEFAULTS = [
        'business_name' => 'LaundryKu',
        'whatsapp' => '6281234567890',
        'delivery_fee' => 10000,
        'free_delivery_min_kg' => 5.0,
        'points_per_kg' => 1,
        'redeem_points' => 50,
        'redeem_kg' => 2.0,
        'slot_capacity' => 5,
        'example_tracking_code' => 'LK-CUCI8A2K',
    ];

    private const INT_KEYS = ['delivery_fee', 'points_per_kg', 'redeem_points', 'slot_capacity'];

    private const FLOAT_KEYS = ['free_delivery_min_kg', 'redeem_kg'];

    public function __construct(private CatalogCache $cache) {}

    /** @return array<string,mixed> pengaturan bertipe sesuai kontrak */
    public function all(): array
    {
        return Cache::remember($this->cache->settingsKey(), CatalogCache::TTL_SECONDS, function (): array {
            $rows = Setting::query()->pluck('value', 'key')->all();
            $out = [];
            foreach (self::DEFAULTS as $key => $default) {
                $raw = $rows[$key] ?? null;
                if ($raw === null || $raw === '') {
                    $out[$key] = $default;
                } elseif (in_array($key, self::INT_KEYS, true)) {
                    $out[$key] = (int) $raw;
                } elseif (in_array($key, self::FLOAT_KEYS, true)) {
                    $out[$key] = (float) $raw;
                } else {
                    $out[$key] = (string) $raw;
                }
            }

            return $out;
        });
    }

    public function get(string $key): mixed
    {
        return $this->all()[$key] ?? self::DEFAULTS[$key] ?? null;
    }

    /** Simpan subset pengaturan lalu invalidasi cache katalog. */
    public function update(array $values): array
    {
        foreach ($values as $key => $value) {
            if (! array_key_exists($key, self::DEFAULTS)) {
                continue;
            }
            Setting::query()->updateOrCreate(
                ['key' => $key],
                ['value' => $value === null ? null : (string) $value]
            );
        }
        $this->cache->bump();

        return $this->all();
    }
}
