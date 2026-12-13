<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\Customer;
use App\Models\Order;
use App\Models\PointLedger;
use App\Models\Service;
use App\Models\User;
use App\Services\Concerns\Transacts;
use Illuminate\Validation\ValidationException;

/**
 * Poin loyalitas: award saat order kg selesai (idempoten), tukar poin
 * menjadi diskon (sekali per order), dan penyesuaian manual admin.
 * Urutan lock konsisten: order → customer, agar tidak deadlock.
 */
class PointService
{
    use Transacts;

    public function __construct(
        private SettingsService $settings,
        private PricingService $pricing,
    ) {}

    /**
     * Tambahkan poin untuk order yang baru mencapai selesai.
     * Wajib dipanggil di dalam transaksi dengan baris order terkunci;
     * baris customer dikunci setelahnya (urutan order → customer).
     * Idempoten: points_awarded yang sudah terisi tidak ditambah lagi.
     */
    public function awardForCompletedOrder(Order $order): int
    {
        if ($order->service_unit !== 'kg' || $order->points_awarded > 0) {
            return 0;
        }
        $points = (int) floor((float) $order->qty) * (int) $this->settings->get('points_per_kg');
        if ($points <= 0) {
            return 0;
        }

        $customer = Customer::query()->lockForUpdate()->findOrFail($order->customer_id);
        $customer->points += $points;
        $customer->save();
        PointLedger::create([
            'customer_id' => $customer->id,
            'order_id' => $order->id,
            'delta' => $points,
            'reason' => "Poin dari order {$order->code}",
            'balance_after' => $customer->points,
        ]);
        $order->points_awarded = $points;

        return $points;
    }

    /**
     * Tukar poin menjadi diskon pada satu order aktif.
     *
     * @throws ValidationException 422 bila poin kurang / sudah ditukar /
     *         order tidak aktif / diskon membuat total < sudah dibayar.
     */
    public function redeem(int $orderId, ?User $actor = null, ?string $ip = null): Order
    {
        return $this->transact(function () use ($orderId, $actor, $ip): Order {
            $order = Order::query()->lockForUpdate()->findOrFail($orderId);

            if ($order->status === 'dibatalkan' || $order->stage === 'selesai') {
                throw ValidationException::withMessages([
                    'points' => 'Poin hanya bisa ditukar pada order yang masih aktif.',
                ]);
            }
            if ($order->points_redeemed > 0) {
                throw ValidationException::withMessages([
                    'points' => 'Poin pada order ini sudah ditukar.',
                ]);
            }

            $customer = Customer::query()->lockForUpdate()->findOrFail($order->customer_id);
            $needed = (int) $this->settings->get('redeem_points');
            if ($customer->points < $needed) {
                throw ValidationException::withMessages([
                    'points' => "Poin pelanggan belum cukup. Dibutuhkan {$needed} poin untuk tukar.",
                ]);
            }

            $reference = Service::query()->where('is_redeem_reference', true)->first();
            if ($reference === null) {
                throw ValidationException::withMessages([
                    'points' => 'Layanan referensi tukar poin belum diatur.',
                ]);
            }

            $discount = $this->pricing->redeemDiscount((int) $order->subtotal, (int) $reference->price);
            $newTotal = (int) $order->subtotal - $discount + (int) $order->delivery_fee;
            $paid = (int) $order->payments()->sum('amount');
            if ($newTotal < $paid) {
                throw ValidationException::withMessages([
                    'points' => 'Tukar poin ditolak karena total baru lebih kecil dari jumlah yang sudah dibayar.',
                ]);
            }

            $before = ['discount' => (int) $order->discount, 'total' => (int) $order->total, 'customer_points' => (int) $customer->points];

            $customer->points -= $needed;
            $customer->save();
            PointLedger::create([
                'customer_id' => $customer->id,
                'order_id' => $order->id,
                'delta' => -$needed,
                'reason' => "Tukar poin untuk order {$order->code}",
                'balance_after' => $customer->points,
            ]);

            $order->discount = $discount;
            $order->total = $newTotal;
            $order->points_redeemed = $needed;
            $order->save();

            AuditLog::record($actor, 'order.redeem_points', 'order', $order->id, $before, [
                'discount' => $discount, 'total' => $newTotal, 'customer_points' => (int) $customer->points,
            ], $ip);

            return $order->fresh(['outlet', 'customer', 'service', 'payments', 'events']);
        });
    }

    /** Penyesuaian poin manual oleh admin (delta ≠ 0, saldo tidak boleh negatif). */
    public function adjust(int $customerId, int $delta, string $reason, ?User $actor = null, ?string $ip = null): Customer
    {
        return $this->transact(function () use ($customerId, $delta, $reason, $actor, $ip): Customer {
            $customer = Customer::query()->lockForUpdate()->findOrFail($customerId);
            $newBalance = $customer->points + $delta;
            if ($newBalance < 0) {
                throw ValidationException::withMessages([
                    'delta' => 'Penyesuaian ditolak karena saldo poin tidak boleh negatif.',
                ]);
            }
            $before = ['points' => (int) $customer->points];
            $customer->points = $newBalance;
            $customer->save();
            PointLedger::create([
                'customer_id' => $customer->id,
                'order_id' => null,
                'delta' => $delta,
                'reason' => $reason,
                'balance_after' => $newBalance,
            ]);
            AuditLog::record($actor, 'customer.points_adjust', 'customer', $customer->id, $before, [
                'points' => $newBalance, 'delta' => $delta, 'reason' => $reason,
            ], $ip);

            return $customer->fresh();
        });
    }
}
