<?php

namespace App\Observers;

use App\Services\Oday\Backup\CompanyBackupMutationRecorder;
use Illuminate\Database\Eloquent\Model;

final class CompanyBackupMutationObserver
{
    public function created(Model $model): void
    {
        $this->recorder()->touchModel($model);
    }

    public function updated(Model $model): void
    {
        $this->recorder()->touchModel($model);
    }

    public function deleted(Model $model): void
    {
        $this->recorder()->touchModel($model);
    }

    public function restored(Model $model): void
    {
        $this->recorder()->touchModel($model);
    }

    public function forceDeleted(Model $model): void
    {
        $this->recorder()->touchModel($model);
    }

    private function recorder(): CompanyBackupMutationRecorder
    {
        return app(CompanyBackupMutationRecorder::class);
    }
}