<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Services\PointService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CustomerController extends Controller
{
    public function __construct(private PointService $points) {}

    public function index(Request $request): JsonResponse
    {
        $perPage = min(50, max(1, $request->integer('per_page', 20)));
        $page = Customer::query()
            ->withCount('orders')
            ->when($request->filled('search'), function ($q) use ($request) {
                $s = '%'.$request->query('search').'%';
                $q->where(fn ($w) => $w->where('name', 'like', $s)->orWhere('whatsapp', 'like', $s));
            })
            ->orderByDesc('created_at')->orderByDesc('id')
            ->paginate($perPage);

        return response()->json([
            'data' => collect($page->items())->map(fn (Customer $c) => [
                'id' => $c->id, 'name' => $c->name, 'whatsapp' => $c->whatsapp,
                'points' => (int) $c->points, 'orders_count' => (int) $c->orders_count,
            ])->all(),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'total' => $page->total(),
                'per_page' => $page->perPage(),
            ],
        ]);
    }

    public function show(Customer $customer): JsonResponse
    {
        $ledger = $customer->pointLedger()
            ->with('order:id,code')
            ->orderByDesc('created_at')->orderByDesc('id')
            ->limit(100)
            ->get()
            ->map(fn ($l) => [
                'id' => $l->id, 'delta' => (int) $l->delta, 'reason' => $l->reason,
                'balance_after' => (int) $l->balance_after, 'order_code' => $l->order?->code,
                'at' => $l->created_at?->toIso8601String(),
            ])->values()->all();

        return response()->json([
            'customer' => [
                'id' => $customer->id, 'name' => $customer->name, 'whatsapp' => $customer->whatsapp,
                'points' => (int) $customer->points, 'ledger' => $ledger,
            ],
        ]);
    }

    public function adjustPoints(Request $request, Customer $customer): JsonResponse
    {
        $data = $request->validate([
            'delta' => ['required', 'integer', 'not_in:0'],
            'reason' => ['required', 'string', 'min:3', 'max:255'],
        ], [
            'delta.not_in' => 'Penyesuaian poin tidak boleh nol.',
        ]);

        $updated = $this->points->adjust($customer->id, (int) $data['delta'], $data['reason'], $request->user(), $request->ip());

        return response()->json([
            'customer' => [
                'id' => $updated->id, 'name' => $updated->name, 'whatsapp' => $updated->whatsapp,
                'points' => (int) $updated->points,
            ],
        ]);
    }
}
