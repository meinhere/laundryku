<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Order;
use App\Models\Outlet;
use App\Models\PickupRequest;
use App\Models\Service;
use App\Models\Setting;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\Group;
use Symfony\Component\Process\Process;
use Tests\TestCase;

/**
 * Balapan sungguhan antar-proses terhadap database FILE SQLite (WAL):
 * 12 proses anak (tests/Race/worker.php) menembak operasi yang sama
 * bersamaan lewat service layer. Hasil harus deterministik:
 * pemenang tepat sejumlah kapasitas/saldo, sisanya ditolak domain
 * (409/422), tidak pernah 500 dan tidak pernah melanggar invarian.
 */
#[Group('race')]
class RaceTest extends TestCase
{
    private string $dbFile;

    private Outlet $outlet;

    private Service $reguler;

    protected function setUp(): void
    {
        parent::setUp();

        $base = tempnam(sys_get_temp_dir(), 'laundryku-race-');
        $this->dbFile = $base.'.sqlite';
        rename($base, $this->dbFile);

        config([
            'database.connections.race' => [
                'driver' => 'sqlite',
                'database' => $this->dbFile,
                'prefix' => '',
                'foreign_key_constraints' => true,
                'busy_timeout' => 5000,
                'journal_mode' => 'WAL',
                'synchronous' => 'NORMAL',
                'transaction_mode' => 'IMMEDIATE',
            ],
            'database.default' => 'race',
        ]);
        DB::purge('race');
        DB::setDefaultConnection('race');

        Artisan::call('migrate:fresh', ['--database' => 'race', '--force' => true]);

        foreach ([
            'business_name' => 'LaundryKu', 'whatsapp' => '6281234567890', 'delivery_fee' => '10000',
            'free_delivery_min_kg' => '5', 'points_per_kg' => '1', 'redeem_points' => '50',
            'redeem_kg' => '2', 'slot_capacity' => '5', 'example_tracking_code' => 'LK-CUCI8A2K',
        ] as $key => $value) {
            Setting::create(['key' => $key, 'value' => $value]);
        }

        $this->outlet = Outlet::create([
            'name' => 'Outlet Pusat', 'address' => 'Jl. Contoh No. 1', 'phone' => '6281234567890',
            'open_time' => '07:00', 'close_time' => '20:00', 'slot_capacity' => 5, 'is_active' => true,
        ]);
        $this->reguler = Service::create([
            'name' => 'Kiloan Reguler', 'unit' => 'kg', 'price' => 7000,
            'duration_days' => 2, 'is_active' => true, 'is_redeem_reference' => true,
        ]);
    }

    protected function tearDown(): void
    {
        DB::disconnect('race');
        DB::setDefaultConnection('sqlite');
        foreach (glob($this->dbFile.'*') ?: [] as $file) {
            @unlink($file);
        }
        parent::tearDown();
    }

    private function makeOrder(Customer $customer, float $qty, int $total, string $code): Order
    {
        $now = CarbonImmutable::now('Asia/Jakarta');

        return Order::create([
            'code' => $code,
            'outlet_id' => $this->outlet->id,
            'customer_id' => $customer->id,
            'service_id' => $this->reguler->id,
            'service_name' => 'Kiloan Reguler',
            'service_unit' => 'kg',
            'service_price' => 7000,
            'qty' => $qty,
            'subtotal' => $total,
            'discount' => 0,
            'delivery_fee' => 0,
            'total' => $total,
            'delivery_type' => 'ambil_sendiri',
            'stage' => 'diterima',
            'status' => 'aktif',
            'points_awarded' => 0,
            'points_redeemed' => 0,
            'received_at' => $now,
            'estimated_at' => $now->addDays(2),
        ]);
    }

    /**
     * Luncurkan N worker bersamaan; kembalikan daftar hasil terurai.
     *
     * @param  list<array>  $paramsList
     * @return list<array{ok:bool,status:int,message:string}>
     */
    private function race(string $scenario, array $paramsList): array
    {
        $dir = sys_get_temp_dir().'/laundryku-race-'.uniqid();
        mkdir($dir);
        $goFile = $dir.'/go';

        $env = [
            'DB_CONNECTION' => 'sqlite',
            'DB_DATABASE' => $this->dbFile,
            'APP_ENV' => 'testing',
            'APP_TIMEZONE' => 'Asia/Jakarta',
            'CACHE_STORE' => 'array',
            'SESSION_DRIVER' => 'array',
            'QUEUE_CONNECTION' => 'sync',
            'SCHEDULER_SECRET' => 'rahasia-uji-sweep',
        ];

        // Lepas koneksi induk agar tidak menahan lock saat anak menulis.
        DB::disconnect('race');

        $processes = [];
        foreach ($paramsList as $params) {
            $p = new Process(
                [PHP_BINARY, base_path('tests/Race/worker.php'), $scenario, $goFile, json_encode($params)],
                base_path(),
                $env,
                null,
                60,
            );
            $p->start();
            $processes[] = $p;
        }

        usleep(500_000); // beri waktu semua anak bootstrap & menunggu aba-aba
        touch($goFile);

        $results = [];
        foreach ($processes as $p) {
            $p->wait();
            $out = trim($p->getOutput());
            $lastLine = $out === '' ? '' : trim(substr($out, strrpos($out, "\n") === false ? 0 : strrpos($out, "\n") + 1));
            $decoded = json_decode($lastLine, true);
            $results[] = is_array($decoded)
                ? $decoded
                : ['ok' => false, 'status' => 500, 'message' => 'Output tidak valid: '.$out.' | '.$p->getErrorOutput()];
        }

        @unlink($goFile);
        @rmdir($dir);
        DB::reconnect('race');

        $ok = collect($results)->where('ok', true)->count();
        $byStatus = collect($results)->groupBy('status')->map->count()->all();
        fwrite(STDERR, "\n[Race:{$scenario}] sukses={$ok} status=".json_encode($byStatus)."\n");

        return $results;
    }

    public function test_race_advance_tepat_satu_pemenang(): void
    {
        $customer = Customer::create(['name' => 'Sari Wulandari', 'whatsapp' => '6281234567890', 'points' => 0]);
        $order = $this->makeOrder($customer, 4.5, 31500, 'LK-RACEAAAA');

        $results = $this->race('advance', array_fill(0, 12, [
            'order_id' => $order->id, 'expected_stage' => 'diterima',
        ]));

        $this->assertSame(1, collect($results)->where('ok', true)->count(), json_encode($results));
        $this->assertSame(11, collect($results)->where('status', 409)->count(), json_encode($results));
        $this->assertSame(0, collect($results)->where('status', 500)->count(), json_encode($results));
        $this->assertSame('antri_cuci', $order->fresh()->stage);
        $this->assertSame(1, $order->fresh()->events()->count());
    }

    public function test_race_redeem_tepat_satu_pemenang_saldo_tidak_negatif(): void
    {
        // Poin cukup untuk tepat 1 redeem (50).
        $customer = Customer::create(['name' => 'Sari Wulandari', 'whatsapp' => '6281234567890', 'points' => 50]);
        $params = [];
        for ($i = 0; $i < 12; $i++) {
            $order = $this->makeOrder($customer, 5, 35000, 'LK-RACE'.str_pad((string) $i, 4, 'A', STR_PAD_LEFT));
            $params[] = ['order_id' => $order->id];
        }

        $results = $this->race('redeem', $params);

        $this->assertSame(1, collect($results)->where('ok', true)->count(), json_encode($results));
        $this->assertSame(11, collect($results)->where('status', 422)->count(), json_encode($results));
        $this->assertSame(0, collect($results)->where('status', 500)->count(), json_encode($results));
        $this->assertSame(0, $customer->fresh()->points);
        $this->assertSame(1, Order::where('points_redeemed', 50)->count());
        $this->assertSame(1, $customer->fresh()->pointLedger()->where('delta', -50)->count());
    }

    public function test_race_bayar_total_tidak_melebihi_tagihan(): void
    {
        $customer = Customer::create(['name' => 'Sari Wulandari', 'whatsapp' => '6281234567890', 'points' => 0]);
        // Tagihan 50000, 12 x bayar 10000 -> tepat 5 sukses, 7 ditolak.
        $order = $this->makeOrder($customer, 5, 50000, 'LK-RACEBBBB');

        $results = $this->race('pay', array_fill(0, 12, [
            'order_id' => $order->id, 'amount' => 10000,
        ]));

        $this->assertSame(5, collect($results)->where('ok', true)->count(), json_encode($results));
        $this->assertSame(7, collect($results)->where('status', 422)->count(), json_encode($results));
        $this->assertSame(0, collect($results)->where('status', 500)->count(), json_encode($results));
        $this->assertSame(50000, $order->fresh()->paidAmount());
    }

    public function test_race_pickup_kapasitas_slot_tepat_lima(): void
    {
        $date = CarbonImmutable::now('Asia/Jakarta')->addDay()->toDateString();
        $params = [];
        for ($i = 1; $i <= 12; $i++) {
            $params[] = [
                'outlet_id' => $this->outlet->id,
                'customer_name' => 'Pelanggan '.$i,
                'whatsapp' => '0812000000'.str_pad((string) $i, 2, '0', STR_PAD_LEFT),
                'address' => 'Jl. Contoh No. '.$i,
                'service_id' => $this->reguler->id,
                'estimated_qty' => 4,
                'scheduled_date' => $date,
                'slot_start' => '09:00',
            ];
        }

        $results = $this->race('pickup', $params);

        $this->assertSame(5, collect($results)->where('ok', true)->count(), json_encode($results));
        $this->assertSame(7, collect($results)->where('status', 422)->count(), json_encode($results));
        $this->assertSame(0, collect($results)->where('status', 500)->count(), json_encode($results));
        $this->assertSame(5, PickupRequest::where('slot_start', '09:00')->where('scheduled_date', $date)->count());
    }
}
