<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Presenters\OrderPresenter;
use App\Models\Order;
use App\Services\OrderService;
use App\Services\PaymentService;
use App\Services\PointService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class OrderController extends Controller
{
    public function __construct(
        private OrderService $orders,
        private PaymentService $payments,
        private PointService $points,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $perPage = min(50, max(1, $request->integer('per_page', 20)));
        $query = Order::query()
            ->with(['outlet:id,name', 'customer:id,name,whatsapp,points', 'service:id,name,unit,price', 'payments', 'events'])
            ->withSum('payments', 'amount')
            ->when($request->integer('outlet_id'), fn ($q, $v) => $q->where('outlet_id', $v))
            ->when($request->filled('stage'), fn ($q) => $q->where('stage', $request->query('stage')))
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->query('status')))
            ->when($request->filled('search'), function ($q) use ($request) {
                $s = '%'.$request->query('search').'%';
                $q->where(fn ($w) => $w->where('code', 'like', $s)
                    ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', $s)->orWhere('whatsapp', 'like', $s)));
            })
            ->orderByDesc('created_at')->orderByDesc('id');

        $page = $query->paginate($perPage);

        return response()->json([
            'data' => collect($page->items())->map(fn (Order $o) => OrderPresenter::toArray($o))->all(),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'total' => $page->total(),
                'per_page' => $page->perPage(),
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'outlet_id' => ['required', 'integer'],
            'customer_name' => ['required', 'string', 'min:2', 'max:100'],
            'whatsapp' => ['required', 'string', 'max:20'],
            'service_id' => ['required', 'integer'],
            'qty' => ['required', 'numeric'],
            'delivery_type' => ['required', Rule::in(['antar', 'ambil_sendiri'])],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        $order = $this->orders->createOrder($data, $request->user(), $request->ip());

        return response()->json(['order' => OrderPresenter::toArray($order)], 201);
    }

    public function show(Order $order): JsonResponse
    {
        $order->load(['outlet', 'customer', 'service', 'payments', 'events']);
        $order->loadSum('payments', 'amount');

        return response()->json(['order' => OrderPresenter::toArray($order)]);
    }

    public function advance(Request $request, Order $order): JsonResponse
    {
        $data = $request->validate([
            'expected_stage' => ['required', Rule::in(Order::STAGES)],
        ]);

        $updated = $this->orders->advance($order->id, $data['expected_stage'], $request->user(), $request->ip());

        return response()->json(['order' => OrderPresenter::toArray($updated)]);
    }

    public function cancel(Request $request, Order $order): JsonResponse
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);

        $updated = $this->orders->cancel($order->id, $data['reason'], $request->user(), $request->ip());

        return response()->json(['order' => OrderPresenter::toArray($updated)]);
    }

    public function storePayment(Request $request, Order $order): JsonResponse
    {
        $data = $request->validate([
            'amount' => ['required', 'integer', 'min:1'],
            'method' => ['required', Rule::in(['tunai', 'transfer', 'qris'])],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        $result = $this->payments->record($order->id, (int) $data['amount'], $data['method'], $data['note'] ?? null, $request->user(), $request->ip());
        $p = $result['payment'];

        return response()->json([
            'payment' => [
                'id' => $p->id, 'amount' => (int) $p->amount, 'method' => $p->method,
                'note' => $p->note, 'created_at' => $p->created_at?->toIso8601String(),
            ],
            'order' => OrderPresenter::toArray($result['order']),
        ], 201);
    }

    public function redeemPoints(Request $request, Order $order): JsonResponse
    {
        $updated = $this->points->redeem($order->id, $request->user(), $request->ip());

        return response()->json(['order' => OrderPresenter::toArray($updated)]);
    }
}
