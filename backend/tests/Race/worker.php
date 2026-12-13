<?php

/**
 * Worker balapan: satu proses anak menjalankan satu skenario service
 * terhadap database SQLite FILE yang sama dengan proses lain, lalu
 * mencetak JSON {ok,status,message} satu baris ke stdout.
 *
 * Pemakaian: php tests/Race/worker.php <skenario> <go-file> <json-params>
 * Env wajib dari proses induk: DB_CONNECTION=sqlite, DB_DATABASE=<file>,
 * APP_ENV=testing, CACHE_STORE=array. Worker menunggu go-file muncul
 * agar semua proses menembak bersamaan.
 */

use App\Exceptions\DatabaseBusyException;
use App\Exceptions\StageConflictException;
use App\Services\OrderService;
use App\Services\PaymentService;
use App\Services\PickupService;
use App\Services\PointService;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Validation\ValidationException;

[, $scenario, $goFile, $json] = $argv + [null, '', '', '{}'];
$params = json_decode((string) $json, true) ?: [];

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

// Aba-aba bersama: tunggu go-file (maks 15 detik).
$deadline = microtime(true) + 15;
while (! file_exists($goFile) && microtime(true) < $deadline) {
    usleep(1000);
}

try {
    $status = match ($scenario) {
        'advance' => (function () use ($params): int {
            app(OrderService::class)->advance((int) $params['order_id'], (string) $params['expected_stage']);

            return 200;
        })(),
        'redeem' => (function () use ($params): int {
            app(PointService::class)->redeem((int) $params['order_id']);

            return 200;
        })(),
        'pay' => (function () use ($params): int {
            app(PaymentService::class)->record((int) $params['order_id'], (int) $params['amount'], 'tunai');

            return 201;
        })(),
        'pickup' => (function () use ($params): int {
            app(PickupService::class)->createRequest($params);

            return 201;
        })(),
        default => 400,
    };
    echo json_encode(['ok' => true, 'status' => $status, 'message' => 'ok'])."\n";
} catch (StageConflictException $e) {
    echo json_encode(['ok' => false, 'status' => 409, 'message' => $e->getMessage()])."\n";
} catch (ValidationException $e) {
    echo json_encode(['ok' => false, 'status' => 422, 'message' => $e->getMessage()])."\n";
} catch (DatabaseBusyException $e) {
    echo json_encode(['ok' => false, 'status' => 503, 'message' => $e->getMessage()])."\n";
} catch (Throwable $e) {
    echo json_encode(['ok' => false, 'status' => 500, 'message' => get_class($e).': '.$e->getMessage()])."\n";
}
