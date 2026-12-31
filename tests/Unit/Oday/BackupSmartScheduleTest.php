<?php

namespace Tests\Unit\Oday;

use App\Models\OdayBackupRun;
use App\Models\OdayBackupSetting;
use App\Services\Oday\Backup\BackupSmartSchedule;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class BackupSmartScheduleTest extends TestCase
{
    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function setting(array $overrides = []): OdayBackupSetting
    {
        config(['oday.backup.encryption_key' => 'test-key']);

        $model = new OdayBackupSetting();
        $model->forceFill(array_merge([
            'company_id' => 1,
            'smart_enabled' => true,
            'drive_enabled' => false,
            'local_enabled' => true,
            'time_of_day' => '03:00',
            'timezone' => 'UTC',
            'client_change_revision' => 0,
            'intraday_interval_hours' => 2,
            'frequency' => 'daily',
        ], $overrides));

        return $model;
    }

    public function test_intraday_skips_when_fingerprint_unchanged(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-03-15 10:00:00', 'UTC'));
        $schedule = app(BackupSmartSchedule::class);
        $fp = app(\App\Services\Oday\Backup\CompanyChangeFingerprint::class)->compute(1, 0);

        $plan = $schedule->nextRun($this->setting([
            'last_backup_fingerprint' => $fp,
            'last_intraday_backup_at' => Carbon::parse('2026-03-15 06:00:00', 'UTC'),
            'last_daily_backup_at' => Carbon::parse('2026-03-15 04:00:00', 'UTC'),
        ]));

        $this->assertNull($plan);
    }

    public function test_monthly_plan_on_first_of_month_after_time(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-04-01 04:00:00', 'UTC'));
        $plan = app(BackupSmartSchedule::class)->nextRun($this->setting([
            'last_monthly_backup_at' => Carbon::parse('2026-03-01 04:00:00', 'UTC'),
            'last_backup_fingerprint' => 'stale',
        ]));

        $this->assertSame(OdayBackupRun::TYPE_MONTHLY, $plan['type'] ?? null);
    }
}