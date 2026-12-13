<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\Outlet;
use App\Models\Payment;
use App\Models\PickupRequest;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Ringkasan hari ini (Asia/Jakarta) untuk panel admin. */
class DashboardController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $outletId = $request->integer('outlet_id') ?: null;
        $today = CarbonImmutable::now('Asia/Jakarta')->toDateString();

        $totals = $this->aggregate($today, $outletId);

        $byStage = array_fill_keys(Order::STAGES, 0);
        $stageRows = Order::query()
            ->where('status', 'aktif')
            ->when($outletId, fn ($q) => $q->where('outlet_id', $outletId))
            ->selectRaw('stage, COUNT(*) as c')
            ->groupBy('stage')
            ->pluck('c', 'stage');
        foreach ($stageRows as $stage => $c) {
            if (isset($byStage[$stage])) {
                $byStage[$stage] = (int) $c;
            }
        }

        // Agregat per outlet dalam query bulk (bukan N+1 per outlet).
        $ordersToday = Order::query()->whereDate('received_at', $today)
            ->selectRaw('outlet_id, COUNT(*) as c')->groupBy('outlet_id')->pluck('c', 'outlet_id');
        $revenueToday = Payment::query()
            ->join('orders', 'orders.id', '=', 'payments.order_id')
            ->whereDate('payments.created_at', $today)
            ->selectRaw('orders.outlet_id as oid, COALESCE(SUM(payments.amount),0) as s')
            ->groupBy('orders.outlet_id')->pluck('s', 'oid');
        $active = Order::query()->where('status', 'aktif')->where('stage', '!=', 'selesai')
            ->selectRaw('outlet_id, COUNT(*) as c')->groupBy('outlet_id')->pluck('c', 'outlet_id');
        $ready = Order::query()->where('status', 'aktif')->where('stage', 'siap_diambil')
            ->selectRaw('outlet_id, COUNT(*) as c')->groupBy('outlet_id')->pluck('c', 'outlet_id');
        $pickupPending = PickupRequest::query()->where('status', 'menunggu')
            ->selectRaw('outlet_id, COUNT(*) as c')->groupBy('outlet_id')->pluck('c', 'outlet_id');

        $outlets = Outlet::query()->orderBy('id')->get()->map(fn (Outlet $o) => [
            'id' => $o->id,
            'name' => $o->name,
            'orders_today' => (int) ($ordersToday[$o->id] ?? 0),
            'revenue_today' => (int) ($revenueToday[$o->id] ?? 0),
            'active_orders' => (int) ($active[$o->id] ?? 0),
            'ready_orders' => (int) ($ready[$o->id] ?? 0),
            'pickup_pending' => (int) ($pickupPending[$o->id] ?? 0),
        ])->values()->all();

        return response()->json([
            'date' => $today,
            'totals' => $totals,
            'by_stage' => $byStage,
            'outlets' => $outlets,
        ]);
    }

    private function aggregate(string $today, ?int $outletId): array
    {
        $ordersToday = Order::query()->whereDate('received_at', $today)
            ->when($outletId, fn ($q) => $q->where('outlet_id', $outletId))->count();

        $revenueToday = (int) Payment::query()
            ->when($outletId, fn ($q) => $q->join('orders', 'orders.id', '=', 'payments.order_id')->where('orders.outlet_id', $outletId))
            ->whereDate('payments.created_at', $today)
            ->sum('payments.amount');

        $active = Order::query()->where('status', 'aktif')->where('stage', '!=', 'selesai')
            ->when($outletId, fn ($q) => $q->where('outlet_id', $outletId))->count();

        $ready = Order::query()->where('status', 'aktif')->where('stage', 'siap_diambil')
            ->when($outletId, fn ($q) => $q->where('outlet_id', $outletId))->count();

        $pickupPending = PickupRequest::query()->where('status', 'menunggu')
            ->when($outletId, fn ($q) => $q->where('outlet_id', $outletId))->count();

        return [
            'orders_today' => $ordersToday,
            'revenue_today' => $revenueToday,
            'active_orders' => $active,
            'ready_orders' => $ready,
            'pickup_pending' => $pickupPending,
        ];
    }
}
