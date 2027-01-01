<?php

namespace App\Providers;

use App\Models\Client;
use App\Models\Document;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\OdayCheque;
use App\Models\OdayEmployee;
use App\Models\OdayPayrollPayment;
use App\Models\Payment;
use App\Models\Project;
use App\Observers\CompanyBackupMutationObserver;
use App\Services\Oday\Backup\BackupEngine;
use App\Services\Oday\Backup\BackupRunner;
use App\Services\Oday\OdayDashboardTokenGuard;
use Illuminate\Support\ServiceProvider;

class OdayServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(BackupRunner::class, BackupEngine::class);
    }

    public function boot(): void
    {
        OdayDashboardTokenGuard::ensureProductionConfigured($this->app);

        // Backup and Google OAuth settings are validated when those features are used
        // (see App\Services\Oday\Backup\OdayBackupRequirements).

        $observer = CompanyBackupMutationObserver::class;
        Client::observe($observer);
        Project::observe($observer);
        Invoice::observe($observer);
        Payment::observe($observer);
        Expense::observe($observer);
        OdayCheque::observe($observer);
        OdayEmployee::observe($observer);
        OdayPayrollPayment::observe($observer);
        Document::observe($observer);
    }
}
