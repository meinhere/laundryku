<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Api\Concerns\PublicCacheHeaders;
use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Order;
use App\Models\Outlet;
use App\Models\PointLedger;
use App\Models\Service;
use App\Services\CatalogCache;
use App\Services\PhoneNumber;
use App\Services\PickupService;
use App\Services\SettingsService;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

/** Endpoint publik: katalog, lacak nota, slot & permintaan jemput, cek poin. */
class PublicController extends Controller
{
    use PublicCacheHeaders;

    public function __construct(
        private SettingsService $settings,
        private CatalogCache $cache,
        private PickupService $pickups,
    ) {}

    public function catalog(Request $request): JsonResponse
    {
        $payload = Cache::remember($this->cache->catalogKey(), CatalogCache::TTL_SECONDS, function (): array {
            $settings = $this->settings->all();
            $now = CarbonImmutable::now('Asia/Jakarta');

            return [
                'settings' => $settings,
                'outlets' => Outlet::query()->where('is_active', true)->orderBy('id')->get()->map(fn (Outlet $o) => [
                    'id' => $o->id,
                    'name' => $o->name,
                    'address' => $o->address,
                    'phone' => $o->phone,
                    'open_time' => $o->open_time,
                    'close_time' => $o->close_time,
                    'is_open_now' => $o->isOpenNow($now),
                    'slot_capacity' => $o->effectiveSlotCapacity((int) $settings['slot_capacity']),
                ])->values()->all(),
                'services' => Service::query()->where('is_active', true)->orderBy('id')->get()->map(fn (Service $s) => [
                    'id' => $s->id,
                    'name' => $s->name,
                    'unit' => $s->unit,
                    'price' => (int) $s->price,
                    'duration_days' => (int) $s->duration_days,
                    'is_redeem_reference' => (bool) $s->is_redeem_reference,
                ])->values()->all(),
            ];
        });

        // is_open_now harus segar walau katalog ter-cache: hitung ulang murah
        // hanya bila cache baru saja dibangun nilainya sudah benar; TTL 60 dtk
        // membuat selisih maksimal 1 menit di batas jam buka/tutup.
        // Header ETag/Cache-Control memberi revalidasi murah 304 di browser
        // dalam toleransi kesegaran yang sama.
        return $this->cachedJson($request, $payload);
    }

    public function track(string $code): JsonResponse
    {
        $order = Order::query()
            ->with(['outlet:id,name', 'customer:id,name,whatsapp', 'events'])
            ->withSum('payments', 'amount')
            ->where('code', strtoupper(trim($code)))
            ->first();

        if ($order === null) {
            return response()->json([
                'found' => false,
                'message' => 'Kode nota tidak ditemukan. Periksa kembali kode pada nota Anda.',
            ], 404);
        }

        $paid = $order->paidAmount();
        $firstEventAt = [];
        foreach ($order->events as $e) {
            if (! isset($firstEventAt[$e->stage])) {
                $firstEventAt[$e->stage] = $e->created_at;
            }
        }
        $stages = array_map(fn (string $key) => [
            'key' => $key,
            'label' => Order::STAGE_LABELS[$key],
            'at' => isset($firstEventAt[$key]) ? $firstEventAt[$key]->toIso8601String() : null,
        ], Order::STAGES);

        return response()->json([
            'found' => true,
            'order' => [
                'code' => $order->code,
                'stage' => $order->stage,
                'stage_label' => Order::STAGE_LABELS[$order->stage] ?? $order->stage,
                'stages' => $stages,
                'outlet_name' => $order->outlet?->name,
                'service_name' => $order->service_name,
                'qty' => (float) $order->qty,
                'unit' => $order->service_unit,
                'total' => (int) $order->total,
                'paid_amount' => $paid,
                'remaining' => max(0, (int) $order->total - $paid),
                'payment_status' => $order->paymentStatus($paid),
                'delivery_type' => $order->delivery_type,
                'received_at' => $order->received_at?->toIso8601String(),
                'estimated_at' => $order->estimated_at?->toIso8601String(),
                'masked_name' => PhoneNumber::maskName($order->customer?->name),
                'masked_wa' => PhoneNumber::mask($order->customer?->whatsapp),
                'status' => $order->status,
            ],
        ]);
    }

    public function pickupSlots(Request $request): JsonResponse
    {
        $data = $request->validate([
            'outlet_id' => ['required', 'integer'],
            'date' => ['required', 'date_format:Y-m-d'],
        ]);

        return response()->json([
            'date' => $data['date'],
            'slots' => $this->pickups->slots((int) $data['outlet_id'], $data['date']),
        ]);
    }

    public function pickupStore(Request $request): JsonResponse
    {
        $data = $request->validate([
            'outlet_id' => ['required', 'integer'],
            'customer_name' => ['required', 'string', 'min:2', 'max:100'],
            'whatsapp' => ['required', 'string', 'max:20'],
            'address' => ['required', 'string', 'min:5', 'max:500'],
            'service_id' => ['required', 'integer'],
            'estimated_qty' => ['required', 'numeric'],
            'scheduled_date' => ['required', 'date_format:Y-m-d'],
            'slot_start' => ['required', 'string', 'date_format:H:i'],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        $result = $this->pickups->createRequest($data);
        $r = $result['request'];

        return response()->json([
            'request' => [
                'code' => $r->code,
                'outlet_name' => $r->outlet->name,
                'service_name' => $r->service->name,
                'estimated_qty' => (float) $r->estimated_qty,
                'unit' => $r->service->unit,
                'scheduled_date' => $r->scheduled_date->format('Y-m-d'),
                'slot_start' => $r->slot_start,
                'slot_end' => $r->slot_end,
                'status' => $r->status,
            ],
            'estimate' => $result['estimate'],
            'whatsapp_message' => $result['whatsapp_message'],
            'whatsapp_url' => $result['whatsapp_url'],
        ], 201);
    }

    public function points(Request $request): JsonResponse
    {
        $settings = $this->settings->all();
        $base = [
            'found' => false,
            'masked_name' => null,
            'points' => 0,
            'redeem_points' => (int) $settings['redeem_points'],
            'redeem_kg' => (float) $settings['redeem_kg'],
            'can_redeem' => false,
            'history' => [],
        ];

        $wa = PhoneNumber::normalize((string) $request->query('wa', ''));
        if ($wa === null || ! PhoneNumber::isValid($wa)) {
            return response()->json($base);
        }

        $customer = Customer::query()->where('whatsapp', $wa)->first();
        if ($customer === null) {
            return response()->json($base);
        }

        $history = PointLedger::query()
            ->with('order:id,code')
            ->where('customer_id', $customer->id)
            ->orderByDesc('created_at')->orderByDesc('id')
            ->limit(10)
            ->get()
            ->map(fn (PointLedger $l) => [
                'delta' => (int) $l->delta,
                'reason' => $l->reason,
                'order_code' => $l->order?->code,
                'at' => $l->created_at?->toIso8601String(),
            ])->values()->all();

        return response()->json([
            'found' => true,
            'masked_name' => PhoneNumber::maskName($customer->name),
            'points' => (int) $customer->points,
            'redeem_points' => (int) $settings['redeem_points'],
            'redeem_kg' => (float) $settings['redeem_kg'],
            'can_redeem' => $customer->points >= (int) $settings['redeem_points'],
            'history' => $history,
        ]);
    }
}
