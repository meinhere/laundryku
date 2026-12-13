<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\PickupService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Sweep permintaan jemput kedaluwarsa untuk scheduler eksternal
 * (GitHub Actions, cron gratis, dsb.) pada hosting tanpa worker persisten.
 *
 * Keamanan: hanya menerima header X-Scheduler-Secret yang cocok dengan
 * env SCHEDULER_SECRET (perbandingan hash_equals, tahan timing attack).
 * Bila SCHEDULER_SECRET kosong, endpoint menolak semua request (fail closed).
 * Logika sama persis dengan command `laundryku:sweep-expired`.
 */
class InternalSweepController extends Controller
{
    public function __invoke(Request $request, PickupService $pickups): JsonResponse
    {
        $secret = (string) config('app.scheduler_secret', '');
        $given = (string) $request->header('X-Scheduler-Secret', '');

        if ($secret === '' || ! hash_equals($secret, $given)) {
            return response()->json(['message' => 'Tidak diizinkan.'], 403);
        }

        return response()->json(['expired' => $pickups->sweepExpired()]);
    }
}
