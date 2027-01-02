<?php

namespace Tests\Feature\Oday;

use App\Models\Expense;
use Illuminate\Support\Facades\Schema;
use Tests\MockAccountData;
use Tests\TestCase;

class ExpenseIdempotencyTest extends TestCase
{
    use MockAccountData;

    protected function setUp(): void
    {
        parent::setUp();
        $this->makeTestData();
    }

    public function test_retried_expense_create_with_same_key_does_not_duplicate(): void
    {
        if (! Schema::hasTable('oday_request_idempotency')) {
            $this->markTestSkipped('oday_request_idempotency is not migrated on this database.');
        }

        $headers = [
            'X-API-SECRET' => config('ninja.api_secret'),
            'X-API-TOKEN' => $this->token,
            'Idempotency-Key' => 'qa-expense-retry-1',
        ];
        $payload = [
            'amount' => 75.5,
            'date' => now()->toDateString(),
            'public_notes' => 'مصروف تكرار',
        ];

        $first = $this->withHeaders($headers)->postJson('/api/v1/expenses', $payload);
        $first->assertOk();
        $id = $first->json('data.id');

        $second = $this->withHeaders($headers)->postJson('/api/v1/expenses', $payload);
        $second->assertOk();
        $this->assertSame($id, $second->json('data.id'));
        $this->assertSame('true', $second->headers->get('Idempotent-Replay'));

        $this->assertSame(1, Expense::query()
            ->where('company_id', $this->company->id)
            ->where('public_notes', 'مصروف تكرار')
            ->count());
    }

    public function test_same_amount_without_shared_key_creates_a_new_expense(): void
    {
        $headers = [
            'X-API-SECRET' => config('ninja.api_secret'),
            'X-API-TOKEN' => $this->token,
        ];
        $payload = [
            'amount' => 40,
            'date' => now()->toDateString(),
            'public_notes' => 'مصروف مقصود',
        ];

        $this->withHeaders($headers + ['Idempotency-Key' => 'qa-expense-a'])->postJson('/api/v1/expenses', $payload)->assertOk();
        $this->withHeaders($headers + ['Idempotency-Key' => 'qa-expense-b'])->postJson('/api/v1/expenses', $payload)->assertOk();

        $this->assertSame(2, Expense::query()
            ->where('company_id', $this->company->id)
            ->where('public_notes', 'مصروف مقصود')
            ->count());
    }

    public function test_failed_validation_releases_key_and_changed_payload_conflicts_after_commit(): void
    {
        $headers = [
            'X-API-SECRET' => config('ninja.api_secret'),
            'X-API-TOKEN' => $this->token,
            'Idempotency-Key' => 'qa-expense-after-validation',
        ];
        $this->withHeaders($headers)->postJson('/api/v1/expenses', [
            'amount' => 'not-a-number', 'date' => now()->toDateString(),
        ])->assertStatus(422);
        $valid = ['amount' => '11.25', 'date' => now()->toDateString(), 'public_notes' => 'recovered validation'];
        $this->withHeaders($headers)->postJson('/api/v1/expenses', $valid)->assertOk();
        $this->withHeaders($headers)->postJson('/api/v1/expenses', array_replace($valid, ['amount' => '12.25']))
            ->assertStatus(409)->assertJsonPath('code', 'idempotency_conflict');
        $this->assertSame(1, Expense::query()->where('company_id', $this->company->id)
            ->where('public_notes', 'recovered validation')->count());
    }
}
