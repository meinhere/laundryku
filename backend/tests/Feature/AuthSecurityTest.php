<?php

namespace Tests\Feature;

use App\Models\Outlet;
use App\Models\Service;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AuthSecurityTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private Outlet $outlet;

    private Service $reguler;

    protected function setUp(): void
    {
        parent::setUp();
        $this->admin = User::create(['name' => 'Admin', 'email' => 'admin@laundryku.test', 'password' => Hash::make('laundryku-demo-123')]);
        $this->outlet = Outlet::create([
            'name' => 'Outlet Pusat', 'address' => 'Jl. Contoh No. 1', 'phone' => '6281234567890',
            'open_time' => '07:00', 'close_time' => '20:00', 'slot_capacity' => null, 'is_active' => true,
        ]);
        $this->reguler = Service::create(['name' => 'Kiloan Reguler', 'unit' => 'kg', 'price' => 7000, 'duration_days' => 2, 'is_active' => true, 'is_redeem_reference' => true]);
    }

    private function loginToken(): string
    {
        $response = $this->postJson('/api/admin/login', ['email' => 'admin@laundryku.test', 'password' => 'laundryku-demo-123']);
        $response->assertOk();
        foreach ($response->headers->getCookies() as $cookie) {
            if ($cookie->getName() === 'laundryku_token') {
                return $cookie->getValue();
            }
        }
        $this->fail('Cookie laundryku_token tidak ditemukan pada respons login.');
    }

    public function test_login_sukses_cookie_httponly(): void
    {
        $response = $this->postJson('/api/admin/login', ['email' => 'admin@laundryku.test', 'password' => 'laundryku-demo-123'])
            ->assertOk()
            ->assertJsonPath('user.email', 'admin@laundryku.test');

        $cookie = collect($response->headers->getCookies())->firstWhere(fn ($c) => $c->getName() === 'laundryku_token');
        $this->assertNotNull($cookie);
        $this->assertTrue($cookie->isHttpOnly());
        $this->assertSame('/api', $cookie->getPath());
        $this->assertSame('lax', strtolower((string) $cookie->getSameSite()));

        // Token tidak bocor ke body JSON.
        $this->assertStringNotContainsString($cookie->getValue(), $response->getContent());
    }

    public function test_login_salah_401_generik(): void
    {
        $this->postJson('/api/admin/login', ['email' => 'admin@laundryku.test', 'password' => 'salah'])
            ->assertUnauthorized()->assertJsonPath('message', 'Email atau kata sandi salah.');
        $this->postJson('/api/admin/login', ['email' => 'tidakada@laundryku.test', 'password' => 'salah'])
            ->assertUnauthorized()->assertJsonPath('message', 'Email atau kata sandi salah.');
    }

    public function test_lockout_lima_kegagalan_429(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/admin/login', ['email' => 'admin@laundryku.test', 'password' => 'salah'])->assertUnauthorized();
        }
        // Percobaan ke-6 ditolak 429 walau kata sandi benar.
        $this->postJson('/api/admin/login', ['email' => 'admin@laundryku.test', 'password' => 'laundryku-demo-123'])
            ->assertStatus(429);
    }

    public function test_hash_dummy_dihitung_di_luar_kondisi(): void
    {
        // Test struktural: Hash::check harus dievaluasi sebelum kondisi
        // `! $user`, agar bcrypt tidak ter-short-circuit untuk email tak terdaftar.
        $source = file_get_contents(app_path('Http/Controllers/Api/AuthController.php'));
        $hashPos = strpos($source, 'Hash::check');
        $condPos = strpos($source, 'if (! $user');
        $this->assertNotFalse($hashPos);
        $this->assertNotFalse($condPos);
        $this->assertLessThan($condPos, $hashPos, 'Hash::check harus dihitung sebelum kondisi ! $user.');
    }

    public function test_mutasi_tanpa_x_requested_with_via_cookie_403(): void
    {
        $token = $this->loginToken();
        $payload = [
            'outlet_id' => $this->outlet->id, 'customer_name' => 'Sari Wulandari', 'whatsapp' => '081234567890',
            'service_id' => $this->reguler->id, 'qty' => 2, 'delivery_type' => 'ambil_sendiri',
        ];

        $this->withCredentials()->withUnencryptedCookies(['laundryku_token' => $token])
            ->postJson('/api/admin/orders', $payload)
            ->assertForbidden();

        $this->withCredentials()->withUnencryptedCookies(['laundryku_token' => $token])
            ->withHeaders(['X-Requested-With' => 'XMLHttpRequest'])
            ->postJson('/api/admin/orders', $payload)
            ->assertCreated();
    }

    public function test_logout_lalu_token_lama_401(): void
    {
        $token = $this->loginToken();
        $this->withCredentials()->withUnencryptedCookies(['laundryku_token' => $token])
            ->getJson('/api/admin/me')->assertOk();

        $this->withCredentials()->withUnencryptedCookies(['laundryku_token' => $token])
            ->withHeaders(['X-Requested-With' => 'XMLHttpRequest'])
            ->postJson('/api/admin/logout')->assertOk();

        $this->assertSame(0, $this->admin->tokens()->count());
        // Aplikasi test memakai satu instance untuk banyak request; guard
        // meng-cache user. Di produksi tiap request aplikasi baru, jadi
        // lupakan guard untuk mensimulasikan request berikutnya.
        auth()->forgetGuards();
        $this->withCredentials()->withUnencryptedCookies(['laundryku_token' => $token])
            ->getJson('/api/admin/me')->assertUnauthorized();
    }

    public function test_tamu_admin_401_json(): void
    {
        $this->getJson('/api/admin/dashboard')->assertUnauthorized();
        $this->get('/api/admin/dashboard')->assertUnauthorized();
    }

    public function test_validasi_bahasa_indonesia(): void
    {
        $response = $this->postJson('/api/public/pickup-requests', [])->assertUnprocessable();
        $this->assertStringContainsString('wajib diisi', json_encode($response->json('errors')));
    }
}
