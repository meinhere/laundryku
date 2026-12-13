<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Outlet;
use App\Models\PickupRequest;
use App\Models\Service;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use RuntimeException;
use Tests\TestCase;

class SweepAndSeedTest extends TestCase
{
    use RefreshDatabase;

    private function makePickup(string $status, int $ageHours): PickupRequest
    {
        $outlet = Outlet::firstOrCreate(['name' => 'Outlet Pusat'], [
            'address' => 'Jl. Contoh No. 1', 'phone' => '6281234567890',
            'open_time' => '07:00', 'close_time' => '20:00', 'is_active' => true,
        ]);
        $service = Service::firstOrCreate(['name' => 'Kiloan Reguler'], [
            'unit' => 'kg', 'price' => 7000, 'duration_days' => 2, 'is_active' => true, 'is_redeem_reference' => true,
        ]);

        return PickupRequest::create([
            'code' => 'JM-'.strtoupper(substr(md5(uniqid()), 0, 8)),
            'outlet_id' => $outlet->id,
            'customer_name' => 'Rina Amelia',
            'whatsapp' => '6281200000001',
            'address' => 'Jl. Contoh Mawar No. 7',
            'service_id' => $service->id,
            'estimated_qty' => 4,
            'scheduled_date' => now('Asia/Jakarta')->addDay()->toDateString(),
            'slot_start' => '09:00',
            'slot_end' => '11:00',
            'status' => $status,
            'estimated_subtotal' => 28000,
            'estimated_delivery_fee' => 10000,
            'estimated_total' => 38000,
            'expires_at' => now('Asia/Jakarta')->subHours($ageHours - 48),
        ]);
    }

    public function test_sweep_mengedaluwarsakan_menunggu_lebih_48_jam(): void
    {
        $old = $this->makePickup('menunggu', 49);
        $fresh = $this->makePickup('menunggu', 10);
        $confirmed = $this->makePickup('dikonfirmasi', 100);

        $this->postJson('/api/internal/sweep-expired', [], ['X-Scheduler-Secret' => 'rahasia-uji-sweep'])
            ->assertOk()->assertJsonPath('expired', 1);

        $this->assertSame('kedaluwarsa', $old->fresh()->status);
        $this->assertSame('menunggu', $fresh->fresh()->status);
        $this->assertSame('dikonfirmasi', $confirmed->fresh()->status);
    }

    public function test_sweep_secret_salah_403(): void
    {
        $this->postJson('/api/internal/sweep-expired')->assertForbidden();
        $this->postJson('/api/internal/sweep-expired', [], ['X-Scheduler-Secret' => 'salah'])->assertForbidden();
    }

    public function test_command_sweep(): void
    {
        $old = $this->makePickup('menunggu', 72);
        $this->artisan('laundryku:sweep-expired')->assertSuccessful();
        $this->assertSame('kedaluwarsa', $old->fresh()->status);
    }

    public function test_seeder_production_guard_password_lemah(): void
    {
        config(['app.env' => 'production', 'app.admin_password' => 'lemah']);
        $this->expectException(RuntimeException::class);
        (new DemoSeeder)->run();
    }

    public function test_seeder_production_guard_password_demo_ditolak(): void
    {
        config(['app.env' => 'production', 'app.admin_password' => DemoSeeder::DEMO_PASSWORD]);
        $this->expectException(RuntimeException::class);
        (new DemoSeeder)->run();
    }

    public function test_seed_demo_if_empty_hanya_mengisi_sekali(): void
    {
        $this->artisan('laundryku:seed-demo-if-empty')->assertSuccessful();
        $this->assertSame(3, Outlet::count());
        $this->artisan('laundryku:seed-demo-if-empty')
            ->expectsOutputToContain('dilewati')
            ->assertSuccessful();
        $this->assertSame(3, Outlet::count());
    }

    public function test_data_demo_sesuai_kontrak(): void
    {
        $this->seed(DemoSeeder::class);

        $sari = Customer::where('whatsapp', '6281234567890')->firstOrFail();
        $this->assertSame(52, $sari->points);
        $this->assertSame(46, $sari->pointLedger()->where('delta', 46)->firstOrFail()->delta);
        $this->assertSame(6, $sari->pointLedger()->where('delta', 6)->firstOrFail()->delta);

        $this->getJson('/api/public/track/LK-CUCI8A2K')->assertOk()
            ->assertJsonPath('order.stage', 'setrika_lipat')
            ->assertJsonPath('order.total', 31500)
            ->assertJsonPath('order.paid_amount', 20000)
            ->assertJsonPath('order.remaining', 11500)
            ->assertJsonPath('order.payment_status', 'dp');

        $this->getJson('/api/public/points?wa=6281234567890')->assertOk()
            ->assertJsonPath('points', 52)
            ->assertJsonPath('can_redeem', true);

        $this->assertSame(1, PickupRequest::where('status', 'menunggu')->count());
        foreach (['diterima', 'dicuci', 'siap_diambil', 'selesai'] as $stage) {
            $this->assertDatabaseHas('orders', ['stage' => $stage]);
        }
    }
}
