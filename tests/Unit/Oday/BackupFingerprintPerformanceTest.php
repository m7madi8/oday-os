<?php

namespace Tests\Unit\Oday;

use App\Services\Oday\Backup\CompanyChangeFingerprint;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\MockAccountData;
use Tests\TestCase;

class BackupFingerprintPerformanceTest extends TestCase
{
    use DatabaseTransactions;
    use MockAccountData;

    protected function setUp(): void
    {
        parent::setUp();
        $this->makeTestData();
    }

    public function test_change_fingerprint_completes_within_budget(): void
    {
        $start = memory_get_usage(true);
        $t0 = microtime(true);

        for ($i = 0; $i < 5; $i++) {
            $fp = app(CompanyChangeFingerprint::class)->compute($this->company->id, $i);
            $this->assertSame(64, strlen($fp));
        }

        $elapsedMs = (microtime(true) - $t0) * 1000;
        $deltaMb = (memory_get_usage(true) - $start) / 1024 / 1024;

        $this->assertLessThan(3000, $elapsedMs, 'Five fingerprint passes should finish < 3s on QA DB');
        $this->assertLessThan(32, $deltaMb, 'Fingerprint pass should not allocate > 32MiB working set growth');
    }
}