<?php

namespace App\Services\Oday\Backup;

use App\Models\OdayBackupRun;
use App\Models\OdayBackupSetting;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;
use Throwable;

final class BackupSchedulerService
{
    public function __construct(
        private BackupRunner $engine,
        private BackupSmartSchedule $smartSchedule,
    ) {}

    public function runDueBackups(): int
    {
        $count = 0;
        OdayBackupSetting::query()->chunkById(50, function ($settings) use (&$count) {
            foreach ($settings as $setting) {
                $plan = $this->resolvePlan($setting);
                if ($plan === null) {
                    continue;
                }

                try {
                    $this->engine->run((int) $setting->company_id, $plan['type'], $plan);
                    $setting->last_scheduled_at = now();
                    $setting->save();
                    $count++;
                } catch (Throwable $e) {
                    Log::warning('oday.backup.scheduled_failed', [
                        'company_id' => (int) $setting->company_id,
                        'message' => $e->getMessage(),
                    ]);
                }
            }
        });

        return $count;
    }

    public function isDue(OdayBackupSetting $setting): bool
    {
        return $this->resolvePlan($setting) !== null;
    }

    /**
     * @return array{type: string, tier: string, fingerprint: string}|null
     */
    private function resolvePlan(OdayBackupSetting $setting): ?array
    {
        if (BackupScheduleEligibility::scheduledSkipReason($setting) !== null) {
            return null;
        }

        if ($setting->smart_enabled) {
            return $this->smartSchedule->nextRun($setting);
        }

        if ($this->matchesScheduleWindow($setting)) {
            return [
                'type' => OdayBackupRun::TYPE_AUTO,
                'tier' => 'intraday',
                'fingerprint' => '',
            ];
        }

        return null;
    }

    public function matchesScheduleWindow(OdayBackupSetting $setting): bool
    {
        $tz = $setting->timezone ?: 'UTC';
        $now = Carbon::now($tz);
        [$hour, $minute] = array_pad(explode(':', (string) $setting->time_of_day), 2, '0');
        $scheduled = $now->copy()->setTime((int) $hour, (int) $minute, 0);

        if ($setting->frequency === 'weekly') {
            $weekday = (int) ($setting->weekday ?? 1);
            if ($now->dayOfWeekIso !== $weekday) {
                return false;
            }
        }

        if ($now->lt($scheduled)) {
            return false;
        }

        $last = $setting->last_scheduled_at?->timezone($tz);
        if ($last && $last->isSameDay($now) && $setting->frequency === 'daily') {
            return false;
        }
        if ($last && $last->greaterThanOrEqualTo($scheduled) && $setting->frequency === 'weekly') {
            return false;
        }

        return true;
    }
}
