<?php

namespace App\Services\Oday;

use App\Models\Currency;
use App\Models\Payment;
use App\Models\Project;
use Illuminate\Support\Facades\DB;

final class ProjectProfitService
{
    private const SCALE = 6;

    public function summarize(int $companyId, int $projectId, int $year): ?array
    {
        if (! Project::query()->where('company_id', $companyId)->whereKey($projectId)->exists()) {
            return null;
        }

        $projects = $this->groupedForCompany(
            $companyId, sprintf('%04d-01-01', $year), sprintf('%04d-12-31', $year), $projectId
        );
        $currencies = $projects[$projectId] ?? [];
        $codes = Currency::query()->whereIn('id', array_keys($currencies))->pluck('code', 'id');
        $rows = [];
        foreach ($currencies as $currencyId => $bucket) {
            $rows[] = [
                'currency_id' => $currencyId,
                'currency_code' => $codes[$currencyId] ?? 'UNKNOWN',
                'income' => self::format($bucket['income']),
                'expenses' => self::format($bucket['expenses']),
                'profit' => self::format(bcsub($bucket['income'], $bucket['expenses'], self::SCALE)),
            ];
        }

        return ['year' => $year, 'currencies' => $rows];
    }

    /**
     * Shared by the project card and office report. Sum the stored DECIMAL amounts (payments/expenses: 6 places,
     * legacy payment allocations: 4 places) without an intermediate float or per-row rounding. An explicitly
     * assigned payment belongs to that project; otherwise use invoice allocations
     * only (not the full payment once per invoice/project). Keep currencies apart.
     *
     * Recognized payment statuses and archive handling follow the existing office
     * report policy. Pending payments are included under that legacy policy.
     *
     * @return array<int, array<int, array{income: string, expenses: string}>>
     */
    public function groupedForCompany(int $companyId, string $start, string $end, ?int $projectId = null): array
    {
        $payments = DB::table('payments as p')
            ->where('p.company_id', $companyId)
            ->where('p.is_deleted', 0)
            ->whereNull('p.deleted_at')
            ->whereIn('p.status_id', [
                Payment::STATUS_PENDING,
                Payment::STATUS_COMPLETED,
                Payment::STATUS_PARTIALLY_REFUNDED,
                Payment::STATUS_REFUNDED,
            ])
            ->whereBetween('p.date', [$start, $end]);

        $direct = (clone $payments)
            ->whereNotNull('p.project_id')->where('p.project_id', '!=', 0)
            ->when($projectId !== null, fn ($q) => $q->where('p.project_id', $projectId))
            ->select('p.project_id', 'p.currency_id', DB::raw('SUM(p.amount - COALESCE(p.refunded, 0)) AS total'))
            ->groupBy('p.project_id', 'p.currency_id')->get();

        $linked = (clone $payments)
            ->where(fn ($q) => $q->whereNull('p.project_id')->orWhere('p.project_id', 0))
            ->join('paymentables as a', 'a.payment_id', '=', 'p.id')
            ->join('invoices as i', 'i.id', '=', 'a.paymentable_id')
            ->where('a.paymentable_type', 'invoices')
            ->whereNull('a.deleted_at')
            ->where('i.company_id', $companyId)
            ->where('i.is_deleted', 0)->whereNull('i.deleted_at')
            ->whereNotNull('i.project_id')->where('i.project_id', '!=', 0)
            ->when($projectId !== null, fn ($q) => $q->where('i.project_id', $projectId))
            ->select('i.project_id', 'p.currency_id', DB::raw('SUM(a.amount - COALESCE(a.refunded, 0)) AS total'))
            ->groupBy('i.project_id', 'p.currency_id')->get();

        $expenses = DB::table('expenses as e')
            ->where('e.company_id', $companyId)
            ->where('e.is_deleted', 0)->whereNull('e.deleted_at')
            ->whereNotNull('e.project_id')->where('e.project_id', '!=', 0)
            ->when($projectId !== null, fn ($q) => $q->where('e.project_id', $projectId))
            ->where(fn ($q) => $q->whereBetween('e.date', [$start, $end])
                ->orWhere(fn ($fallback) => $fallback->whereNull('e.date')->whereBetween('e.payment_date', [$start, $end])))
            ->select('e.project_id', 'e.currency_id', DB::raw('SUM(e.amount) AS total'))
            ->groupBy('e.project_id', 'e.currency_id')->get();

        $projects = [];
        foreach ([[$direct, 'income'], [$linked, 'income'], [$expenses, 'expenses']] as [$rows, $field]) {
            foreach ($rows as $row) {
                $pid = (int) $row->project_id;
                $cid = (int) ($row->currency_id ?? 0);
                $projects[$pid][$cid] ??= ['income' => '0', 'expenses' => '0'];
                $projects[$pid][$cid][$field] = bcadd($projects[$pid][$cid][$field], (string) $row->total, self::SCALE);
            }
        }

        return $projects;
    }

    // At least two decimal places; preserve all significant stored places (e.g. JOD).
    public static function format(string $amount): string
    {
        $value = bcadd($amount, '0', self::SCALE);
        [$whole, $fraction] = explode('.', $value, 2);

        return $whole.'.'.str_pad(rtrim($fraction, '0'), 2, '0');
    }
}
