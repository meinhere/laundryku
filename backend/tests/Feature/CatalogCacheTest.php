<?php

namespace Tests\Feature;

use App\Models\Outlet;
use App\Models\Service;
use App\Services\CatalogCache;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Katalog publik membawa ETag dan Cache-Control agar browser bisa
 * revalidasi murah (304), dan ETag berubah saat isi katalog berubah.
 */
class CatalogCacheTest extends TestCase
{
    use RefreshDatabase;

    private Service $reguler;

    protected function setUp(): void
    {
        parent::setUp();
        Outlet::create([
            'name' => 'Outlet Pusat', 'address' => 'Jl. Contoh No. 1', 'phone' => '6281234567890',
            'open_time' => '07:00', 'close_time' => '20:00', 'slot_capacity' => null, 'is_active' => true,
        ]);
        $this->reguler = Service::create([
            'name' => 'Kiloan Reguler', 'unit' => 'kg', 'price' => 7000,
            'duration_days' => 2, 'is_active' => true, 'is_redeem_reference' => true,
        ]);
    }

    public function test_catalog_has_etag_and_cache_control(): void
    {
        $res = $this->getJson('/api/public/catalog')->assertOk();

        $this->assertNotEmpty($res->headers->get('ETag'));
        $this->assertStringContainsString('max-age=30', $res->headers->get('Cache-Control'));
        $res->assertJsonPath('services.0.price', 7000);
    }

    public function test_catalog_revalidates_with_304(): void
    {
        $etag = $this->getJson('/api/public/catalog')->assertOk()->headers->get('ETag');

        $this->withHeaders(['If-None-Match' => $etag])
            ->getJson('/api/public/catalog')
            ->assertStatus(304);
    }

    public function test_catalog_etag_changes_after_price_update(): void
    {
        $etagBefore = $this->getJson('/api/public/catalog')->assertOk()->headers->get('ETag');

        $this->reguler->update(['price' => 8000]);
        app(CatalogCache::class)->bump();

        $res = $this->getJson('/api/public/catalog')->assertOk();
        $this->assertNotSame($etagBefore, $res->headers->get('ETag'));
        $res->assertJsonPath('services.0.price', 8000);
    }
}
