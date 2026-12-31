<?php

namespace Tests\Unit\Oday;

use App\Models\Client;
use App\Models\OdayBackupSetting;
use App\Services\Oday\Backup\CompanyChangeFingerprint;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\MockAccountData;
use Tests\TestCase;

class BackupMutationRecorderTest extends TestCase
{
    use DatabaseTransactions;
    use MockAccountData;

    protected function setUp(): void
    {
        parent::setUp();
        $this->makeTestData();
    }

    public function test_client_delete_bumps_server_side_change_revision(): void
    {
        $client = Client::factory()->create(['company_id' => $this->company->id]);
        $settings = OdayBackupSetting::query()->firstOrCreate(['company_id' => $this->company->id]);
        $settings->client_change_revision = 0;
        $settings->save();

        $before = app(CompanyChangeFingerprint::class)->compute($this->company->id, 0);
        $client->delete();

        $settings->refresh();
        $this->assertGreaterThan(0, (int) $settings->client_change_revision);
        $after = app(CompanyChangeFingerprint::class)->compute($this->company->id, (int) $settings->client_change_revision);
        $this->assertNotSame($before, $after);
    }
}