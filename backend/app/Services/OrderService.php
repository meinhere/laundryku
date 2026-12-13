<?php

namespace App\Services;

use App\Exceptions\StageConflictException;
use App\Models\AuditLog;
use App\Models\Customer;
use App\Models\Order;
use App\Models\OrderEvent;
use App\Models\Outlet;
use App\Models\Service;
use App\Models\User;
use App\Services\Concerns\Transacts;
use Carbon\CarbonImmutable;
use Illuminate\Database\QueryException;
use Illuminate\Validation\ValidationException;

/**
 * Order laundry: pembuatan dengan snapshot harga server, kemajuan tahap
 * satu-satu dengan expected_stage (409 bila basi), dan pembatalan.
 * Semua mutasi dalam transaksi dengan lock baris order.
 */
class OrderService
{
    use Transacts;

    public function __construct(
        private PricingService $pricing,
        private PointService $points,
    ) {}

    /** Validasi qty sesuai satuan: kg 0,1–50 (2 desimal), pcs bulat 1–100. */
    public static function validateQty(string $unit, float $qty): float
    {
        if ($unit === 'kg') {
            if ($qty < 0.1 || $qty > 50) {
                throw ValidationException::withMessages(['qty' => 'Berat harus antara 0,1 dan 50 kg.']);
            }
            // Maksimal 2 desimal.
            if (abs($qty * 100 - round($qty * 100)) > 0.0001) {
                throw ValidationException::withMessages(['qty' => 'Berat maksimal 2 angka desimal.']);
            }

            return round($qty, 2);
        }
        if (floor($qty) !== $qty || $qty < 1 || $qty > 100) {
            throw ValidationException::withMessages(['qty' => 'Jumlah pcs harus bilangan bulat antara 1 dan 100.']);
        }

        return (float) (int) $qty;
    }

    /**
     * Buat order baru. Pelanggan dibuat/ditemukan via WA ternormalisasi.
     *
     * @param  array{outlet_id:int,customer_name:string,whatsapp:string,service_id:int,qty:float,delivery_type:string,note?:?string}  $data
     */
    public function createOrder(array $data, ?User $actor = null, ?string $ip = null, ?int $pickupRequestId = null, ?CarbonImmutable $receivedAt = null): Order
    {
        $wa = PhoneNumber::normalize($data['whatsapp'] ?? null);
        if ($wa === null || ! PhoneNumber::isValid($data['whatsapp'] ?? null)) {
            throw ValidationException::withMessages([
                'whatsapp' => 'Nomor WhatsApp tidak valid. Gunakan nomor Indonesia, misalnya 0812xxxxxxx.',
            ]);
        }

        $attempt = 0;
        while (true) {
            try {
                return $this->transact(function () use ($data, $actor, $ip, $pickupRequestId, $receivedAt, $wa): Order {
                    $outlet = Outlet::query()->lockForUpdate()->find($data['outlet_id']);
                    if ($outlet === null || ! $outlet->is_active) {
                        throw ValidationException::withMessages(['outlet_id' => 'Outlet yang dipilih tidak valid.']);
                    }
                    $service = Service::query()->find($data['service_id']);
                    if ($service === null || ! $service->is_active) {
                        throw ValidationException::withMessages(['service_id' => 'Layanan yang dipilih tidak valid.']);
                    }

                    $qty = self::validateQty($service->unit, (float) $data['qty']);
                    $deliveryType = $data['delivery_type'];
                    $quote = $this->pricing->quote($service->unit, $qty, (int) $service->price, $deliveryType);

                    $customer = Customer::query()->lockForUpdate()->where('whatsapp', $wa)->first();
                    if ($customer === null) {
                        $customer = Customer::create([
                            'name' => trim($data['customer_name']),
                            'whatsapp' => $wa,
                            'points' => 0,
                        ]);
                    }

                    $received = $receivedAt ?? CarbonImmutable::now('Asia/Jakarta');
                    $order = Order::create([
                        'code' => CodeGenerator::unique('LK', Order::class),
                        'outlet_id' => $outlet->id,
                        'customer_id' => $customer->id,
                        'service_id' => $service->id,
                        'service_name' => $service->name,
                        'service_unit' => $service->unit,
                        'service_price' => (int) $service->price,
                        'qty' => $qty,
                        'subtotal' => $quote['subtotal'],
                        'discount' => 0,
                        'delivery_fee' => $quote['delivery_fee'],
                        'total' => $quote['total'],
                        'delivery_type' => $deliveryType,
                        'stage' => 'diterima',
                        'status' => 'aktif',
                        'points_awarded' => 0,
                        'points_redeemed' => 0,
                        'received_at' => $received,
                        'estimated_at' => $received->addDays((int) $service->duration_days),
                        'note' => $data['note'] ?? null,
                        'pickup_request_id' => $pickupRequestId,
                    ]);

                    OrderEvent::create([
                        'order_id' => $order->id,
                        'stage' => 'diterima',
                        'actor' => $actor?->email ?? 'system',
                        'note' => null,
                    ]);

                    AuditLog::record($actor, 'order.create', 'order', $order->id, null, [
                        'code' => $order->code, 'total' => $order->total, 'outlet_id' => $outlet->id,
                    ], $ip);

                    return $order->fresh(['outlet', 'customer', 'service', 'payments', 'events']);
                });
            } catch (QueryException $e) {
                // Tabrakan kode unik / WA pelanggan bersamaan: ulangi terbatas.
                if ($this->isUniqueViolation($e) && ++$attempt < 3) {
                    continue;
                }
                throw $e;
            }
        }
    }

    /**
     * Majukan tahap tepat satu langkah.
     *
     * @throws StageConflictException 409 bila tahap server ≠ expected_stage
     * @throws ValidationException 422 bila order selesai/dibatalkan
     */
    public function advance(int $orderId, string $expectedStage, ?User $actor = null, ?string $ip = null): Order
    {
        return $this->transact(function () use ($orderId, $expectedStage, $actor, $ip): Order {
            $order = Order::query()->lockForUpdate()->findOrFail($orderId);

            if ($order->stage !== $expectedStage) {
                throw new StageConflictException;
            }
            if ($order->status === 'dibatalkan' || $order->stage === 'selesai') {
                throw ValidationException::withMessages([
                    'stage' => 'Order sudah selesai atau dibatalkan dan tidak bisa diubah lagi.',
                ]);
            }

            $next = $order->nextStage();
            $before = ['stage' => $order->stage];
            $order->stage = $next;
            if ($next === 'selesai') {
                $order->completed_at = now();
                // Poin ditambah atomik dalam transaksi yang sama (lock order → customer).
                $this->points->awardForCompletedOrder($order);
            }
            $order->save();

            OrderEvent::create([
                'order_id' => $order->id,
                'stage' => $next,
                'actor' => $actor?->email ?? 'system',
                'note' => null,
            ]);

            AuditLog::record($actor, 'order.advance', 'order', $order->id, $before, [
                'stage' => $next, 'points_awarded' => (int) $order->points_awarded,
            ], $ip);

            return $order->fresh(['outlet', 'customer', 'service', 'payments', 'events']);
        });
    }

    public function cancel(int $orderId, string $reason, ?User $actor = null, ?string $ip = null): Order
    {
        return $this->transact(function () use ($orderId, $reason, $actor, $ip): Order {
            $order = Order::query()->lockForUpdate()->findOrFail($orderId);

            if ($order->stage === 'selesai') {
                throw ValidationException::withMessages(['stage' => 'Order yang sudah selesai tidak bisa dibatalkan.']);
            }
            if ($order->status === 'dibatalkan') {
                throw ValidationException::withMessages(['stage' => 'Order ini sudah dibatalkan.']);
            }

            $before = ['status' => $order->status, 'stage' => $order->stage];
            $order->status = 'dibatalkan';
            $order->cancelled_reason = $reason;
            $order->save();

            OrderEvent::create([
                'order_id' => $order->id,
                'stage' => $order->stage,
                'actor' => $actor?->email ?? 'system',
                'note' => 'Dibatalkan: '.$reason,
            ]);

            AuditLog::record($actor, 'order.cancel', 'order', $order->id, $before, [
                'status' => 'dibatalkan', 'cancelled_reason' => $reason,
            ], $ip);

            return $order->fresh(['outlet', 'customer', 'service', 'payments', 'events']);
        });
    }

    private function isUniqueViolation(QueryException $e): bool
    {
        $msg = strtolower($e->getMessage());

        return str_contains($msg, 'unique') || str_contains($msg, 'duplicate');
    }
}
