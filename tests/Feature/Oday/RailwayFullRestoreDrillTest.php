<?php

namespace Tests\Feature\Oday;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Real mysqldump restore into isolated MySQL — not archive decrypt.
 * Requires local operator artifacts under storage/exports/railway-backups/.
 */
class RailwayFullRestoreDrillTest extends TestCase
{
    public function test_production_sql_restores_with_integrity_checks(): void
    {
        if (getenv('ODAY_RAILWAY_DRILL') !== '1') {
            $this->markTestSkipped('Set ODAY_RAILWAY_DRILL=1 to run full MySQL restore drill');
        }

        $port = (string) (getenv('ODAY_RAILWAY_DRILL_PORT') ?: '3308');
        $db = (string) (getenv('ODAY_RAILWAY_DRILL_DB') ?: 'railway_dr_recovery');
        $rootPath = base_path('storage/exports/railway-backups/production-20261231.sql');
        $this->assertFileExists($rootPath);

        $expectedSha = '8332c5db8a7d67cb837859aebb71fda06f87c01a0e9835da869a8fb553f96770';
        $this->assertSame($expectedSha, hash_file('sha256', $rootPath));

        config([
            'database.connections.dr_drill' => [
                'driver' => 'mysql',
                'host' => '127.0.0.1',
                'port' => $port,
                'database' => $db,
                'username' => 'root',
                'password' => getenv('ODAY_RAILWAY_DRILL_ROOT_PASSWORD') ?: 'drill_root_local_only',
                'charset' => 'utf8mb4',
                'collation' => 'utf8mb4_unicode_ci',
                'prefix' => '',
                'strict' => false,
            ],
        ]);

        $conn = DB::connection('dr_drill');
        $tables = (int) $conn->selectOne('SELECT COUNT(*) AS c FROM information_schema.tables WHERE table_schema = ?', [$db])->c;
        $this->assertGreaterThanOrEqual(90, $tables);

        $migrations = (int) $conn->table('migrations')->count();
        $this->assertGreaterThanOrEqual(320, $migrations);

        foreach (['invoices', 'payments', 'documents', 'migrations'] as $table) {
            $status = $conn->selectOne('CHECK TABLE `'.$table.'`')->Msg_text ?? '';
            $this->assertSame('OK', $status);
        }

        $companies = (int) $conn->table('companies')->count();
        $this->assertGreaterThanOrEqual(1, $companies);

        $invoiceSum = (string) ($conn->table('invoices')->sum('amount') ?? '0');
        $paymentSum = (string) ($conn->table('payments')->sum('amount') ?? '0');
        $this->assertSame(0, bccomp($invoiceSum, '0', 6));
        $this->assertSame(0, bccomp($paymentSum, '0', 6));

        $keyPath = base_path('storage/exports/railway-backups/storage-20261231.tar.gz');
        $this->assertFileExists($keyPath);
        $this->assertSame(
            'fd0d66fdd089a530d956cf7828c4096ee3d92336db14f74865facc358788342c',
            hash_file('sha256', $keyPath)
        );
    }
}