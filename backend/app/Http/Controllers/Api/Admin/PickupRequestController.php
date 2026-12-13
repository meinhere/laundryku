<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Presenters\OrderPresenter;
use App\Http\Presenters\PickupPresenter;
use App\Models\PickupRequest;
use App\Services\PickupService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PickupRequestController extends Controller
{
    public function __construct(private PickupService $pickups) {}

    public function index(Request $request): JsonResponse
    {
        $perPage = min(50, max(1, $request->integer('per_page', 20)));
        $page = PickupRequest::query()
            ->with(['outlet:id,name', 'service:id,name,unit'])
            ->when($request->integer('outlet_id'), fn ($q, $v) => $q->where('outlet_id', $v))
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->query('status')))
            ->when($request->filled('date'), fn ($q) => $q->where('scheduled_date', $request->query('date')))
            ->orderByDesc('created_at')->orderByDesc('id')
            ->paginate($perPage);

        return response()->json([
            'data' => collect($page->items())->map(fn (PickupRequest $r) => PickupPresenter::toArray($r))->all(),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'total' => $page->total(),
                'per_page' => $page->perPage(),
            ],
        ]);
    }

    public function status(Request $request, PickupRequest $pickupRequest): JsonResponse
    {
        $data = $request->validate([
            'status' => ['required', Rule::in(['dikonfirmasi', 'kurir_berangkat', 'selesai', 'dibatalkan'])],
        ]);

        $updated = $this->pickups->changeStatus($pickupRequest->id, $data['status'], $request->user(), $request->ip());

        return response()->json(['request' => PickupPresenter::toArray($updated)]);
    }

    public function convert(Request $request, PickupRequest $pickupRequest): JsonResponse
    {
        $data = $request->validate([
            'qty' => ['nullable', 'numeric'],
            'service_id' => ['nullable', 'integer'],
        ]);

        $result = $this->pickups->convert(
            $pickupRequest->id,
            isset($data['qty']) ? (float) $data['qty'] : null,
            isset($data['service_id']) ? (int) $data['service_id'] : null,
            $request->user(),
            $request->ip(),
        );

        return response()->json([
            'order' => OrderPresenter::toArray($result['order']),
            'request' => PickupPresenter::toArray($result['request']),
        ], 201);
    }
}
