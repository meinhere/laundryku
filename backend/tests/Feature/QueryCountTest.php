<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Mengunci jumlah query endpoint panas: lacak nota dan dashboard
 * harus tetap ramping (tanpa N+1) berapa pun data bertambah.
 */
class QueryCountTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DemoSeeder::class);
    }

    private function countQueries(callable $fn): int
    {
        DB::enableQueryLog();
        DB::flushQueryLog();
        $fn();
        $count = count(DB::getQueryLog());
        DB::disableQueryLog();

        return $count;
    }

    public function test_query_count_track_dan_dashboard(): void
    {
        $trackCount = $this->countQueries(function (): void {
            $this->getJson('/api/public/track/LK-CUCI8A2K')->assertOk();
        });

        $admin = User::where('email', 'admin@laundryku.test')->firstOrFail();
        $dashboardCount = $this->countQueries(function () use ($admin): void {
            $this->actingAs($admin, 'sanctum')->getJson('/api/admin/dashboard')->assertOk();
        });

        fwrite(STDERR, "\n[QueryCount] track={$trackCount} dashboard={$dashboardCount}\n");

        $this->assertLessThanOrEqual(8, $trackCount, "Track memakai {$trackCount} query");
        $this->assertLessThanOrEqual(20, $dashboardCount, "Dashboard memakai {$dashboardCount} query");
    }
}
