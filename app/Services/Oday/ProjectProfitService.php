<?php

namespace App\Services\Oday;

use App\Models\Currency;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\Project;
final class ProjectProfitService
{
    /**
     * @return array{year: int, currencies: list<array<string, mixed>>}|null
     */
    public function summarize(int $companyId, int $projectId, int $year): ?array
    {
        $project = Project::query()
            ->where('company_id', $companyId)
            ->where('id', $projectId)
            ->first();
        if (! $project) {
            return null;
        }

        $invoiceIds = Invoice::query()
            ->where('company_id', $companyId)
            ->where('project_id', $projectId)
            ->where('is_deleted', 0)
            ->pluck('id')
            ->all();

        $directPayments = Payment::query()
            ->where('company_id', $companyId)
            ->where('is_deleted', 0)
            ->where('project_id', $projectId)
            ->whereIn('status_id', [
                Payment::STATUS_COMPLETED,
                Payment::STATUS_PARTIALLY_REFUNDED,
                Payment::STATUS_REFUNDED,
            ])
            ->whereYear('date', $year)
            ->get(['id', 'amount', 'refunded', 'currency_id']);

        $linkedPayments = collect();
        if ($invoiceIds !== []) {
            $linkedPayments = Payment::query()
                ->where('company_id', $companyId)
                ->where('is_deleted', 0)
                ->whereNull('project_id')
                ->whereIn('status_id', [
                    Payment::STATUS_COMPLETED,
                    Payment::STATUS_PARTIALLY_REFUNDED,
                    Payment::STATUS_REFUNDED,
                ])
                ->whereYear('date', $year)
                ->whereHas('paymentables', function ($paymentable) use ($invoiceIds) {
                    $paymentable->where('paymentable_type', 'invoices')
                        ->whereIn('paymentable_id', $invoiceIds);
                })
                ->with(['paymentables' => function ($paymentable) use ($invoiceIds) {
                    $paymentable->where('paymentable_type', 'invoices')
                        ->whereIn('paymentable_id', $invoiceIds);
                }])
                ->get(['id', 'amount', 'refunded', 'currency_id']);
        }

        $expenses = Expense::query()
            ->where('company_id', $companyId)
            ->where('is_deleted', 0)
            ->where('project_id', $projectId)
            ->whereYear('date', $year)
            ->get(['id', 'amount', 'currency_id', 'invoice_currency_id']);

        $buckets = [];
        foreach ($directPayments as $payment) {
            $currencyId = (int) ($payment->currency_id ?: 0);
            $buckets[$currencyId] ??= $this->emptyBucket($currencyId);
            $income = bcsub($this->decimal($payment->amount), $this->decimal($payment->refunded), 2);
            $buckets[$currencyId]['income'] = bcadd($buckets[$currencyId]['income'], $income, 2);
        }
        foreach ($linkedPayments as $payment) {
            $currencyId = (int) ($payment->currency_id ?: 0);
            $buckets[$currencyId] ??= $this->emptyBucket($currencyId);
            $allocated = '0.00';
            foreach ($payment->paymentables as $paymentable) {
                $allocated = bcadd(
                    $allocated,
                    bcsub($this->decimal($paymentable->amount), $this->decimal($paymentable->refunded), 2),
                    2
                );
            }
            $buckets[$currencyId]['income'] = bcadd($buckets[$currencyId]['income'], $allocated, 2);
        }
        foreach ($expenses as $expense) {
            $currencyId = (int) ($expense->currency_id ?: $expense->invoice_currency_id ?: 0);
            $buckets[$currencyId] ??= $this->emptyBucket($currencyId);
            $buckets[$currencyId]['expenses'] = bcadd($buckets[$currencyId]['expenses'], $this->decimal($expense->amount), 2);
        }

        if ($buckets === []) {
            return ['year' => $year, 'currencies' => []];
        }

        $rows = [];
        foreach ($buckets as $bucket) {
            $bucket['profit'] = bcsub($bucket['income'], $bucket['expenses'], 2);
            $rows[] = $bucket;
        }

        return ['year' => $year, 'currencies' => $rows];
    }

    /**
     * @return array{currency_id: int, currency_code: string, income: string, expenses: string, profit: string}
     */
    private function emptyBucket(int $currencyId): array
    {
        $code = '';
        if ($currencyId > 0) {
            $code = (string) (Currency::query()->where('id', $currencyId)->value('code') ?: '');
        }

        return [
            'currency_id' => $currencyId,
            'currency_code' => $code !== '' ? $code : 'UNKNOWN',
            'income' => '0.00',
            'expenses' => '0.00',
            'profit' => '0.00',
        ];
    }

    private function decimal(mixed $value): string
    {
        if ($value === null || $value === '') {
            return '0.00';
        }

        return number_format((float) $value, 2, '.', '');
    }
}
