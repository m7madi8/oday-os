<?php

namespace Tests\Unit\Oday;

use App\Models\OdayBackupRun;
use App\Models\OdayBackupSetting;
use App\Services\Oday\Backup\BackupTieredRetention;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\File;
use Tests\MockAccountData;
use Tests\TestCase;

class BackupRetentionLocalSafetyTest extends TestCase
{
    use DatabaseTransactions;
    use MockAccountData;

    protected function setUp(): void
    {
        parent::setUp();
        $this->makeTestData();
    }

    public function test_tiered_retention_does_not_delete_unrelated_local_files(): void
    {
        $dir = storage_path('app/qa-backup-retention-safe');
        File::ensureDirectoryExists($dir);
        $unrelated = $dir.DIRECTORY_SEPARATOR.'not-oday-backup.txt';
        File::put($unrelated, 'keep-me');

        OdayBackupSetting::query()->updateOrCreate(
            ['company_id' => $this->company->id],
            [
                'smart_enabled' => true,
                'local_enabled' => true,
                'local_mode' => 'desktop',
                'local_folder_path' => $dir,
                'retention_intraday_hours' => 48,
                'retention_daily_count' => 1,
                'retention_monthly_count' => 1,
            ]
        );

        $old = new OdayBackupRun();
        $old->company_id = $this->company->id;
        $old->seq = 1;
        $old->file_name = 'ODAY-Backup_0001_2026-01-01_120000_auto.zip.enc';
        $old->type = OdayBackupRun::TYPE_AUTO;
        $old->retention_tier = 'intraday';
        $old->status = OdayBackupRun::STATUS_SUCCESS;
        $old->local_status = 'success';
        $old->drive_status = 'skipped';
        $old->started_at = now()->subDays(10);
        $old->finished_at = now()->subDays(10);
        $old->save();
        File::put($dir.DIRECTORY_SEPARATOR.$old->file_name, 'old');

        $new = new OdayBackupRun();
        $new->company_id = $this->company->id;
        $new->seq = 2;
        $new->file_name = 'ODAY-Backup_0002_2026-01-02_120000_daily.zip.enc';
        $new->type = OdayBackupRun::TYPE_DAILY;
        $new->retention_tier = 'daily';
        $new->status = OdayBackupRun::STATUS_SUCCESS;
        $new->local_status = 'success';
        $new->drive_status = 'skipped';
        $new->started_at = now();
        $new->finished_at = now();
        $new->save();
        File::put($dir.DIRECTORY_SEPARATOR.$new->file_name, 'new');

        app(BackupTieredRetention::class)->apply($this->company->id, OdayBackupSetting::query()->where('company_id', $this->company->id)->firstOrFail());

        $this->assertFileExists($unrelated);
        $this->assertFileDoesNotExist($dir.DIRECTORY_SEPARATOR.$old->file_name);
        $this->assertFileExists($dir.DIRECTORY_SEPARATOR.$new->file_name);

        File::deleteDirectory($dir);
    }
}