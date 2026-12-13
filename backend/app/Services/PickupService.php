<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\Order;
use App\Models\Outlet;
use App\Models\PickupRequest;
use App\Models\Service;
use App\Models\User;
use App\Services\Concerns\Transacts;
use Carbon\CarbonImmutable;
use Illuminate\Validation\ValidationException;

/**
 * Permintaan antar-jemput publik: slot 2 jam berkapasitas, anti-spam
 * 3 permintaan aktif per WA, estimasi harga server, konversi menjadi
 * order, dan sweep kedaluwarsa 48 jam untuk status menunggu.
 */
class PickupService
{
    use Transacts;

    public const MAX_ACTIVE_PER_WA = 3;

    public function __construct(
        private SettingsService $settings,
        private PricingService $pricing,
        private OrderService $orders,
    ) {}

    /** @return list<array{start:string,end:string,remaining:int,available:bool}> */
    public function slots(int $outletId, string $date): array
    {
        $outlet = Outlet::query()->find($outletId);
        if ($outlet === null || ! $outlet->is_active) {
            throw ValidationException::withMessages(['outlet_id' => 'Outlet yang dipilih tidak valid.']);
        }
        $this->assertDateNotPast($date);

        $capacity = $outlet->effectiveSlotCapacity((int) $this->settings->get('slot_capacity'));
        $counts = PickupRequest::query()
            ->where('outlet_id', $outlet->id)
            ->where('scheduled_date', $date)
            ->whereIn('status', PickupRequest::CAPACITY_STATUSES)
            ->selectRaw('slot_start, COUNT(*) as c')
            ->groupBy('slot_start')
            ->pluck('c', 'slot_start');

        return array_map(function (array $w) use ($counts, $capacity): array {
            $used = (int) ($counts[$w['start']] ?? 0);
            $remaining = max(0, $capacity - $used);

            return ['start' => $w['start'], 'end' => $w['end'], 'remaining' => $remaining, 'available' => $remaining > 0];
        }, $outlet->slotWindows());
    }

    /**
     * @param  array{outlet_id:int,customer_name:string,whatsapp:string,address:string,service_id:int,estimated_qty:float,scheduled_date:string,slot_start:string,note?:?string}  $data
     * @return array{request:PickupRequest,estimate:array{subtotal:int,delivery_fee:int,total:int},whatsapp_message:string,whatsapp_url:string}
     */
    public function createRequest(array $data): array
    {
        $wa = PhoneNumber::normalize($data['whatsapp'] ?? null);
        if ($wa === null || ! PhoneNumber::isValid($data['whatsapp'] ?? null)) {
            throw ValidationException::withMessages([
                'whatsapp' => 'Nomor WhatsApp tidak valid. Gunakan nomor Indonesia, misalnya 0812xxxxxxx.',
            ]);
        }
        $this->assertDateNotPast($data['scheduled_date']);

        $request = $this->transact(function () use ($data, $wa): PickupRequest {
            // Kunci baris outlet: pemeriksaan kapasitas + insert menjadi atomik
            // terhadap permintaan bersamaan pada outlet yang sama.
            $outlet = Outlet::query()->lockForUpdate()->find($data['outlet_id']);
            if ($outlet === null || ! $outlet->is_active) {
                throw ValidationException::withMessages(['outlet_id' => 'Outlet yang dipilih tidak valid.']);
            }
            $service = Service::query()->find($data['service_id']);
            if ($service === null || ! $service->is_active) {
                throw ValidationException::withMessages(['service_id' => 'Layanan yang dipilih tidak valid.']);
            }

            $qty = OrderService::validateQty($service->unit, (float) $data['estimated_qty']);

            $window = null;
            foreach ($outlet->slotWindows() as $w) {
                if ($w['start'] === $data['slot_start']) {
                    $window = $w;
                    break;
                }
            }
            if ($window === null) {
                throw ValidationException::withMessages([
                    'slot_start' => 'Slot jemput di luar jam operasional outlet.',
                ]);
            }

            $capacity = $outlet->effectiveSlotCapacity((int) $this->settings->get('slot_capacity'));
            $used = PickupRequest::query()
                ->where('outlet_id', $outlet->id)
                ->where('scheduled_date', $data['scheduled_date'])
                ->where('slot_start', $window['start'])
                ->whereIn('status', PickupRequest::CAPACITY_STATUSES)
                ->count();
            if ($used >= $capacity) {
                throw ValidationException::withMessages([
                    'slot_start' => 'Slot jemput pada jam ini sudah penuh. Silakan pilih jam lain.',
                ]);
            }

            $active = PickupRequest::query()
                ->where('whatsapp', $wa)
                ->whereIn('status', PickupRequest::ACTIVE_STATUSES)
                ->count();
            if ($active >= self::MAX_ACTIVE_PER_WA) {
                throw ValidationException::withMessages([
                    'whatsapp' => 'Nomor WhatsApp ini sudah memiliki '.self::MAX_ACTIVE_PER_WA.' permintaan jemput aktif. Tunggu salah satunya selesai atau hubungi admin.',
                ]);
            }

            $quote = $this->pricing->quote($service->unit, $qty, (int) $service->price, 'antar');

            return PickupRequest::create([
                'code' => CodeGenerator::unique('JM', PickupRequest::class),
                'outlet_id' => $outlet->id,
                'customer_name' => trim($data['customer_name']),
                'whatsapp' => $wa,
                'address' => trim($data['address']),
                'service_id' => $service->id,
                'estimated_qty' => $qty,
                'scheduled_date' => $data['scheduled_date'],
                'slot_start' => $window['start'],
                'slot_end' => $window['end'],
                'status' => 'menunggu',
                'estimated_subtotal' => $quote['subtotal'],
                'estimated_delivery_fee' => $quote['delivery_fee'],
                'estimated_total' => $quote['total'],
                'note' => $data['note'] ?? null,
                'expires_at' => CarbonImmutable::now('Asia/Jakarta')->addHours(48),
            ]);
        });

        $request->load(['outlet', 'service']);
        $estimate = [
            'subtotal' => (int) $request->estimated_subtotal,
            'delivery_fee' => (int) $request->estimated_delivery_fee,
            'total' => (int) $request->estimated_total,
        ];
        $message = $this->whatsappMessage($request, $estimate);
        $adminWa = (string) $this->settings->get('whatsapp');

        return [
            'request' => $request,
            'estimate' => $estimate,
            'whatsapp_message' => $message,
            'whatsapp_url' => 'https://wa.me/'.$adminWa.'?text='.rawurlencode($message),
        ];
    }

    /** Transisi status: maju berurutan dari menunggu; dibatalkan dari status aktif. */
    public function changeStatus(int $id, string $status, ?User $actor = null, ?string $ip = null): PickupRequest
    {
        return $this->transact(function () use ($id, $status, $actor, $ip): PickupRequest {
            $req = PickupRequest::query()->lockForUpdate()->findOrFail($id);

            if (in_array($req->status, PickupRequest::FINAL_STATUSES, true)) {
                throw ValidationException::withMessages(['status' => 'Permintaan ini sudah berakhir dan tidak bisa diubah lagi.']);
            }
            if ($status === 'dibatalkan') {
                if (! in_array($req->status, PickupRequest::ACTIVE_STATUSES, true)) {
                    throw ValidationException::withMessages(['status' => 'Permintaan dengan status ini tidak bisa dibatalkan.']);
                }
            } else {
                $idx = array_search($req->status, PickupRequest::FLOW, true);
                $next = $idx === false ? null : (PickupRequest::FLOW[$idx + 1] ?? null);
                if ($status !== $next) {
                    throw ValidationException::withMessages(['status' => 'Status hanya bisa maju satu tahap berurutan.']);
                }
            }

            $before = ['status' => $req->status];
            $req->status = $status;
            $req->save();
            AuditLog::record($actor, 'pickup.status', 'pickup_request', $req->id, $before, ['status' => $status], $ip);

            return $req->fresh(['outlet', 'service']);
        });
    }

    /**
     * Konversi permintaan menjadi order (delivery_type=antar).
     * Harga dihitung ulang server dari qty final.
     *
     * @return array{order:Order,request:PickupRequest}
     */
    public function convert(int $id, ?float $qty = null, ?int $serviceId = null, ?User $actor = null, ?string $ip = null): array
    {
        return $this->transact(function () use ($id, $qty, $serviceId, $actor, $ip): array {
            $req = PickupRequest::query()->lockForUpdate()->findOrFail($id);
            if (! in_array($req->status, ['dikonfirmasi', 'kurir_berangkat', 'selesai'], true)) {
                throw ValidationException::withMessages([
                    'status' => 'Permintaan hanya bisa dikonversi dari status dikonfirmasi, kurir berangkat, atau selesai.',
                ]);
            }

            // Order dibuat dalam transaksi yang sama (transaksi bersarang
            // menjadi savepoint); kegagalan order menggagalkan konversi.
            $order = $this->orders->createOrder([
                'outlet_id' => $req->outlet_id,
                'customer_name' => $req->customer_name,
                'whatsapp' => $req->whatsapp,
                'service_id' => $serviceId ?? $req->service_id,
                'qty' => $qty ?? (float) $req->estimated_qty,
                'delivery_type' => 'antar',
                'note' => $req->note,
            ], $actor, $ip, $req->id);

            $req->status = 'terkonversi';
            $req->order_id = $order->id;
            $req->save();

            AuditLog::record($actor, 'pickup.convert', 'pickup_request', $req->id, ['status' => 'dikonfirmasi'], [
                'status' => 'terkonversi', 'order_id' => $order->id, 'order_code' => $order->code,
            ], $ip);

            return ['order' => $order, 'request' => $req->fresh(['outlet', 'service'])];
        });
    }

    /** Kedaluwarsakan permintaan menunggu berumur > 48 jam. */
    public function sweepExpired(): int
    {
        return $this->transact(function (): int {
            $now = CarbonImmutable::now('Asia/Jakarta');
            $ids = PickupRequest::query()
                ->where('status', 'menunggu')
                ->where('expires_at', '<', $now)
                ->lockForUpdate()
                ->pluck('id');
            if ($ids->isEmpty()) {
                return 0;
            }
            PickupRequest::query()->whereIn('id', $ids)->update(['status' => 'kedaluwarsa', 'updated_at' => $now]);

            return $ids->count();
        });
    }

    private function assertDateNotPast(string $date): void
    {
        $today = CarbonImmutable::now('Asia/Jakarta')->toDateString();
        if ($date < $today) {
            throw ValidationException::withMessages(['scheduled_date' => 'Tanggal jemput tidak boleh di masa lalu.']);
        }
    }

    private function whatsappMessage(PickupRequest $r, array $estimate): string
    {
        $business = (string) $this->settings->get('business_name');
        $qty = rtrim(rtrim(number_format((float) $r->estimated_qty, 2, ',', '.'), '0'), ',');
        $total = number_format($estimate['total'], 0, ',', '.');

        return "Halo {$business}, saya {$r->customer_name} ingin minta antar-jemput laundry.\n"
            ."Kode jemput: {$r->code}\n"
            ."Outlet: {$r->outlet->name}\n"
            ."Layanan: {$r->service->name} (perkiraan {$qty} {$r->service->unit})\n"
            ."Jadwal: {$r->scheduled_date->format('d-m-Y')} pukul {$r->slot_start}–{$r->slot_end}\n"
            ."Alamat: {$r->address}\n"
            ."Perkiraan total: Rp{$total} (harga final setelah ditimbang/dihitung)\n"
            .'Terima kasih.';
    }
}
