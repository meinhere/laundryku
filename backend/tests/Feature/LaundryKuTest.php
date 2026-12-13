<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Customer;
use App\Models\Order;
use App\Models\Outlet;
use App\Models\PickupRequest;
use App\Models\Service;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class LaundryKuTest extends TestCase
{
    use RefreshDatabase;

    private Outlet $outlet;

    private Service $reguler;

    private Service $express;

    private Service $bedCover;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->outlet = Outlet::create([
            'name' => 'Outlet Pusat', 'address' => 'Jl. Contoh No. 1', 'phone' => '6281234567890',
            'open_time' => '07:00', 'close_time' => '20:00', 'slot_capacity' => null, 'is_active' => true,
        ]);
        $this->reguler = Service::create(['name' => 'Kiloan Reguler', 'unit' => 'kg', 'price' => 7000, 'duration_days' => 2, 'is_active' => true, 'is_redeem_reference' => true]);
        $this->express = Service::create(['name' => 'Kiloan Express', 'unit' => 'kg', 'price' => 12000, 'duration_days' => 1, 'is_active' => true, 'is_redeem_reference' => false]);
        $this->bedCover = Service::create(['name' => 'Bed Cover', 'unit' => 'pcs', 'price' => 25000, 'duration_days' => 2, 'is_active' => true, 'is_redeem_reference' => false]);
        $this->admin = User::create(['name' => 'Admin', 'email' => 'admin@laundryku.test', 'password' => Hash::make('laundryku-demo-123')]);
    }

    private function adminPost(string $url, array $data = [])
    {
        return $this->actingAs($this->admin, 'sanctum')->postJson($url, $data);
    }

    private function createOrder(array $override = []): array
    {
        $response = $this->adminPost('/api/admin/orders', array_merge([
            'outlet_id' => $this->outlet->id,
            'customer_name' => 'Sari Wulandari',
            'whatsapp' => '081234567890',
            'service_id' => $this->reguler->id,
            'qty' => 4.5,
            'delivery_type' => 'ambil_sendiri',
        ], $override));
        $response->assertCreated();

        return $response->json('order');
    }

    private function advanceTo(int $orderId, string $target): void
    {
        $order = Order::findOrFail($orderId);
        while ($order->stage !== $target) {
            $this->adminPost("/api/admin/orders/{$orderId}/advance", ['expected_stage' => $order->stage])->assertOk();
            $order->refresh();
        }
    }

    private function pickupPayload(array $override = []): array
    {
        return array_merge([
            'outlet_id' => $this->outlet->id,
            'customer_name' => 'Rina Amelia',
            'whatsapp' => '081200000001',
            'address' => 'Jl. Contoh Mawar No. 7',
            'service_id' => $this->reguler->id,
            'estimated_qty' => 4,
            'scheduled_date' => CarbonImmutable::now('Asia/Jakarta')->addDay()->toDateString(),
            'slot_start' => '09:00',
        ], $override);
    }

    // ---------- Lacak publik ----------

    public function test_lacak_benar_menampilkan_tahap_dan_data_tersamar(): void
    {
        $order = $this->createOrder();
        $this->adminPost("/api/admin/orders/{$order['id']}/advance", ['expected_stage' => 'diterima'])->assertOk();

        $response = $this->getJson('/api/public/track/'.$order['code'])->assertOk()
            ->assertJsonPath('found', true)
            ->assertJsonPath('order.stage', 'antri_cuci')
            ->assertJsonPath('order.stage_label', 'Antri Cuci')
            ->assertJsonPath('order.remaining', 31500)
            ->assertJsonPath('order.payment_status', 'belum_bayar');

        $stages = $response->json('order.stages');
        $this->assertNotNull($stages[0]['at']);
        $this->assertNotNull($stages[1]['at']);
        $this->assertNull($stages[2]['at']);
        $this->assertStringContainsString('*', $response->json('order.masked_wa'));
        $this->assertStringNotContainsString('Wulandari', $response->json('order.masked_name'));
        $this->assertStringNotContainsString('6281234567890', json_encode($response->json()));
    }

    public function test_lacak_salah_404_generik(): void
    {
        $this->getJson('/api/public/track/LK-TIDAKADA')
            ->assertNotFound()
            ->assertJsonPath('found', false)
            ->assertJsonPath('message', 'Kode nota tidak ditemukan. Periksa kembali kode pada nota Anda.');
    }

    // ---------- Tahap order ----------

    public function test_advance_berurutan_sampai_selesai(): void
    {
        $order = $this->createOrder();
        foreach (['antri_cuci', 'dicuci', 'setrika_lipat', 'siap_diambil', 'selesai'] as $i => $next) {
            $expected = Order::STAGES[$i];
            $this->adminPost("/api/admin/orders/{$order['id']}/advance", ['expected_stage' => $expected])
                ->assertOk()->assertJsonPath('order.stage', $next);
        }
        $this->assertSame(6, Order::find($order['id'])->events()->count());
        $this->assertNotNull(Order::find($order['id'])->completed_at);
    }

    public function test_advance_expected_stage_basi_409(): void
    {
        $order = $this->createOrder();
        $this->adminPost("/api/admin/orders/{$order['id']}/advance", ['expected_stage' => 'dicuci'])
            ->assertStatus(409)
            ->assertJsonPath('message', 'Tahap order sudah berubah. Muat ulang data lalu coba lagi.');
        $this->assertSame('diterima', Order::find($order['id'])->stage);
    }

    public function test_lompat_tahap_tidak_mungkin(): void
    {
        $order = $this->createOrder();
        // Melompat langsung ke siap_diambil harus ditolak 409 dan tahap tidak berubah.
        $this->adminPost("/api/admin/orders/{$order['id']}/advance", ['expected_stage' => 'siap_diambil'])
            ->assertStatus(409);
        $this->assertSame('diterima', Order::find($order['id'])->stage);
    }

    public function test_order_selesai_terkunci_422(): void
    {
        $order = $this->createOrder();
        $this->advanceTo($order['id'], 'selesai');
        $this->adminPost("/api/admin/orders/{$order['id']}/advance", ['expected_stage' => 'selesai'])->assertUnprocessable();
        $this->adminPost("/api/admin/orders/{$order['id']}/cancel", ['reason' => 'Pelanggan berubah pikiran'])->assertUnprocessable();
    }

    public function test_cancel_order_aktif(): void
    {
        $order = $this->createOrder();
        $this->adminPost("/api/admin/orders/{$order['id']}/cancel", ['reason' => 'Pelanggan membatalkan'])
            ->assertOk()
            ->assertJsonPath('order.status', 'dibatalkan')
            ->assertJsonPath('order.cancelled_reason', 'Pelanggan membatalkan');
        $this->adminPost("/api/admin/orders/{$order['id']}/advance", ['expected_stage' => 'diterima'])->assertUnprocessable();
    }

    // ---------- Harga & estimasi ----------

    public function test_harga_dihitung_server_dari_qty_kali_tarif(): void
    {
        $order = $this->createOrder(['qty' => 4.5]);
        $this->assertSame(31500, $order['subtotal']);
        $this->assertSame(31500, $order['total']);
        $this->assertSame(7000, $order['service']['price']);
    }

    public function test_ongkir_antar_dan_gratis_di_atas_minimal(): void
    {
        $kecil = $this->createOrder(['qty' => 3, 'delivery_type' => 'antar', 'whatsapp' => '081200000011']);
        $this->assertSame(21000, $kecil['subtotal']);
        $this->assertSame(10000, $kecil['delivery_fee']);
        $this->assertSame(31000, $kecil['total']);

        $besar = $this->createOrder(['qty' => 5, 'delivery_type' => 'antar', 'whatsapp' => '081200000012']);
        $this->assertSame(0, $besar['delivery_fee']);
        $this->assertSame(35000, $besar['total']);
    }

    public function test_snapshot_tarif_order_lama_tidak_berubah(): void
    {
        $order = $this->createOrder(['qty' => 2]);
        $this->actingAs($this->admin, 'sanctum')->putJson("/api/admin/services/{$this->reguler->id}", [
            'name' => 'Kiloan Reguler', 'unit' => 'kg', 'price' => 9000, 'duration_days' => 2,
            'is_active' => true, 'is_redeem_reference' => true,
        ])->assertOk();

        $this->actingAs($this->admin, 'sanctum')->getJson("/api/admin/orders/{$order['id']}")
            ->assertOk()
            ->assertJsonPath('order.service.price', 7000)
            ->assertJsonPath('order.subtotal', 14000)
            ->assertJsonPath('order.total', 14000);
    }

    public function test_estimasi_reguler_dua_hari_express_satu_hari(): void
    {
        $reg = $this->createOrder(['whatsapp' => '081200000021']);
        $exp = $this->createOrder(['service_id' => $this->express->id, 'whatsapp' => '081200000022']);
        $diffReg = CarbonImmutable::parse($reg['received_at'])->diffInDays(CarbonImmutable::parse($reg['estimated_at']));
        $diffExp = CarbonImmutable::parse($exp['received_at'])->diffInDays(CarbonImmutable::parse($exp['estimated_at']));
        $this->assertEqualsWithDelta(2, $diffReg, 0.001);
        $this->assertEqualsWithDelta(1, $diffExp, 0.001);
    }

    public function test_qty_pcs_harus_bulat_dan_qty_kg_dibatasi(): void
    {
        $this->adminPost('/api/admin/orders', [
            'outlet_id' => $this->outlet->id, 'customer_name' => 'Sari Wulandari', 'whatsapp' => '081234567890',
            'service_id' => $this->bedCover->id, 'qty' => 1.5, 'delivery_type' => 'ambil_sendiri',
        ])->assertUnprocessable();
        $this->adminPost('/api/admin/orders', [
            'outlet_id' => $this->outlet->id, 'customer_name' => 'Sari Wulandari', 'whatsapp' => '081234567890',
            'service_id' => $this->reguler->id, 'qty' => 60, 'delivery_type' => 'ambil_sendiri',
        ])->assertUnprocessable();
    }

    // ---------- Pembayaran ----------

    public function test_pembayaran_parsial_menjadi_dp_lalu_lunas(): void
    {
        $order = $this->createOrder();
        $this->adminPost("/api/admin/orders/{$order['id']}/payments", ['amount' => 20000, 'method' => 'tunai'])
            ->assertCreated()
            ->assertJsonPath('order.paid_amount', 20000)
            ->assertJsonPath('order.remaining', 11500)
            ->assertJsonPath('order.payment_status', 'dp');
        $this->adminPost("/api/admin/orders/{$order['id']}/payments", ['amount' => 11500, 'method' => 'qris'])
            ->assertCreated()
            ->assertJsonPath('order.payment_status', 'lunas')
            ->assertJsonPath('order.remaining', 0);
    }

    public function test_pembayaran_melebihi_tagihan_422(): void
    {
        $order = $this->createOrder();
        $this->adminPost("/api/admin/orders/{$order['id']}/payments", ['amount' => 31501, 'method' => 'tunai'])
            ->assertUnprocessable();
        $this->adminPost("/api/admin/orders/{$order['id']}/payments", ['amount' => 20000, 'method' => 'tunai'])->assertCreated();
        $this->adminPost("/api/admin/orders/{$order['id']}/payments", ['amount' => 11501, 'method' => 'tunai'])
            ->assertUnprocessable();
        $this->assertSame(20000, Order::find($order['id'])->paidAmount());
    }

    // ---------- Poin ----------

    public function test_poin_order_selesai_floor_qty(): void
    {
        $order = $this->createOrder(['qty' => 4.5]);
        $this->advanceTo($order['id'], 'selesai');
        $customer = Customer::where('whatsapp', '6281234567890')->firstOrFail();
        $this->assertSame(4, $customer->points);
        $this->assertSame(4, Order::find($order['id'])->points_awarded);
        $this->assertDatabaseHas('point_ledger', ['customer_id' => $customer->id, 'delta' => 4, 'balance_after' => 4]);
    }

    public function test_poin_pcs_tidak_dapat_poin(): void
    {
        $order = $this->createOrder(['service_id' => $this->bedCover->id, 'qty' => 2, 'whatsapp' => '081200000031']);
        $this->advanceTo($order['id'], 'selesai');
        $this->assertSame(0, Customer::where('whatsapp', '6281200000031')->firstOrFail()->points);
    }

    public function test_poin_idempoten_advance_ulang_ditolak(): void
    {
        $order = $this->createOrder(['qty' => 4.5]);
        $this->advanceTo($order['id'], 'selesai');
        $this->adminPost("/api/admin/orders/{$order['id']}/advance", ['expected_stage' => 'selesai'])->assertUnprocessable();
        $customer = Customer::where('whatsapp', '6281234567890')->firstOrFail();
        $this->assertSame(4, $customer->points);
        $this->assertSame(1, $customer->pointLedger()->where('order_id', $order['id'])->count());
    }

    private function customerWithPoints(int $points, string $wa = '081234567890'): Customer
    {
        $order = $this->createOrder(['whatsapp' => $wa]);
        $customer = Customer::where('whatsapp', '6281234567890')->firstOrFail();
        $customer->update(['points' => $points]);

        return $customer;
    }

    public function test_redeem_sukses_diskon_min_redeem_kg_kali_referensi(): void
    {
        $this->customerWithPoints(52);
        $order = $this->createOrder(['qty' => 5]); // subtotal 35000
        $this->adminPost("/api/admin/orders/{$order['id']}/redeem-points")
            ->assertOk()
            ->assertJsonPath('order.discount', 14000) // min(2 x 7000, 35000)
            ->assertJsonPath('order.total', 21000)
            ->assertJsonPath('order.points_redeemed', 50)
            ->assertJsonPath('order.customer.points', 2);
    }

    public function test_redeem_poin_kurang_422(): void
    {
        $this->customerWithPoints(10);
        $order = $this->createOrder(['qty' => 5]);
        $this->adminPost("/api/admin/orders/{$order['id']}/redeem-points")->assertUnprocessable();
        $this->assertSame(10, Customer::where('whatsapp', '6281234567890')->firstOrFail()->points);
    }

    public function test_redeem_dua_kali_422(): void
    {
        $this->customerWithPoints(120);
        $order = $this->createOrder(['qty' => 5]);
        $this->adminPost("/api/admin/orders/{$order['id']}/redeem-points")->assertOk();
        $this->adminPost("/api/admin/orders/{$order['id']}/redeem-points")->assertUnprocessable();
        $this->assertSame(70, Customer::where('whatsapp', '6281234567890')->firstOrFail()->points);
    }

    public function test_redeem_membuat_total_di_bawah_dibayar_422(): void
    {
        $this->customerWithPoints(52);
        $order = $this->createOrder(['qty' => 5]); // total 35000
        $this->adminPost("/api/admin/orders/{$order['id']}/payments", ['amount' => 30000, 'method' => 'tunai'])->assertCreated();
        // Diskon 14000 -> total baru 21000 < 30000 yang sudah dibayar.
        $this->adminPost("/api/admin/orders/{$order['id']}/redeem-points")->assertUnprocessable();
        $this->assertSame(35000, Order::find($order['id'])->total);
    }

    public function test_adjust_poin_admin_dan_saldo_negatif_ditolak(): void
    {
        $customer = $this->customerWithPoints(10);
        $this->adminPost("/api/admin/customers/{$customer->id}/points", ['delta' => 5, 'reason' => 'Bonus promo'])
            ->assertOk()->assertJsonPath('customer.points', 15);
        $this->adminPost("/api/admin/customers/{$customer->id}/points", ['delta' => -20, 'reason' => 'Koreksi'])
            ->assertUnprocessable();
        $this->adminPost("/api/admin/customers/{$customer->id}/points", ['delta' => 0, 'reason' => 'Nol'])
            ->assertUnprocessable();
        $this->assertSame(15, $customer->fresh()->points);
    }

    public function test_cek_poin_publik_tersamar(): void
    {
        $this->customerWithPoints(52);
        $response = $this->getJson('/api/public/points?wa=081234567890')->assertOk()
            ->assertJsonPath('found', true)
            ->assertJsonPath('points', 52)
            ->assertJsonPath('can_redeem', true)
            ->assertJsonPath('redeem_points', 50);
        $this->assertStringNotContainsString('Wulandari', $response->json('masked_name'));
        $this->assertStringNotContainsString('6281234567890', json_encode($response->json()));

        $this->getJson('/api/public/points?wa=089999999999')->assertOk()
            ->assertJsonPath('found', false)->assertJsonPath('points', 0);
    }

    // ---------- Jemput ----------

    public function test_pickup_sukses_estimasi_dan_pesan_wa(): void
    {
        $response = $this->postJson('/api/public/pickup-requests', $this->pickupPayload())
            ->assertCreated()
            ->assertJsonPath('request.status', 'menunggu')
            ->assertJsonPath('estimate.subtotal', 28000)
            ->assertJsonPath('estimate.delivery_fee', 10000)
            ->assertJsonPath('estimate.total', 38000);
        $this->assertStringStartsWith('JM-', $response->json('request.code'));
        $this->assertStringStartsWith('https://wa.me/6281234567890?text=', $response->json('whatsapp_url'));
        $this->assertStringContainsString($response->json('request.code'), $response->json('whatsapp_message'));
    }

    public function test_kapasitas_slot_penuh_422(): void
    {
        for ($i = 1; $i <= 5; $i++) {
            $this->postJson('/api/public/pickup-requests', $this->pickupPayload([
                'whatsapp' => '08120000000'.$i,
            ]))->assertCreated();
        }
        $this->postJson('/api/public/pickup-requests', $this->pickupPayload([
            'whatsapp' => '081200000006',
        ]))->assertUnprocessable();

        $slots = $this->getJson('/api/public/pickup-slots?outlet_id='.$this->outlet->id.'&date='.CarbonImmutable::now('Asia/Jakarta')->addDay()->toDateString())
            ->assertOk()->json('slots');
        $slot9 = collect($slots)->firstWhere('start', '09:00');
        $this->assertSame(0, $slot9['remaining']);
        $this->assertFalse($slot9['available']);
    }

    public function test_slot_di_luar_jam_422(): void
    {
        $this->postJson('/api/public/pickup-requests', $this->pickupPayload(['slot_start' => '19:00']))->assertUnprocessable();
        $this->postJson('/api/public/pickup-requests', $this->pickupPayload(['slot_start' => '08:00']))->assertUnprocessable();
    }

    public function test_tanggal_lampau_422(): void
    {
        $yesterday = CarbonImmutable::now('Asia/Jakarta')->subDay()->toDateString();
        $this->postJson('/api/public/pickup-requests', $this->pickupPayload(['scheduled_date' => $yesterday]))->assertUnprocessable();
        $this->getJson('/api/public/pickup-slots?outlet_id='.$this->outlet->id.'&date='.$yesterday)->assertUnprocessable();
    }

    public function test_anti_spam_wa_keempat_422(): void
    {
        foreach (['07:00', '09:00', '11:00'] as $slot) {
            $this->postJson('/api/public/pickup-requests', $this->pickupPayload(['slot_start' => $slot]))->assertCreated();
        }
        $this->postJson('/api/public/pickup-requests', $this->pickupPayload(['slot_start' => '13:00']))->assertUnprocessable();
    }

    public function test_normalisasi_wa_dan_invalid_422(): void
    {
        $this->postJson('/api/public/pickup-requests', $this->pickupPayload(['whatsapp' => '+62 812-0000-0001']))->assertCreated();
        $this->assertDatabaseHas('pickup_requests', ['whatsapp' => '6281200000001']);
        $this->postJson('/api/public/pickup-requests', $this->pickupPayload(['whatsapp' => '123']))->assertUnprocessable();
        $this->adminPost('/api/admin/orders', [
            'outlet_id' => $this->outlet->id, 'customer_name' => 'Sari Wulandari', 'whatsapp' => 'abc',
            'service_id' => $this->reguler->id, 'qty' => 2, 'delivery_type' => 'ambil_sendiri',
        ])->assertUnprocessable();
    }

    public function test_status_pickup_berurutan_dan_batal(): void
    {
        $this->postJson('/api/public/pickup-requests', $this->pickupPayload())->assertCreated();
        $req = PickupRequest::firstOrFail();
        // Lompat menunggu -> kurir_berangkat ditolak.
        $this->adminPost("/api/admin/pickup-requests/{$req->id}/status", ['status' => 'kurir_berangkat'])->assertUnprocessable();
        $this->adminPost("/api/admin/pickup-requests/{$req->id}/status", ['status' => 'dikonfirmasi'])->assertOk()
            ->assertJsonPath('request.status', 'dikonfirmasi');
        $this->adminPost("/api/admin/pickup-requests/{$req->id}/status", ['status' => 'dibatalkan'])->assertOk();
        // Status akhir tidak bisa diubah lagi.
        $this->adminPost("/api/admin/pickup-requests/{$req->id}/status", ['status' => 'dikonfirmasi'])->assertUnprocessable();
    }

    public function test_konversi_jemput_menjadi_order_harga_ulang(): void
    {
        $this->postJson('/api/public/pickup-requests', $this->pickupPayload(['estimated_qty' => 4]))->assertCreated();
        $req = PickupRequest::firstOrFail();
        // Belum dikonfirmasi: konversi ditolak.
        $this->adminPost("/api/admin/pickup-requests/{$req->id}/convert", [])->assertUnprocessable();

        $this->adminPost("/api/admin/pickup-requests/{$req->id}/status", ['status' => 'dikonfirmasi'])->assertOk();
        $response = $this->adminPost("/api/admin/pickup-requests/{$req->id}/convert", ['qty' => 5])
            ->assertCreated()
            ->assertJsonPath('request.status', 'terkonversi')
            ->assertJsonPath('order.delivery_type', 'antar')
            ->assertJsonPath('order.subtotal', 35000)
            ->assertJsonPath('order.delivery_fee', 0) // 5 kg antar gratis
            ->assertJsonPath('order.total', 35000);
        $this->assertStringStartsWith('LK-', $response->json('order.code'));
        $this->assertSame($response->json('order.id'), $req->fresh()->order_id);
    }

    // ---------- Katalog, dashboard, laporan, settings, audit ----------

    public function test_katalog_is_open_now(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-12-14 10:00:00', 'Asia/Jakarta'));
        $response = $this->getJson('/api/public/catalog')->assertOk()
            ->assertJsonPath('settings.business_name', 'LaundryKu')
            ->assertJsonPath('settings.example_tracking_code', 'LK-CUCI8A2K');
        $this->assertTrue($response->json('outlets.0.is_open_now'));
        $this->assertSame(5, $response->json('outlets.0.slot_capacity'));

        $this->travelTo(CarbonImmutable::parse('2026-12-14 21:00:00', 'Asia/Jakarta'));
        // Cache katalog 60 detik: buat ulang aplikasi cache dengan bump manual
        // lewat update settings agar is_open_now dihitung ulang.
        $this->actingAs($this->admin, 'sanctum')->putJson('/api/admin/settings', ['business_name' => 'LaundryKu'])->assertOk();
        $this->assertFalse($this->getJson('/api/public/catalog')->json('outlets.0.is_open_now'));
    }

    public function test_dashboard_counts(): void
    {
        $a = $this->createOrder(['whatsapp' => '081200000041']);
        $b = $this->createOrder(['qty' => 2, 'whatsapp' => '081200000042']);
        $this->adminPost("/api/admin/orders/{$a['id']}/payments", ['amount' => 10000, 'method' => 'tunai'])->assertCreated();
        $this->advanceTo($b['id'], 'siap_diambil');
        $this->postJson('/api/public/pickup-requests', $this->pickupPayload())->assertCreated();

        $this->actingAs($this->admin, 'sanctum')->getJson('/api/admin/dashboard')->assertOk()
            ->assertJsonPath('totals.orders_today', 2)
            ->assertJsonPath('totals.revenue_today', 10000)
            ->assertJsonPath('totals.active_orders', 2)
            ->assertJsonPath('totals.ready_orders', 1)
            ->assertJsonPath('totals.pickup_pending', 1)
            ->assertJsonPath('by_stage.diterima', 1)
            ->assertJsonPath('by_stage.siap_diambil', 1)
            ->assertJsonPath('outlets.0.orders_today', 2)
            ->assertJsonPath('outlets.0.revenue_today', 10000);
    }

    public function test_laporan_per_outlet_angka_cocok(): void
    {
        $outlet2 = Outlet::create([
            'name' => 'Outlet Cabang Timur', 'address' => 'Jl. Contoh Timur No. 2', 'phone' => '6281234567893',
            'open_time' => '07:00', 'close_time' => '20:00', 'slot_capacity' => null, 'is_active' => true,
        ]);
        $a = $this->createOrder(['qty' => 4.5, 'whatsapp' => '081200000051']);
        $this->createOrder(['outlet_id' => $outlet2->id, 'qty' => 2, 'whatsapp' => '081200000052']);
        $this->adminPost("/api/admin/orders/{$a['id']}/payments", ['amount' => 31500, 'method' => 'transfer'])->assertCreated();

        $response = $this->actingAs($this->admin, 'sanctum')->getJson('/api/admin/reports?days=1')->assertOk()
            ->assertJsonPath('totals.orders', 2)
            ->assertJsonPath('totals.revenue', 31500);
        $this->assertEqualsWithDelta(6.5, $response->json('totals.kg'), 0.001);
        $day = $response->json('days.0');
        $this->assertSame(2, $day['orders']);
        $o1 = collect($day['outlets'])->firstWhere('outlet_id', $this->outlet->id);
        $o2 = collect($day['outlets'])->firstWhere('outlet_id', $outlet2->id);
        $this->assertSame(31500, $o1['revenue']);
        $this->assertSame(0, $o2['revenue']);
        $this->assertEqualsWithDelta(4.5, $o1['kg'], 0.001);
    }

    public function test_settings_update_tercermin_di_katalog_publik(): void
    {
        $this->getJson('/api/public/catalog')->assertJsonPath('settings.delivery_fee', 10000);
        $this->actingAs($this->admin, 'sanctum')->putJson('/api/admin/settings', [
            'business_name' => 'LaundryBaru', 'delivery_fee' => 5000, 'whatsapp' => '081299988877',
        ])->assertOk()
            ->assertJsonPath('settings.business_name', 'LaundryBaru')
            ->assertJsonPath('settings.whatsapp', '6281299988877');
        $this->getJson('/api/public/catalog')->assertOk()
            ->assertJsonPath('settings.business_name', 'LaundryBaru')
            ->assertJsonPath('settings.delivery_fee', 5000);
    }

    public function test_audit_log_tercatat_untuk_mutasi_admin(): void
    {
        $order = $this->createOrder();
        $this->adminPost("/api/admin/orders/{$order['id']}/payments", ['amount' => 10000, 'method' => 'tunai'])->assertCreated();
        $this->adminPost("/api/admin/orders/{$order['id']}/advance", ['expected_stage' => 'diterima'])->assertOk();
        $this->assertDatabaseHas('audit_logs', ['action' => 'order.create', 'entity_id' => $order['id'], 'actor' => 'admin@laundryku.test']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'order.payment', 'entity_id' => $order['id']]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'order.advance', 'entity_id' => $order['id']]);
        $this->assertGreaterThanOrEqual(3, AuditLog::count());
    }

    public function test_service_redeem_reference_tunggal_dan_delete_menonaktifkan(): void
    {
        $this->actingAs($this->admin, 'sanctum')->putJson("/api/admin/services/{$this->express->id}", [
            'name' => 'Kiloan Express', 'unit' => 'kg', 'price' => 12000, 'duration_days' => 1,
            'is_active' => true, 'is_redeem_reference' => true,
        ])->assertOk();
        $this->assertFalse($this->reguler->fresh()->is_redeem_reference);
        $this->assertTrue($this->express->fresh()->is_redeem_reference);

        $this->actingAs($this->admin, 'sanctum')->deleteJson("/api/admin/services/{$this->bedCover->id}")
            ->assertOk()->assertJsonPath('service.is_active', false);
        $names = collect($this->getJson('/api/public/catalog')->json('services'))->pluck('name');
        $this->assertNotContains('Bed Cover', $names);
    }

    public function test_orders_index_paginasi_dan_filter(): void
    {
        $this->createOrder(['whatsapp' => '081200000061']);
        $this->createOrder(['whatsapp' => '081200000062']);
        $response = $this->actingAs($this->admin, 'sanctum')->getJson('/api/admin/orders?per_page=1&page=1')->assertOk()
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('meta.last_page', 2)
            ->assertJsonPath('meta.per_page', 1);
        $this->assertCount(1, $response->json('data'));
        $this->actingAs($this->admin, 'sanctum')->getJson('/api/admin/orders?stage=diterima')
            ->assertJsonPath('meta.total', 2);
        $this->actingAs($this->admin, 'sanctum')->getJson('/api/admin/orders?stage=selesai')
            ->assertJsonPath('meta.total', 0);
    }
}
