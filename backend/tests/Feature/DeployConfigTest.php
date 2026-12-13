<?php

namespace Tests\Feature;

use Tests\TestCase;

/**
 * Menjaga konsistensi kit deploy (Render + Neon + Vercel) dengan kode.
 *
 * Regresi yang dijaga: render.yaml menyuntikkan DATABASE_URL (format Neon),
 * jadi koneksi pgsql WAJIB membacanya. Bila config hanya membaca DB_URL,
 * deploy pertama gagal migrasi karena host jatuh ke 127.0.0.1.
 */
class DeployConfigTest extends TestCase
{
    public function test_pgsql_membaca_database_url_neon(): void
    {
        $config = $this->loadDatabaseConfig([
            'DATABASE_URL' => 'postgresql://user:pass@ep-contoh.ap-southeast-1.aws.neon.tech/laundryku?sslmode=require',
            'DB_URL' => '',
        ]);

        $this->assertSame(
            'postgresql://user:pass@ep-contoh.ap-southeast-1.aws.neon.tech/laundryku?sslmode=require',
            $config['connections']['pgsql']['url']
        );
    }

    public function test_pgsql_jatuh_ke_db_url_bila_database_url_kosong(): void
    {
        $config = $this->loadDatabaseConfig([
            'DATABASE_URL' => '',
            'DB_URL' => 'postgresql://user:pass@localhost:5432/laundryku',
        ]);

        $this->assertSame(
            'postgresql://user:pass@localhost:5432/laundryku',
            $config['connections']['pgsql']['url']
        );
    }

    public function test_render_yaml_dan_vercel_json_konsisten(): void
    {
        $render = file_get_contents(base_path('../render.yaml'));
        $vercel = json_decode(file_get_contents(base_path('../frontend/vercel.json')), true);

        $this->assertStringContainsString('name: laundryku-api', $render);
        $this->assertStringContainsString('healthCheckPath: /up', $render);
        $this->assertStringContainsString('key: DATABASE_URL', $render);
        $this->assertStringContainsString('key: DB_CONNECTION', $render);

        $destinations = array_column($vercel['rewrites'] ?? [], 'destination');
        $this->assertContains('https://laundryku-api-bvox.onrender.com/api/:path*', $destinations);
    }

    public function test_entrypoint_menjalankan_migrasi_dan_seed_bersyarat(): void
    {
        $entrypoint = file_get_contents(base_path('docker/entrypoint.sh'));

        $this->assertStringContainsString('php artisan migrate --force', $entrypoint);
        $this->assertStringContainsString('laundryku:seed-demo-if-empty', $entrypoint);
        $this->assertStringContainsString('SEED_DEMO', $entrypoint);
    }

    /**
     * Muat ulang config/database.php dengan env tertentu tanpa menyentuh
     * env proses test yang sedang berjalan.
     */
    private function loadDatabaseConfig(array $env): array
    {
        $previous = [];
        foreach ($env as $key => $value) {
            $previous[$key] = $_ENV[$key] ?? null;
            $_ENV[$key] = $value;
            $_SERVER[$key] = $value;
            putenv("{$key}={$value}");
        }

        try {
            return require base_path('config/database.php');
        } finally {
            foreach ($previous as $key => $value) {
                if ($value === null) {
                    unset($_ENV[$key], $_SERVER[$key]);
                    putenv($key);
                } else {
                    $_ENV[$key] = $value;
                    $_SERVER[$key] = $value;
                    putenv("{$key}={$value}");
                }
            }
        }
    }
}
