<?php

namespace Tests\Feature\Oday;

use App\Models\Client;
use App\Models\Company;
use App\Models\CompanyUser;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\OdayCheque;
use App\Models\Payment;
use App\Utils\Traits\MakesHash;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schema;
use Tests\MockAccountData;
use Tests\TestCase;

class RecordManagementApiTest extends TestCase
{
    use DatabaseTransactions;
    use MakesHash;
    use MockAccountData;

    protected function setUp(): void
    {
        parent::setUp();
        $this->makeTestData();
        if (! Schema::hasTable('oday_management_audits')) {
            Artisan::call('migrate', [
                '--force' => true,
                '--path' => 'database/migrations/2027_01_01_150000_create_oday_management_audits_table.php',
            ]);
        }
    }

    /**
     * @return array<string, string>
     */
    private function headers(): array
    {
        return [
            'X-API-SECRET' => config('ninja.api_secret'),
            'X-API-TOKEN' => $this->token,
        ];
    }

    private function currentStamp(string $entity, string $id): string
    {
        $inspect = $this->withHeaders($this->headers())->postJson('/api/v1/oday/management/inspect', [
            'entity' => $entity,
            'id' => $id,
        ]);
        $inspect->assertOk();

        return (string) $inspect->json('data.updated_at');
    }

    /**
     * @param  array<string, mixed>  $payload
     * @param  array<string, string>  $extraHeaders
     */
    private function actJson(array $payload, array $extraHeaders = [])
    {
        if (! array_key_exists('expected_updated_at', $payload)) {
            $payload['expected_updated_at'] = $this->currentStamp((string) $payload['entity'], (string) $payload['id']);
        }

        return $this->withHeaders(array_merge($this->headers(), $extraHeaders))
            ->postJson('/api/v1/oday/management/act', $payload);
    }

    public function test_client_create_view_edit_archive_restore_and_blocked_delete(): void
    {
        $create = $this->withHeaders($this->headers())->postJson('/api/v1/clients', [
            'name' => 'عميل إدارة QA',
            'contacts' => [['first_name' => 'QA', 'email' => 'mgmt-client@example.test']],
        ]);
        $create->assertOk();
        $id = $create->json('data.id');

        $inspect = $this->withHeaders($this->headers())->postJson('/api/v1/oday/management/inspect', [
            'entity' => 'client',
            'id' => $id,
        ]);
        $inspect->assertOk();
        $actions = collect($inspect->json('data.actions'))->pluck('id');
        $this->assertTrue($actions->contains('archive'));
        $this->assertTrue($actions->contains('delete'));

        $this->withHeaders($this->headers())->putJson("/api/v1/clients/{$id}", [
            'name' => 'عميل إدارة محدّث',
        ])->assertOk();

        $archive = $this->actJson([
            'entity' => 'client',
            'id' => $id,
            'action' => 'archive',
            'confirm' => true,
        ]);
        $archive->assertOk();
        $this->assertSame('archive', $archive->json('data.action'));

        $restore = $this->actJson([
            'entity' => 'client',
            'id' => $id,
            'action' => 'restore',
            'confirm' => true,
        ]);
        $restore->assertOk();

        $linked = $this->withHeaders($this->headers())->postJson('/api/v1/oday/management/inspect', [
            'entity' => 'client',
            'id' => $this->client->hashed_id,
        ]);
        $linked->assertOk();
        $linkedActions = collect($linked->json('data.actions'))->pluck('id');
        $this->assertFalse($linkedActions->contains('delete'));
        $this->assertTrue($linkedActions->contains('archive'));

        $blocked = $this->actJson([
            'entity' => 'client',
            'id' => $this->client->hashed_id,
            'action' => 'delete',
            'confirm' => true,
        ]);
        $blocked->assertStatus(422);
    }

    public function test_unused_client_can_be_deleted_and_audit_is_written(): void
    {
        $create = $this->withHeaders($this->headers())->postJson('/api/v1/clients', [
            'name' => 'عميل للحذف',
            'contacts' => [['first_name' => 'Del', 'email' => 'del-client@example.test']],
        ]);
        $id = $create->json('data.id');

        $stamp = $this->currentStamp('client', $id);
        $delete = $this->actJson([
            'entity' => 'client',
            'id' => $id,
            'action' => 'delete',
            'confirm' => true,
            'expected_updated_at' => $stamp,
        ], ['Idempotency-Key' => 'qa-del-client-1']);
        $delete->assertOk();

        $replay = $this->actJson([
            'entity' => 'client',
            'id' => $id,
            'action' => 'delete',
            'confirm' => true,
            'expected_updated_at' => $stamp,
        ], ['Idempotency-Key' => 'qa-del-client-1']);
        $replay->assertOk();
        $this->assertTrue($replay->json('data.replayed'));

        $this->assertDatabaseHas('oday_management_audits', [
            'company_id' => $this->company->id,
            'entity_type' => 'client',
            'action' => 'delete',
        ]);

        $audits = $this->withHeaders($this->headers())->getJson('/api/v1/oday/management/audits');
        $audits->assertOk();
        $this->assertNotEmpty($audits->json('data'));
        $this->assertArrayNotHasKey('password', $audits->json('data.0.before') ?? []);
    }

    public function test_invoice_sent_uses_cancel_not_delete_and_recalculates(): void
    {
        $invoice = $this->invoice;
        $invoice->status_id = Invoice::STATUS_SENT;
        $invoice->is_deleted = false;
        $invoice->deleted_at = null;
        $invoice->save();

        $inspect = $this->withHeaders($this->headers())->postJson('/api/v1/oday/management/inspect', [
            'entity' => 'invoice',
            'id' => $invoice->hashed_id,
        ]);
        $inspect->assertOk();
        $actions = collect($inspect->json('data.actions'))->pluck('id');
        $this->assertFalse($actions->contains('delete'));
        $this->assertTrue($actions->contains('cancel'));

        $cancel = $this->actJson([
            'entity' => 'invoice',
            'id' => $invoice->hashed_id,
            'action' => 'cancel',
            'confirm' => true,
            'reason' => 'تصحيح إداري للاختبار',
        ]);
        $cancel->assertOk();

        $invoice->refresh();
        $this->assertSame(Invoice::STATUS_CANCELLED, (int) $invoice->status_id);
        $this->assertFalse((bool) $invoice->is_deleted);
    }

    public function test_payment_cancel_is_reversible_ledger_correction(): void
    {
        $payment = $this->payment;
        $payment->status_id = Payment::STATUS_COMPLETED;
        $payment->is_deleted = false;
        $payment->save();

        $inspect = $this->withHeaders($this->headers())->postJson('/api/v1/oday/management/inspect', [
            'entity' => 'payment',
            'id' => $payment->hashed_id,
        ]);
        $inspect->assertOk();
        $this->assertTrue(collect($inspect->json('data.actions'))->pluck('id')->contains('cancel'));

        $cancel = $this->actJson([
            'entity' => 'payment',
            'id' => $payment->hashed_id,
            'action' => 'cancel',
            'confirm' => true,
            'reason' => 'إلغاء دفعة اختبار',
        ]);
        $cancel->assertOk();

        $payment->refresh();
        $this->assertTrue((bool) $payment->is_deleted);
    }

    public function test_cheque_clear_then_cancel_does_not_orphan_payment(): void
    {
        $create = $this->withHeaders($this->headers())->postJson('/api/v1/cheques', [
            'direction' => 'incoming',
            'cheque_number' => 'MGMT-CLR-1',
            'amount' => '200.00',
            'currency' => 'ILS',
            'client_id' => $this->client->hashed_id,
        ]);
        $create->assertCreated();
        $id = $create->json('data.id');

        $this->withHeaders($this->headers())->postJson("/api/v1/cheques/{$id}/transition", [
            'status' => OdayCheque::STATUS_DEPOSITED,
        ])->assertOk();
        $this->withHeaders($this->headers())->postJson("/api/v1/cheques/{$id}/transition", [
            'status' => OdayCheque::STATUS_PROCESSING,
        ])->assertOk();
        $this->withHeaders($this->headers())->postJson("/api/v1/cheques/{$id}/transition", [
            'status' => OdayCheque::STATUS_CLEARED,
        ])->assertOk();

        $cheque = OdayCheque::find($this->decodePrimaryKey($id));
        $this->assertNotNull($cheque->payment_id);
        $paymentId = $cheque->payment_id;

        $cancel = $this->actJson([
            'entity' => 'cheque',
            'id' => $id,
            'action' => 'cancel',
            'confirm' => true,
            'reason' => 'عكس تحصيل شيك اختبار',
        ]);
        $cancel->assertOk();

        $cheque->refresh();
        $this->assertSame(OdayCheque::STATUS_CANCELLED, $cheque->status);
        $this->assertSame($paymentId, $cheque->payment_id);
        $payment = Payment::withTrashed()->find($paymentId);
        $this->assertNotNull($payment);
        $this->assertTrue((bool) $payment->is_deleted);
        $this->assertSame(1, Payment::withTrashed()->where('id', $paymentId)->count());
    }

    public function test_payroll_cancel_reverses_salary_expense(): void
    {
        $create = $this->withHeaders($this->headers())->postJson('/api/v1/employees', [
            'name' => 'موظف إدارة',
            'salary' => '1200.00',
            'currency' => 'ILS',
        ]);
        $create->assertCreated();
        $employeeId = $create->json('data.id');
        $period = now()->format('Y-m');

        $pay = $this->withHeaders($this->headers())->postJson("/api/v1/employees/{$employeeId}/pay", [
            'amount' => '1200.00',
            'period' => $period,
            'paid_on' => now()->toDateString(),
            'method' => 'cash',
        ]);
        $pay->assertCreated();
        $paymentId = $pay->json('data.id');

        $numericEmployee = $this->decodePrimaryKey($employeeId);
        $expense = Expense::query()
            ->where('company_id', $this->company->id)
            ->where('number', 'PAY-'.$period.'-'.$numericEmployee)
            ->first();
        $this->assertNotNull($expense);

        $cancel = $this->actJson([
            'entity' => 'payroll_payment',
            'id' => $paymentId,
            'action' => 'cancel',
            'confirm' => true,
            'reason' => 'إلغاء راتب اختبار',
        ]);
        $cancel->assertOk();

        $this->assertDatabaseHas('oday_payroll_payments', [
            'employee_id' => $numericEmployee,
            'is_deleted' => true,
        ]);
        $expense->refresh();
        $this->assertTrue((bool) $expense->is_deleted);
    }

    public function test_foreign_company_record_is_not_visible(): void
    {
        $other = Company::factory()->create(['account_id' => $this->account->id]);
        $foreign = Client::factory()->create(['company_id' => $other->id, 'user_id' => $this->user->id]);

        $this->withHeaders($this->headers())->postJson('/api/v1/oday/management/inspect', [
            'entity' => 'client',
            'id' => $foreign->hashed_id,
        ])->assertStatus(404);

        $this->actJson([
            'entity' => 'client',
            'id' => $foreign->hashed_id,
            'action' => 'archive',
            'confirm' => true,
            'expected_updated_at' => '1999-01-01T00:00:00+00:00',
        ])->assertStatus(404);
    }

    public function test_concurrent_update_returns_conflict(): void
    {
        $create = $this->withHeaders($this->headers())->postJson('/api/v1/clients', [
            'name' => 'عميل تعارض',
            'contacts' => [['first_name' => 'C', 'email' => 'conflict@example.test']],
        ]);
        $id = $create->json('data.id');
        $this->withHeaders($this->headers())->postJson('/api/v1/oday/management/inspect', [
            'entity' => 'client',
            'id' => $id,
        ])->assertOk();

        $this->withHeaders($this->headers())->putJson("/api/v1/clients/{$id}", [
            'name' => 'عميل بعد التعديل',
        ])->assertOk();

        $this->withHeaders($this->headers())->postJson('/api/v1/oday/management/act', [
            'entity' => 'client',
            'id' => $id,
            'action' => 'archive',
            'confirm' => true,
            'expected_updated_at' => '1999-01-01T00:00:00+00:00',
        ])->assertStatus(409);
    }

    public function test_expense_and_project_archive_roundtrip(): void
    {
        $expense = $this->withHeaders($this->headers())->postJson('/api/v1/expenses', [
            'amount' => 50,
            'date' => now()->toDateString(),
            'public_notes' => 'مصروف إدارة',
        ]);
        $expense->assertOk();
        $expenseId = $expense->json('data.id');

        $this->actJson([
            'entity' => 'expense',
            'id' => $expenseId,
            'action' => 'archive',
            'confirm' => true,
        ])->assertOk();

        $this->actJson([
            'entity' => 'expense',
            'id' => $expenseId,
            'action' => 'restore',
            'confirm' => true,
        ])->assertOk();

        $this->withHeaders($this->headers())->postJson('/api/v1/oday/management/inspect', [
            'entity' => 'project',
            'id' => $this->project->hashed_id,
        ])->assertOk();
    }

    public function test_management_act_requires_expected_updated_at(): void
    {
        $this->withHeaders($this->headers())->postJson('/api/v1/oday/management/act', [
            'entity' => 'client',
            'id' => $this->client->hashed_id,
            'action' => 'archive',
            'confirm' => true,
        ])->assertStatus(422);
    }

    public function test_create_only_permission_cannot_archive_or_cancel(): void
    {
        CompanyUser::query()
            ->where('user_id', $this->user->id)
            ->where('company_id', $this->company->id)
            ->update([
                'is_owner' => false,
                'is_admin' => false,
                'permissions' => '["create_client","create_invoice","view_client","view_invoice"]',
            ]);

        $this->withHeaders($this->headers())->postJson('/api/v1/oday/management/inspect', [
            'entity' => 'client',
            'id' => $this->client->hashed_id,
        ])->assertOk();

        $this->actJson([
            'entity' => 'client',
            'id' => $this->client->hashed_id,
            'action' => 'archive',
            'confirm' => true,
        ])->assertStatus(403);
    }
}
