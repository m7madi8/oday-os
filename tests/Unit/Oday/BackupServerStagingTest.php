<?php

namespace Tests\Unit\Oday;

use App\Models\OdayBackupRun;
use App\Models\OdayBackupSetting;
use App\Services\Oday\Backup\BackupServerStagingPolicy;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\File;
use Tests\MockAccountData;
use Tests\TestCase;

class BackupServerStagingTest extends TestCase
{
    use DatabaseTransactions;
    use MockAccountData;

    protected function setUp(): void
    {
        parent::setUp();
        $this->makeTestData();
        config([
            'oday.backup.server_staging_max_pending' => 1,
            'oday.backup.windows_primary_history' => true,
        ]);
    }

    public function test_server_copy_removed_after_local_sync_on_desktop_mode(): void
    {
        $artifactDir = storage_path('app/oday/backups/'.$this->company->id);
        File::ensureDirectoryExists($artifactDir);
        $path = $artifactDir.'/ODAY-Backup_test.zip.enc';
        File::put($path, 'cipher');

        $settings = OdayBackupSetting::query()->updateOrCreate(
            ['company_id' => $this->company->id],
            ['smart_enabled' => true, 'local_enabled' => true, 'local_mode' => 'desktop', 'drive_enabled' => false]
        );

        $run = new OdayBackupRun();
        $run->company_id = $this->company->id;
        $run->seq = 9;
        $run->file_name = 'ODAY-Backup_test.zip.enc';
        $run->type = OdayBackupRun::TYPE_AUTO;
        $run->status = OdayBackupRun::STATUS_SUCCESS;
        $run->local_status = 'success';
        $run->storage_path = $path;
        $run->checksum_sha256 = hash('sha256', 'cipher');
        $run->save();

        app(BackupServerStagingPolicy::class)->afterLocalSynced($settings, $run);

        $this->assertFileDoesNotExist($path);
        $this->assertNull($run->fresh()->storage_path);
    }

    public function test_staging_cap_records_missed_daily_recovery_point(): void
    {
        $settings = OdayBackupSetting::query()->updateOrCreate(
            ['company_id' => $this->company->id],
            ['smart_enabled' => true, 'local_enabled' => true, 'local_mode' => 'desktop']
        );

        foreach ([1, 2] as $seq) {
            $artifactDir = storage_path('app/oday/backups/'.$this->company->id);
            File::ensureDirectoryExists($artifactDir);
            $name = "ODAY-Backup_000{$seq}_daily.zip.enc";
            $path = $artifactDir.'/'.$name;
            File::put($path, "blob{$seq}");

            $run = new OdayBackupRun();
            $run->company_id = $this->company->id;
            $run->seq = $seq;
            $run->file_name = $name;
            $run->type = OdayBackupRun::TYPE_DAILY;
            $run->retention_tier = 'daily';
            $run->status = OdayBackupRun::STATUS_SUCCESS;
            $run->local_status = 'pending_sync';
            $run->storage_path = $path;
            $run->save();
        }

        app(BackupServerStagingPolicy::class)->afterBackupRun($settings, $run);

        $settings->refresh();
        $missed = is_array($settings->missed_recovery_points) ? $settings->missed_recovery_points : [];
        $this->assertNotEmpty($missed);
        $this->assertSame('missed_offline', OdayBackupRun::query()->where('seq', 1)->value('local_status'));
    }
}