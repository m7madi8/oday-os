<?php

namespace App\Services\Oday\Backup;

use App\Models\OdayBackupRun;
use App\Models\OdayBackupSetting;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;

/**
 * Keeps historical archives on the approved Windows path; server holds only bounded staging for desktop sync.
 */
final class BackupServerStagingPolicy
{
    public function __construct(private BackupMissedRecoveryTracker $missed) {}

    public function afterBackupRun(OdayBackupSetting $settings, OdayBackupRun $run): void
    {
        if (! $settings->smart_enabled) {
            return;
        }

        if ($this->keepHistoricalOnWindowsOnly($settings)) {
            if ($run->local_status === 'success' && ! $settings->drive_enabled) {
                $this->purgeServerCopy($run);
            } elseif ($run->drive_status === 'success' && $run->local_status !== 'pending_sync') {
                $this->purgeServerCopy($run);
            }
        }

        $this->enforcePendingCap((int) $settings->company_id, $settings);
        $this->purgeExpiredServerStaging((int) $settings->company_id);
    }

    public function afterLocalSynced(OdayBackupSetting $settings, OdayBackupRun $run): void
    {
        $this->missed->markRecovered((int) $settings->company_id, (int) $run->id);
        if ($settings->smart_enabled && $this->keepHistoricalOnWindowsOnly($settings)) {
            $this->purgeServerCopy($run);
        }
    }

    public function purgeServerCopy(OdayBackupRun $run): void
    {
        $path = $run->storage_path;
        if (! is_string($path) || ! str_contains($path, 'oday/backups')) {
            return;
        }
        if (File::exists($path)) {
            try {
                File::delete($path);
            } catch (\Throwable $e) {
                Log::warning('oday.backup.server_staging_delete_failed', ['message' => $e->getMessage()]);
            }
        }
        if ($run->storage_path) {
            $run->storage_path = null;
            $run->save();
        }
    }

    private function keepHistoricalOnWindowsOnly(OdayBackupSetting $settings): bool
    {
        if (! $settings->local_enabled) {
            return false;
        }

        return ($settings->local_mode ?? 'web') === 'desktop' || (bool) config('oday.backup.windows_primary_history', true);
    }

    private function enforcePendingCap(int $companyId, OdayBackupSetting $settings): void
    {
        if (! $this->keepHistoricalOnWindowsOnly($settings)) {
            return;
        }

        $cap = max(1, (int) config('oday.backup.server_staging_max_pending', 3));
        $pending = OdayBackupRun::query()
            ->where('company_id', $companyId)
            ->where('local_status', 'pending_sync')
            ->whereNotNull('storage_path')
            ->orderByDesc('seq')
            ->get();

        if ($pending->count() <= $cap) {
            return;
        }

        foreach ($pending->slice($cap) as $run) {
            $tier = (string) ($run->retention_tier ?: $run->type);
            if (in_array($tier, ['daily', 'monthly', OdayBackupRun::TYPE_DAILY, OdayBackupRun::TYPE_MONTHLY], true)) {
                $this->missed->record($settings, $run, 'desktop_offline_staging_cap');
            }
            $run->local_status = 'missed_offline';
            $run->local_error = 'لم تُنزَّل إلى الجهاز قبل انتهاء مهلة الخادم المؤقتة';
            $run->save();
            $this->purgeServerCopy($run);
        }
    }

    private function purgeExpiredServerStaging(int $companyId): void
    {
        $hours = max(1, (int) config('oday.backup.server_staging_ttl_hours', 6));
        $cutoff = now()->subHours($hours);

        OdayBackupRun::query()
            ->where('company_id', $companyId)
            ->whereIn('local_status', ['pending_sync', 'missed_offline'])
            ->where('created_at', '<', $cutoff)
            ->whereNotNull('storage_path')
            ->orderBy('seq')
            ->each(function (OdayBackupRun $run) use ($companyId): void {
                $settings = OdayBackupSetting::query()->where('company_id', $companyId)->first();
                if ($settings && $run->local_status === 'pending_sync') {
                    $tier = (string) ($run->retention_tier ?: $run->type);
                    if (in_array($tier, ['daily', 'monthly', OdayBackupRun::TYPE_DAILY, OdayBackupRun::TYPE_MONTHLY], true)) {
                        $this->missed->record($settings, $run, 'server_staging_ttl_expired');
                    }
                    $run->local_status = 'missed_offline';
                    $run->local_error = 'انتهت مهلة التخزين المؤقت على الخادم';
                    $run->save();
                }
                $this->purgeServerCopy($run);
            });
    }
}