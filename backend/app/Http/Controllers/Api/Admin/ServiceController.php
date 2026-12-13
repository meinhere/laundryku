<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Service;
use App\Services\CatalogCache;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ServiceController extends Controller
{
    public function __construct(private CatalogCache $cache) {}

    public function index(): JsonResponse
    {
        return response()->json([
            'data' => Service::query()->orderBy('id')->get()->map(fn (Service $s) => $this->present($s))->all(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        $service = DB::transaction(function () use ($data, $request): Service {
            $service = Service::create($data);
            $this->enforceSingleReference($service);
            AuditLog::record($request->user(), 'service.create', 'service', $service->id, null, $this->present($service), $request->ip());

            return $service;
        }, 5);
        $this->cache->bump();

        return response()->json(['service' => $this->present($service->fresh())], 201);
    }

    public function update(Request $request, Service $service): JsonResponse
    {
        $data = $this->validated($request);
        DB::transaction(function () use ($data, $request, $service): void {
            $before = $this->present($service);
            $service->update($data);
            $this->enforceSingleReference($service);
            AuditLog::record($request->user(), 'service.update', 'service', $service->id, $before, $this->present($service->fresh()), $request->ip());
        }, 5);
        $this->cache->bump();

        return response()->json(['service' => $this->present($service->fresh())]);
    }

    public function destroy(Request $request, Service $service): JsonResponse
    {
        DB::transaction(function () use ($request, $service): void {
            $before = $this->present($service);
            $service->update(['is_active' => false]);
            AuditLog::record($request->user(), 'service.deactivate', 'service', $service->id, $before, $this->present($service->fresh()), $request->ip());
        }, 5);
        $this->cache->bump();

        return response()->json(['service' => $this->present($service->fresh())]);
    }

    /** Menyetel is_redeem_reference=true mematikan flag layanan lain. */
    private function enforceSingleReference(Service $service): void
    {
        if ($service->is_redeem_reference) {
            Service::query()->where('id', '!=', $service->id)->update(['is_redeem_reference' => false]);
        }
    }

    private function validated(Request $request): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:100'],
            'unit' => ['required', Rule::in(['kg', 'pcs'])],
            'price' => ['required', 'integer', 'min:1', 'max:10000000'],
            'duration_days' => ['required', 'integer', 'min:0', 'max:30'],
            'is_active' => ['sometimes', 'boolean'],
            'is_redeem_reference' => ['sometimes', 'boolean'],
        ]);
        $data['is_active'] = $data['is_active'] ?? true;
        $data['is_redeem_reference'] = $data['is_redeem_reference'] ?? false;

        return $data;
    }

    private function present(Service $s): array
    {
        return [
            'id' => $s->id, 'name' => $s->name, 'unit' => $s->unit, 'price' => (int) $s->price,
            'duration_days' => (int) $s->duration_days, 'is_active' => (bool) $s->is_active,
            'is_redeem_reference' => (bool) $s->is_redeem_reference,
        ];
    }
}
