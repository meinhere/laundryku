<?php

namespace App\Services;

/**
 * Perhitungan harga di server. Klien tidak pernah mengirim harga:
 * subtotal = round(qty × harga snapshot), ongkir antar gratis bila
 * layanan kg dan qty ≥ free_delivery_min_kg.
 */
class PricingService
{
    public function __construct(private SettingsService $settings) {}

    public function subtotal(float $qty, int $price): int
    {
        return (int) round($qty * $price);
    }

    public function deliveryFee(string $unit, float $qty, string $deliveryType): int
    {
        if ($deliveryType !== 'antar') {
            return 0;
        }
        $s = $this->settings->all();
        if ($unit === 'kg' && $qty >= (float) $s['free_delivery_min_kg']) {
            return 0;
        }

        return (int) $s['delivery_fee'];
    }

    /** @return array{subtotal:int,delivery_fee:int,total:int} */
    public function quote(string $unit, float $qty, int $price, string $deliveryType): array
    {
        $subtotal = $this->subtotal($qty, $price);
        $fee = $this->deliveryFee($unit, $qty, $deliveryType);

        return ['subtotal' => $subtotal, 'delivery_fee' => $fee, 'total' => $subtotal + $fee];
    }

    /** Diskon tukar poin: min(redeem_kg × harga referensi, subtotal). */
    public function redeemDiscount(int $subtotal, int $referencePrice): int
    {
        $kg = (float) $this->settings->get('redeem_kg');

        return min((int) round($kg * $referencePrice), $subtotal);
    }
}
