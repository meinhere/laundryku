<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Services\PhoneNumber;
use App\Services\SettingsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SettingsController extends Controller
{
    public function __construct(private SettingsService $settings) {}

    public function show(): JsonResponse
    {
        return response()->json(['settings' => $this->settings->all()]);
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'business_name' => ['sometimes', 'string', 'min:2', 'max:100'],
            'whatsapp' => ['sometimes', 'string', 'max:20'],
            'delivery_fee' => ['sometimes', 'integer', 'min:0', 'max:1000000'],
            'free_delivery_min_kg' => ['sometimes', 'numeric', 'min:0', 'max:50'],
            'points_per_kg' => ['sometimes', 'integer', 'min:0', 'max:100'],
            'redeem_points' => ['sometimes', 'integer', 'min:1', 'max:100000'],
            'redeem_kg' => ['sometimes', 'numeric', 'min:0.1', 'max:50'],
            'slot_capacity' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'example_tracking_code' => ['sometimes', 'string', 'max:20'],
        ]);

        if (array_key_exists('whatsapp', $data)) {
            $wa = PhoneNumber::normalize($data['whatsapp']);
            if ($wa === null || ! PhoneNumber::isValid($data['whatsapp'])) {
                throw ValidationException::withMessages(['whatsapp' => 'Nomor WhatsApp tidak valid. Gunakan nomor Indonesia, misalnya 0812xxxxxxx.']);
            }
            $data['whatsapp'] = $wa;
        }

        $before = $this->settings->all();
        $after = DB::transaction(function () use ($data, $request, $before): array {
            $after = $this->settings->update($data);
            AuditLog::record($request->user(), 'settings.update', 'settings', null, $before, $after, $request->ip());

            return $after;
        }, 5);

        return response()->json(['settings' => $after]);
    }
}
