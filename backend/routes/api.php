<?php

use App\Http\Controllers\Api\Admin\CustomerController;
use App\Http\Controllers\Api\Admin\DashboardController;
use App\Http\Controllers\Api\Admin\OrderController;
use App\Http\Controllers\Api\Admin\OutletController;
use App\Http\Controllers\Api\Admin\PickupRequestController;
use App\Http\Controllers\Api\Admin\ReportController;
use App\Http\Controllers\Api\Admin\ServiceController;
use App\Http\Controllers\Api\Admin\SettingsController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\InternalSweepController;
use App\Http\Controllers\Api\PublicController;
use Illuminate\Support\Facades\Route;

// ---- Publik ----
Route::get('/public/catalog', [PublicController::class, 'catalog']);
Route::middleware('throttle:track')->get('/public/track/{code}', [PublicController::class, 'track']);
Route::middleware('throttle:track')->get('/public/pickup-slots', [PublicController::class, 'pickupSlots']);
Route::middleware('throttle:pickup-create')->post('/public/pickup-requests', [PublicController::class, 'pickupStore']);
Route::middleware('throttle:points')->get('/public/points', [PublicController::class, 'points']);

// ---- Internal (scheduler eksternal; dilindungi X-Scheduler-Secret) ----
Route::middleware('throttle:sweep')->post('/internal/sweep-expired', InternalSweepController::class);

// ---- Admin ----
Route::middleware('throttle:login')->post('/admin/login', [AuthController::class, 'login']);
Route::middleware(['auth:sanctum', 'throttle:admin'])->prefix('admin')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);

    Route::get('/dashboard', DashboardController::class);

    Route::get('/orders', [OrderController::class, 'index']);
    Route::post('/orders', [OrderController::class, 'store']);
    Route::get('/orders/{order}', [OrderController::class, 'show']);
    Route::post('/orders/{order}/advance', [OrderController::class, 'advance']);
    Route::post('/orders/{order}/cancel', [OrderController::class, 'cancel']);
    Route::post('/orders/{order}/payments', [OrderController::class, 'storePayment']);
    Route::post('/orders/{order}/redeem-points', [OrderController::class, 'redeemPoints']);

    Route::get('/pickup-requests', [PickupRequestController::class, 'index']);
    Route::post('/pickup-requests/{pickupRequest}/status', [PickupRequestController::class, 'status']);
    Route::post('/pickup-requests/{pickupRequest}/convert', [PickupRequestController::class, 'convert']);

    Route::get('/services', [ServiceController::class, 'index']);
    Route::post('/services', [ServiceController::class, 'store']);
    Route::put('/services/{service}', [ServiceController::class, 'update']);
    Route::delete('/services/{service}', [ServiceController::class, 'destroy']);

    Route::get('/outlets', [OutletController::class, 'index']);
    Route::post('/outlets', [OutletController::class, 'store']);
    Route::put('/outlets/{outlet}', [OutletController::class, 'update']);
    Route::delete('/outlets/{outlet}', [OutletController::class, 'destroy']);

    Route::get('/customers', [CustomerController::class, 'index']);
    Route::get('/customers/{customer}', [CustomerController::class, 'show']);
    Route::post('/customers/{customer}/points', [CustomerController::class, 'adjustPoints']);

    Route::get('/reports', ReportController::class);

    Route::get('/settings', [SettingsController::class, 'show']);
    Route::put('/settings', [SettingsController::class, 'update']);
});
