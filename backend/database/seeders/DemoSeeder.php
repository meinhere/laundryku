<?php

namespace Database\Seeders;

use App\Models\Customer;
use App\Models\Order;
use App\Models\OrderEvent;
use App\Models\Outlet;
use App\Models\Payment;
use App\Models\PickupRequest;
use App\Models\PointLedger;
use App\Models\Service;
use App\Models\Setting;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use RuntimeException;

/**
 * Data demo LaundryKu: 3 outlet, 5 layanan, pelanggan contoh dengan poin,
 * order di berbagai tahap, dan satu permintaan jemput menunggu.
 *
 * PENJAGA PRODUKSI: di APP_ENV=production seeder menolak berjalan bila
 * ADMIN_PASSWORD kosong, lebih pendek dari 12 karakter, atau sama dengan
 * kata sandi demo bawaan — agar demo tidak pernah terpasang dengan
 * kredensial yang diketahui publik.
 */
class DemoSeeder extends Seeder
{
    public const DEMO_PASSWORD = 'laundryku-demo-123';

    public function run(): void
    {
        $password = (string) (config('app.admin_password') ?? '');
        $isProduction = config('app.env') === 'production' || app()->environment('production');
        if ($isProduction && ($password === '' || strlen($password) < 12 || $password === self::DEMO_PASSWORD)) {
            throw new RuntimeException(
                'Seed demo ditolak di produksi: ADMIN_PASSWORD wajib diisi minimal 12 karakter dan tidak boleh sama dengan kata sandi demo bawaan.'
            );
        }
        if ($password === '') {
            $password = self::DEMO_PASSWORD;
        }

        $now = CarbonImmutable::now('Asia/Jakarta');

        User::updateOrCreate(
            ['email' => 'admin@laundryku.test'],
            ['name' => 'Admin LaundryKu', 'password' => Hash::make($password)]
        );

        $pusat = Outlet::create([
            'name' => 'Outlet Pusat', 'address' => 'Jl. Contoh No. 1', 'phone' => '6281234567890',
            'open_time' => '07:00', 'close_time' => '20:00', 'slot_capacity' => null, 'is_active' => true,
        ]);
        $timur = Outlet::create([
            'name' => 'Outlet Cabang Timur', 'address' => 'Jl. Contoh Timur No. 2', 'phone' => '6281234567893',
            'open_time' => '07:00', 'close_time' => '20:00', 'slot_capacity' => null, 'is_active' => true,
        ]);
        Outlet::create([
            'name' => 'Outlet Cabang Barat', 'address' => 'Jl. Contoh Barat No. 3', 'phone' => '6281234567894',
            'open_time' => '07:00', 'close_time' => '20:00', 'slot_capacity' => null, 'is_active' => true,
        ]);

        $reguler = Service::create(['name' => 'Kiloan Reguler', 'unit' => 'kg', 'price' => 7000, 'duration_days' => 2, 'is_active' => true, 'is_redeem_reference' => true]);
        $express = Service::create(['name' => 'Kiloan Express', 'unit' => 'kg', 'price' => 12000, 'duration_days' => 1, 'is_active' => true, 'is_redeem_reference' => false]);
        $bedCover = Service::create(['name' => 'Bed Cover', 'unit' => 'pcs', 'price' => 25000, 'duration_days' => 2, 'is_active' => true, 'is_redeem_reference' => false]);
        Service::create(['name' => 'Sepatu', 'unit' => 'pcs', 'price' => 20000, 'duration_days' => 3, 'is_active' => true, 'is_redeem_reference' => false]);
        Service::create(['name' => 'Jas', 'unit' => 'pcs', 'price' => 30000, 'duration_days' => 3, 'is_active' => true, 'is_redeem_reference' => false]);

        foreach ([
            'business_name' => 'LaundryKu',
            'whatsapp' => '6281234567890',
            'delivery_fee' => '10000',
            'free_delivery_min_kg' => '5',
            'points_per_kg' => '1',
            'redeem_points' => '50',
            'redeem_kg' => '2',
            'slot_capacity' => '5',
            'example_tracking_code' => 'LK-CUCI8A2K',
        ] as $key => $value) {
            Setting::updateOrCreate(['key' => $key], ['value' => $value]);
        }

        // Pelanggan contoh: saldo 52 poin = 46 awal + 6 dari order selesai.
        $sari = Customer::create(['name' => 'Sari Wulandari', 'whatsapp' => '6281234567890', 'points' => 52]);
        $budi = Customer::create(['name' => 'Budi Santoso', 'whatsapp' => '6281234567891', 'points' => 0]);
        $citra = Customer::create(['name' => 'Citra Lestari', 'whatsapp' => '6281234567892', 'points' => 0]);
        $dedi = Customer::create(['name' => 'Dedi Prasetyo', 'whatsapp' => '6281234567895', 'points' => 0]);

        PointLedger::create([
            'customer_id' => $sari->id, 'order_id' => null, 'delta' => 46,
            'reason' => 'Saldo poin awal (data demo)', 'balance_after' => 46,
        ]);

        // Order selesai milik Sari: 6 kg reguler → 6 poin.
        $selesai = $this->makeOrder($pusat, $sari, $reguler, 'LK-EEEE6666', 6.0, 'selesai', $now->subDays(3), 42000);
        PointLedger::create([
            'customer_id' => $sari->id, 'order_id' => $selesai->id, 'delta' => 6,
            'reason' => 'Poin dari order LK-EEEE6666', 'balance_after' => 52,
        ]);

        // Order contoh utama untuk lacak publik: setrika_lipat, DP 20rb dari 31,5rb.
        $this->makeOrder($pusat, $sari, $reguler, 'LK-CUCI8A2K', 4.5, 'setrika_lipat', $now->subDay(), 20000);

        $this->makeOrder($timur, $budi, $express, 'LK-BBBB3333', 3.0, 'diterima', $now->subHours(2), 0);
        $this->makeOrder($pusat, $citra, $reguler, 'LK-CCCC4444', 5.0, 'dicuci', $now->subHours(6), 35000);
        $this->makeOrder($timur, $dedi, $bedCover, 'LK-DDDD5555', 2.0, 'siap_diambil', $now->subDays(2), 50000);

        PickupRequest::create([
            'code' => 'JM-FFFF7777',
            'outlet_id' => $pusat->id,
            'customer_name' => 'Rina Amelia',
            'whatsapp' => '6281234567896',
            'address' => 'Jl. Contoh Mawar No. 7',
            'service_id' => $reguler->id,
            'estimated_qty' => 4.0,
            'scheduled_date' => $now->addDay()->toDateString(),
            'slot_start' => '09:00',
            'slot_end' => '11:00',
            'status' => 'menunggu',
            'estimated_subtotal' => 28000,
            'estimated_delivery_fee' => 10000,
            'estimated_total' => 38000,
            'note' => 'Tolong jemput di gerbang depan.',
            'expires_at' => $now->addHours(48),
        ]);
    }

    private function makeOrder(Outlet $outlet, Customer $customer, Service $service, string $code, float $qty, string $stage, CarbonImmutable $receivedAt, int $paid): Order
    {
        $subtotal = (int) round($qty * $service->price);
        $order = Order::create([
            'code' => $code,
            'outlet_id' => $outlet->id,
            'customer_id' => $customer->id,
            'service_id' => $service->id,
            'service_name' => $service->name,
            'service_unit' => $service->unit,
            'service_price' => $service->price,
            'qty' => $qty,
            'subtotal' => $subtotal,
            'discount' => 0,
            'delivery_fee' => 0,
            'total' => $subtotal,
            'delivery_type' => 'ambil_sendiri',
            'stage' => $stage,
            'status' => 'aktif',
            'points_awarded' => $stage === 'selesai' && $service->unit === 'kg' ? (int) floor($qty) : 0,
            'points_redeemed' => 0,
            'received_at' => $receivedAt,
            'estimated_at' => $receivedAt->addDays($service->duration_days),
            'completed_at' => $stage === 'selesai' ? $receivedAt->addDays($service->duration_days) : null,
        ]);

        $stageIdx = array_search($stage, Order::STAGES, true);
        foreach (Order::STAGES as $i => $s) {
            if ($i > $stageIdx) {
                break;
            }
            $event = OrderEvent::create([
                'order_id' => $order->id, 'stage' => $s, 'actor' => 'admin@laundryku.test', 'note' => null,
            ]);
            $event->forceFill([
                'created_at' => $receivedAt->addHours($i * 5),
                'updated_at' => $receivedAt->addHours($i * 5),
            ])->saveQuietly();
        }

        if ($paid > 0) {
            $payment = Payment::create([
                'order_id' => $order->id, 'amount' => $paid, 'method' => 'tunai', 'note' => null, 'created_by' => null,
            ]);
            $payment->forceFill(['created_at' => $receivedAt->addHour(), 'updated_at' => $receivedAt->addHour()])->saveQuietly();
        }

        return $order;
    }
}
