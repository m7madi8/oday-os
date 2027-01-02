<?php

namespace Tests\Feature\Oday;

use App\Services\Oday\DeadDebtLedger;
use App\Services\OdayDashboardStore;
use Tests\MockAccountData;
use Tests\TestCase;

class DeadDebtConcurrencyTest extends TestCase
{
    use MockAccountData;

    protected function setUp(): void
    {
        parent::setUp();
        config(['oday.dashboard.driver' => 'mysql']);
        $this->makeTestData();
    }

    public function test_independent_creates_are_both_preserved(): void
    {
        $ledger = app(DeadDebtLedger::class);
        $companyId = (int) $this->company->id;

        $ledger->create($companyId, [
            'id' => 'debt-a',
            'client_name' => 'عميل أ',
            'amount' => 100,
            'debt_year' => '2020',
            'notes' => '',
        ]);
        $rows = $ledger->create($companyId, [
            'id' => 'debt-b',
            'client_name' => 'عميل ب',
            'amount' => 250,
            'debt_year' => '2021',
            'notes' => '',
        ]);

        $ids = array_column($rows, 'id');
        $this->assertContains('debt-a', $ids);
        $this->assertContains('debt-b', $ids);
    }

    public function test_stale_update_does_not_overwrite_newer_record(): void
    {
        $ledger = app(DeadDebtLedger::class);
        $companyId = (int) $this->company->id;
        $ledger->create($companyId, [
            'id' => 'debt-a',
            'client_name' => 'عميل أ',
            'amount' => 100,
            'debt_year' => '2020',
            'notes' => 'أول',
        ]);
        $ledger->update($companyId, 'debt-a', [
            'client_name' => 'عميل أ',
            'amount' => 150,
            'debt_year' => '2020',
            'notes' => 'محدّث',
        ], 1);

        try {
            $ledger->update($companyId, 'debt-a', [
                'client_name' => 'عميل أ',
                'amount' => 999,
                'debt_year' => '2020',
                'notes' => 'قديم',
            ], 1);
            $this->fail('Expected a conflict for the stale revision.');
        } catch (\App\Services\Oday\DeadDebtConflictException $e) {
            $this->assertSame(2, $e->serverRevision);
        }

        $stored = app(OdayDashboardStore::class)->getForCompany($companyId, 'dead-debts-v1');
        $this->assertStringContainsString('150', (string) ($stored['value'] ?? ''));
        $this->assertStringNotContainsString('999', (string) ($stored['value'] ?? ''));
    }

    public function test_whole_list_put_is_rejected(): void
    {
        $headers = [
            'X-API-SECRET' => config('ninja.api_secret'),
            'X-API-TOKEN' => $this->token,
        ];

        $this->withHeaders($headers)
            ->putJson('/api/oday/mobile/items/dead-debts-v1', [
                'value' => '[]',
                'expected_updated_at' => 0,
            ])
            ->assertStatus(409)
            ->assertJsonPath('code', 'use_record_api');
    }
}
