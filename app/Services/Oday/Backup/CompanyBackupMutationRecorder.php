<?php

namespace App\Services\Oday\Backup;

use App\Models\OdayBackupSetting;
use Illuminate\Database\Eloquent\Model;

/**
 * Records server-side data mutations so smart backup does not rely on dashboard notify alone.
 */
final class CompanyBackupMutationRecorder
{
    public function __construct(private CompanyChangeFingerprint $fingerprints) {}

    public function touch(int $companyId): void
    {
        if ($companyId < 1) {
            return;
        }

        $settings = OdayBackupSetting::query()->firstOrCreate(
            ['company_id' => $companyId],
            ['timezone' => config('app.timezone', 'UTC'), 'smart_enabled' => (bool) config('oday.backup.smart_enabled_default', true)]
        );

        // Atomic increment on the existing durable company row. The cache was
        // process-local/resettable and concurrent saves could lose increments.
        $settings->increment('client_change_revision');
        $settings->refresh();
        $settings->change_fingerprint = $this->fingerprints->compute($companyId, (int) $settings->client_change_revision);
        $settings->save();
    }

    public function touchModel(Model $model): void
    {
        $companyId = (int) ($model->getAttribute('company_id') ?? 0);
        if ($companyId > 0) {
            $this->touch($companyId);
        }
    }
}