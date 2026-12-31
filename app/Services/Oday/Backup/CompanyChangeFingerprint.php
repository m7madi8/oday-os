<?php

namespace App\Services\Oday\Backup;

use App\Models\Client;
use App\Models\Document;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\OdayCheque;
use App\Models\OdayEmployee;
use App\Models\Payment;
use App\Models\Project;
use App\Services\OdayDashboardStore;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Central company data change marker for smart backup (Web / Desktop / Mobile).
 */
final class CompanyChangeFingerprint
{
    public function __construct(private OdayDashboardStore $dashboardStore) {}

    public function compute(int $companyId, int $clientRevision = 0): string
    {
        $parts = [
            'rev:'.$clientRevision,
            'clients:'.$this->maxUpdatedAt(Client::query()->where('company_id', $companyId)),
            'projects:'.$this->maxUpdatedAt(Project::query()->where('company_id', $companyId)),
            'invoices:'.$this->maxUpdatedAt(Invoice::query()->where('company_id', $companyId)),
            'payments:'.$this->maxUpdatedAt(Payment::query()->where('company_id', $companyId)),
            'expenses:'.$this->maxUpdatedAt(Expense::query()->where('company_id', $companyId)),
            'cheques:'.$this->maxUpdatedAt(OdayCheque::query()->where('company_id', $companyId)),
            'employees:'.$this->maxUpdatedAt(OdayEmployee::query()->where('company_id', $companyId)),
            'documents:'.$this->maxUpdatedAt(Document::query()->withTrashed()->where('company_id', $companyId))
                .':'.(int) Document::query()->withTrashed()->where('company_id', $companyId)->count(),
            'dashboard:'.$this->dashboardRevision($companyId),
        ];

        return hash('sha256', implode('|', $parts));
    }

    public function bumpClientRevision(int $companyId): int
    {
        $key = "oday:backup:client_rev:{$companyId}";
        $next = (int) Cache::increment($key);

        return $next > 0 ? $next : 1;
    }

    public function rememberObserved(int $companyId, string $fingerprint): void
    {
        Cache::put("oday:backup:fp:{$companyId}", $fingerprint, now()->addDays(7));
    }

    public function observed(int $companyId): ?string
    {
        $cached = Cache::get("oday:backup:fp:{$companyId}");

        return is_string($cached) && strlen($cached) === 64 ? $cached : null;
    }

    private function maxUpdatedAt($query): string
    {
        $value = $query->max('updated_at');

        return $value ? (string) $value : '0';
    }

    private function dashboardRevision(int $companyId): string
    {
        $items = $this->dashboardStore->allForCompany($companyId);
        $latest = '0';
        foreach ($items as $row) {
            if (! is_array($row)) {
                continue;
            }
            $stamp = (string) ($row['updated_at'] ?? $row['updatedAt'] ?? '');
            if ($stamp > $latest) {
                $latest = $stamp;
            }
        }

        return $latest;
    }
}