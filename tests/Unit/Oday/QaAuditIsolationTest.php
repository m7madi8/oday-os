<?php

namespace Tests\Unit\Oday;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Guards the isolated QA audit profile (phpunit.qa-isolated.xml).
 */
class QaAuditIsolationTest extends TestCase
{
    public function test_qa_audit_profile_blocks_dev_and_production_targets(): void
    {
        if (getenv('ODAY_QA_AUDIT') !== '1') {
            $this->markTestSkipped('ODAY_QA_AUDIT=1 required (phpunit.qa-isolated.xml).');
        }

        $connection = config('database.connections.db-ninja-03');
        $port = (string) ($connection['port'] ?? '');
        $database = (string) ($connection['database'] ?? '');
        $host = (string) ($connection['host'] ?? '');

        $this->assertContains($port, ['3309', '3307', '3308'], 'QA audit must use a disposable local MySQL port, not 3306.');
        $this->assertNotSame('3306', $port);
        $this->assertNotSame('ninja', $database);

        $appUrl = strtolower((string) config('app.url'));
        $this->assertStringNotContainsString('railway.app', $appUrl);
        $this->assertStringNotContainsString('vercel.app', $appUrl);

        if ($database !== ':memory:') {
            $this->assertNotSame('ninja', (string) DB::connection()->getDatabaseName());
        }
    }
}