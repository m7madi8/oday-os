<?php

namespace App\Services\Oday\Backup;

use App\Models\OdayBackupRun;
use App\Models\OdayBackupSetting;
use Illuminate\Support\Carbon;

/**
 * Tracks recovery points that never reached the approved Windows folder (PC off / server staging cap).
 */
final class BackupMissedRecoveryTracker
{
    /**
     * @return list<array<string, mixed>>
     */
    public function list(int $companyId): array
    {
        $settings = OdayBackupSetting::query()->where('company_id', $companyId)->first();
        if (! $settings || ! is_array($settings->missed_recovery_points)) {
            return [];
        }

        return array_values($settings->missed_recovery_points);
    }

    public function record(OdayBackupSetting $settings, OdayBackupRun $run, string $reason): void
    {
        $points = is_array($settings->missed_recovery_points) ? $settings->missed_recovery_points : [];
        $points[] = [
            'run_id' => $run->id,
            'seq' => $run->seq,
            'file_name' => $run->file_name,
            'tier' => $run->retention_tier ?: $run->type,
            'reason' => $reason,
            'missed_at' => Carbon::now()->toIso8601String(),
        ];
        $settings->missed_recovery_points = array_slice($points, -120);
        $settings->save();
    }

    public function markRecovered(int $companyId, int $runId): void
    {
        $settings = OdayBackupSetting::query()->where('company_id', $companyId)->first();
        if (! $settings || ! is_array($settings->missed_recovery_points)) {
            return;
        }

        $updated = [];
        foreach ($settings->missed_recovery_points as $point) {
            if (! is_array($point)) {
                continue;
            }
            if ((int) ($point['run_id'] ?? 0) === $runId && ! isset($point['recovered_at'])) {
                $point['recovered_at'] = Carbon::now()->toIso8601String();
            }
            $updated[] = $point;
        }

        $settings->missed_recovery_points = $updated;
        $settings->save();
    }
}