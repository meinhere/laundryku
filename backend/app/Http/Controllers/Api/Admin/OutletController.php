<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Outlet;
use App\Services\CatalogCache;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class OutletController extends Controller
{
    public function __construct(private CatalogCache $cache) {}

    public function index(): JsonResponse
    {
        return response()->json([
            'data' => Outlet::query()->orderBy('id')->get()->map(fn (Outlet $o) => $this->present($o))->all(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        $outlet = DB::transaction(function () use ($data, $request): Outlet {
            $outlet = Outlet::create($data);
            AuditLog::record($request->user(), 'outlet.create', 'outlet', $outlet->id, null, $this->present($outlet), $request->ip());

            return $outlet;
        }, 5);
        $this->cache->bump();

        return response()->json(['outlet' => $this->present($outlet)], 201);
    }

    public function update(Request $request, Outlet $outlet): JsonResponse
    {
        $data = $this->validated($request);
        DB::transaction(function () use ($data, $request, $outlet): void {
            $before = $this->present($outlet);
            $outlet->update($data);
            AuditLog::record($request->user(), 'outlet.update', 'outlet', $outlet->id, $before, $this->present($outlet->fresh()), $request->ip());
        }, 5);
        $this->cache->bump();

        return response()->json(['outlet' => $this->present($outlet->fresh())]);
    }

    public function destroy(Request $request, Outlet $outlet): JsonResponse
    {
        DB::transaction(function () use ($request, $outlet): void {
            $before = $this->present($outlet);
            $outlet->update(['is_active' => false]);
            AuditLog::record($request->user(), 'outlet.deactivate', 'outlet', $outlet->id, $before, $this->present($outlet->fresh()), $request->ip());
        }, 5);
        $this->cache->bump();

        return response()->json(['outlet' => $this->present($outlet->fresh())]);
    }

    private function validated(Request $request): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:100'],
            'address' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:20'],
            'open_time' => ['required', 'date_format:H:i'],
            'close_time' => ['required', 'date_format:H:i'],
            'slot_capacity' => ['nullable', 'integer', 'min:1', 'max:100'],
            'is_active' => ['sometimes', 'boolean'],
        ]);
        if ($data['close_time'] <= $data['open_time']) {
            throw ValidationException::withMessages(['close_time' => 'Jam tutup harus setelah jam buka.']);
        }
        $data['is_active'] = $data['is_active'] ?? true;

        return $data;
    }

    private function present(Outlet $o): array
    {
        return [
            'id' => $o->id, 'name' => $o->name, 'address' => $o->address, 'phone' => $o->phone,
            'open_time' => $o->open_time, 'close_time' => $o->close_time,
            'slot_capacity' => $o->slot_capacity, 'is_active' => (bool) $o->is_active,
        ];
    }
}
