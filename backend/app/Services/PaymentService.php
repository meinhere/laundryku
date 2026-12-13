<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\Order;
use App\Models\Payment;
use App\Models\User;
use App\Services\Concerns\Transacts;
use Illuminate\Validation\ValidationException;

/**
 * Pencatatan pembayaran. Baris order dikunci agar dua pembayaran
 * bersamaan tidak bisa bersama-sama melewati total tagihan.
 */
class PaymentService
{
    use Transacts;

    /** @return array{payment:Payment,order:Order} */
    public function record(int $orderId, int $amount, string $method, ?string $note = null, ?User $actor = null, ?string $ip = null): array
    {
        return $this->transact(function () use ($orderId, $amount, $method, $note, $actor, $ip): array {
            $order = Order::query()->lockForUpdate()->findOrFail($orderId);

            if ($order->status === 'dibatalkan') {
                throw ValidationException::withMessages(['amount' => 'Pembayaran tidak bisa dicatat untuk order yang dibatalkan.']);
            }

            $paid = (int) $order->payments()->sum('amount');
            if ($paid + $amount > (int) $order->total) {
                $remaining = (int) $order->total - $paid;
                throw ValidationException::withMessages([
                    'amount' => "Pembayaran melebihi sisa tagihan. Sisa tagihan saat ini Rp".number_format($remaining, 0, ',', '.').'.',
                ]);
            }

            $payment = Payment::create([
                'order_id' => $order->id,
                'amount' => $amount,
                'method' => $method,
                'note' => $note,
                'created_by' => $actor?->id,
            ]);

            AuditLog::record($actor, 'order.payment', 'order', $order->id, [
                'paid_amount' => $paid,
            ], [
                'paid_amount' => $paid + $amount, 'payment_id' => $payment->id, 'method' => $method,
            ], $ip);

            return [
                'payment' => $payment,
                'order' => $order->fresh(['outlet', 'customer', 'service', 'payments', 'events']),
            ];
        });
    }
}
