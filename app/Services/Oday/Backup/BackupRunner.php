<?php

namespace App\Services\Oday\Backup;

use App\Models\OdayBackupRun;

interface BackupRunner
{
    /**
     * @param  array{type?: string, tier?: string, fingerprint?: string}|null  $smartPlan
     */
    public function run(int $companyId, string $type = OdayBackupRun::TYPE_MANUAL, ?array $smartPlan = null): OdayBackupRun;
}
