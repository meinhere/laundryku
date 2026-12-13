<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\Outlet;
use App\Models\Payment;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Laporan harian: orders & kg dari order diterima pada tanggal itu,
 * revenue dari pembayaran tercatat pada tanggal itu (Asia/Jakarta).
 */
class ReportController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $days = min(31, max(1, $request->integer('days', 7)));
        $today = CarbonImmutable::now('Asia/Jakarta')->startOfDay();
        $from = $today->subDays($days - 1);

        $orderRows = Order::query()
            ->whereBetween('received_at', [$from, $today->endOfDay()])
            ->selectRaw('outlet_id, DATE(received_at) as d, COUNT(*) as orders, COALESCE(SUM(CASE WHEN service_unit = ? THEN qty ELSE 0 END), 0) as kg', ['kg'])
            ->groupBy('outlet_id', 'd')
            ->get();

        $revenueRows = Payment::query()
            ->join('orders', 'orders.id', '=', 'payments.order_id')
            ->whereBetween('payments.created_at', [$from, $today->endOfDay()])
            ->selectRaw('orders.outlet_id as oid, DATE(payments.created_at) as d, COALESCE(SUM(payments.amount), 0) as revenue')
            ->groupBy('orders.outlet_id', 'd')
            ->get();

        $outlets = Outlet::query()->orderBy('id')->get(['id', 'name']);

        $orderMap = [];
        foreach ($orderRows as $r) {
            $orderMap[$r->d][$r->outlet_id] = ['orders' => (int) $r->orders, 'kg' => (float) $r->kg];
        }
        $revenueMap = [];
        foreach ($revenueRows as $r) {
            $revenueMap[$r->d][$r->oid] = (int) $r->revenue;
        }

        $resultDays = [];
        $totals = ['orders' => 0, 'kg' => 0.0, 'revenue' => 0];
        for ($i = 0; $i < $days; $i++) {
            $date = $from->addDays($i)->toDateString();
            $dayOutlets = [];
            $day = ['orders' => 0, 'kg' => 0.0, 'revenue' => 0];
            foreach ($outlets as $o) {
                $ord = $orderMap[$date][$o->id] ?? ['orders' => 0, 'kg' => 0.0];
                $rev = $revenueMap[$date][$o->id] ?? 0;
                $dayOutlets[] = [
                    'outlet_id' => $o->id, 'name' => $o->name,
                    'orders' => $ord['orders'], 'kg' => round($ord['kg'], 2), 'revenue' => $rev,
                ];
                $day['orders'] += $ord['orders'];
                $day['kg'] += $ord['kg'];
                $day['revenue'] += $rev;
            }
            $resultDays[] = [
                'date' => $date,
                'orders' => $day['orders'],
                'kg' => round($day['kg'], 2),
                'revenue' => $day['revenue'],
                'outlets' => $dayOutlets,
            ];
            $totals['orders'] += $day['orders'];
            $totals['kg'] += $day['kg'];
            $totals['revenue'] += $day['revenue'];
        }
        $totals['kg'] = round($totals['kg'], 2);

        return response()->json(['days' => $resultDays, 'totals' => $totals]);
    }
}
