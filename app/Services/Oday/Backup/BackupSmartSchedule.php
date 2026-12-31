<?php

namespace App\Services\Oday\Backup;

use App\Models\OdayBackupRun;
use App\Models\OdayBackupSetting;
use Illuminate\Support\Carbon;

/**
 * Smart backup windows: intraday (2h + change), daily recovery point, monthly archive.
 */
final class BackupSmartSchedule
{
    public function __construct(private CompanyChangeFingerprint $fingerprints) {}

    /**
     * @return array{type: string, tier: string, fingerprint: string}|null
     */
    public function nextRun(OdayBackupSetting $setting): ?array
    {
        if (! $setting->smart_enabled) {
            return null;
        }

        if (BackupScheduleEligibility::scheduledSkipReason($setting) !== null) {
            return null;
        }

        $companyId = (int) $setting->company_id;
        $fingerprint = $this->fingerprints->compute($companyId, (int) $setting->client_change_revision);
        $tz = $setting->timezone ?: 'UTC';
        $now = Carbon::now($tz);

        if ($this->shouldRunMonthly($setting, $now)) {
            return [
                'type' => OdayBackupRun::TYPE_MONTHLY,
                'tier' => 'monthly',
                'fingerprint' => $fingerprint,
            ];
        }

        if ($this->shouldRunDaily($setting, $now)) {
            return [
                'type' => OdayBackupRun::TYPE_DAILY,
                'tier' => 'daily',
                'fingerprint' => $fingerprint,
            ];
        }

        if ($this->shouldRunIntraday($setting, $now, $fingerprint)) {
            return [
                'type' => OdayBackupRun::TYPE_AUTO,
                'tier' => 'intraday',
                'fingerprint' => $fingerprint,
            ];
        }

        return null;
    }

    private function shouldRunIntraday(OdayBackupSetting $setting, Carbon $now, string $fingerprint): bool
    {
        if ($fingerprint === (string) $setting->last_backup_fingerprint) {
            return false;
        }

        $hours = max(1, (int) ($setting->intraday_interval_hours ?: 2));
        $last = $setting->last_intraday_backup_at?->timezone($setting->timezone ?: 'UTC');
        if ($last && $last->diffInHours($now) < $hours) {
            return false;
        }

        return true;
    }

    private function shouldRunDaily(OdayBackupSetting $setting, Carbon $now): bool
    {
        [$hour, $minute] = array_pad(explode(':', (string) $setting->time_of_day), 2, '0');
        $scheduled = $now->copy()->setTime((int) $hour, (int) $minute, 0);
        if ($now->lt($scheduled)) {
            return false;
        }

        $last = $setting->last_daily_backup_at?->timezone($setting->timezone ?: 'UTC');

        return ! $last || ! $last->isSameDay($now);
    }

    private function shouldRunMonthly(OdayBackupSetting $setting, Carbon $now): bool
    {
        if ($now->day !== 1) {
            return false;
        }

        [$hour, $minute] = array_pad(explode(':', (string) $setting->time_of_day), 2, '0');
        $scheduled = $now->copy()->setTime((int) $hour, (int) $minute, 0);
        if ($now->lt($scheduled)) {
            return false;
        }

        $last = $setting->last_monthly_backup_at?->timezone($setting->timezone ?: 'UTC');

        return ! $last || $last->month !== $now->month || $last->year !== $now->year;
    }
}