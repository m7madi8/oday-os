<?php

namespace App\Services\Oday\Backup;

use App\Models\OdayBackupRun;
use App\Models\OdayBackupSetting;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Log;

/**
 * Deletes only ODAY-managed backup artifacts (server path, approved local folder, Drive pattern).
 */
final class BackupTieredRetention
{
    public function __construct(private BackupGoogleDriveService $drive) {}

    public function apply(int $companyId, OdayBackupSetting $settings): void
    {
        $runs = OdayBackupRun::query()
            ->where('company_id', $companyId)
            ->whereIn('status', [OdayBackupRun::STATUS_SUCCESS, OdayBackupRun::STATUS_PARTIAL])
            ->orderByDesc('seq')
            ->get();

        if ($runs->isEmpty()) {
            return;
        }

        $intradayHours = max(24, (int) ($settings->retention_intraday_hours ?: 48));
        $dailyKeep = max(1, (int) ($settings->retention_daily_count ?: 30));
        $monthlyKeep = max(1, (int) ($settings->retention_monthly_count ?: 12));

        $keep = [];
        $intradayCutoff = now()->subHours($intradayHours);

        $intraday = $runs->filter(fn ($r) => in_array($r->retention_tier ?? $r->type, ['intraday', OdayBackupRun::TYPE_AUTO], true));
        foreach ($intraday as $run) {
            if ($run->started_at && $run->started_at->gte($intradayCutoff)) {
                $keep[$run->file_name] = true;
            }
        }

        foreach ($runs->filter(fn ($r) => ($r->retention_tier ?? '') === 'daily' || $r->type === OdayBackupRun::TYPE_DAILY)->take($dailyKeep) as $run) {
            $keep[$run->file_name] = true;
        }

        foreach ($runs->filter(fn ($r) => ($r->retention_tier ?? '') === 'monthly' || $r->type === OdayBackupRun::TYPE_MONTHLY)->take($monthlyKeep) as $run) {
            $keep[$run->file_name] = true;
        }

        $newest = $runs->first();
        if ($newest) {
            $keep[$newest->file_name] = true;
        }

        foreach ($runs as $run) {
            if (isset($keep[$run->file_name])) {
                $this->dropServerHistoricalIfWindowsPrimary($settings, $run);

                continue;
            }
            $this->dropServerArtifact($run);
            $this->dropLocalArtifact($settings, $run);
        }

        if ($settings->drive_enabled) {
            $this->drive->deleteDriveFilesByPattern($companyId, array_keys($keep));
        }
    }

    private function dropServerHistoricalIfWindowsPrimary(OdayBackupSetting $settings, OdayBackupRun $run): void
    {
        if (! $settings->smart_enabled || ! $settings->local_enabled) {
            return;
        }
        if (($settings->local_mode ?? 'web') !== 'desktop' && ! config('oday.backup.windows_primary_history', true)) {
            return;
        }
        if ($run->local_status === 'success') {
            $this->dropServerArtifact($run);

            return;
        }
        if ($run->drive_status === 'success' && $run->local_status !== 'pending_sync') {
            $this->dropServerArtifact($run);
        }
    }

    private function dropServerArtifact(OdayBackupRun $run): void
    {
        $path = $run->storage_path;
        if (! is_string($path) || ! str_contains($path, 'oday/backups')) {
            return;
        }
        if (File::exists($path)) {
            try {
                File::delete($path);
            } catch (\Throwable $e) {
                Log::warning('oday.backup.server_delete_failed', ['message' => $e->getMessage()]);
            }
        }
        if ($run->storage_path) {
            $run->storage_path = null;
            $run->save();
        }
    }

    private function dropLocalArtifact(OdayBackupSetting $settings, OdayBackupRun $run): void
    {
        if ($run->local_status !== 'success' || ! $settings->local_folder_path) {
            return;
        }
        $name = $run->file_name;
        if (! str_starts_with($name, 'ODAY-Backup_')) {
            return;
        }
        $localFile = rtrim((string) $settings->local_folder_path, DIRECTORY_SEPARATOR).DIRECTORY_SEPARATOR.$name;
        if (File::exists($localFile)) {
            try {
                File::delete($localFile);
            } catch (\Throwable $e) {
                Log::warning('oday.backup.local_delete_failed', ['message' => $e->getMessage()]);
            }
        }
    }
}