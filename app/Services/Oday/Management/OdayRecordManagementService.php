<?php

namespace App\Services\Oday\Management;

use App\Models\BankIntegration;
use App\Models\BankTransaction;
use App\Models\Client;
use App\Models\Document;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\OdayCheque;
use App\Models\OdayEmployee;
use App\Models\OdayManagementAudit;
use App\Models\OdayPayrollPayment;
use App\Models\Payment;
use App\Models\Project;
use App\Models\User;
use App\Repositories\BankIntegrationRepository;
use App\Repositories\ClientRepository;
use App\Repositories\DocumentRepository;
use App\Repositories\ExpenseRepository;
use App\Repositories\InvoiceRepository;
use App\Repositories\PaymentRepository;
use App\Repositories\ProjectRepository;
use App\Services\Oday\Cheque\OdayChequeService;
use App\Services\Oday\Payroll\OdayPayrollService;
use App\Utils\Traits\MakesHash;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;
use Symfony\Component\HttpKernel\Exception\HttpException;

class OdayRecordManagementService
{
    use MakesHash;

    private const SENSITIVE_KEYS = [
        'password', 'token', 'api_secret', 'api_key', 'secret', 'google_2fa_secret',
        'oauth_user_token', 'oauth_user_refresh_token', 'remember_token', 'confirmation_code',
        'private_key', 'access_token', 'refresh_token', 'nordigen_account_id', 'requisition_id',
    ];

    public function __construct(
        private ClientRepository $clients,
        private ProjectRepository $projects,
        private InvoiceRepository $invoices,
        private PaymentRepository $payments,
        private ExpenseRepository $expenses,
        private DocumentRepository $documents,
        private BankIntegrationRepository $banks,
        private OdayChequeService $cheques,
        private OdayPayrollService $payroll,
    ) {
    }

    /**
     * @return list<string>
     */
    public static function entityTypes(): array
    {
        return [
            'client',
            'project',
            'invoice',
            'payment',
            'expense',
            'cheque',
            'employee',
            'payroll_payment',
            'document',
            'bank_account',
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function inspect(User $user, string $entityType, string $hashedId): array
    {
        $record = $this->resolve($user, $entityType, $hashedId);
        $this->assertCanView($user, $entityType, $record);

        return $this->inspectRecord($user, $entityType, $record);
    }

    /**
     * @return array<string, mixed>
     */
    public function act(
        User $user,
        string $entityType,
        string $hashedId,
        string $action,
        ?string $reason,
        mixed $expectedUpdatedAt,
        bool $confirmed,
        ?string $idempotencyKey,
        ?string $ip,
        ?string $userAgent,
    ): array {
        if ($idempotencyKey) {
            $existing = OdayManagementAudit::query()
                ->where('company_id', $user->companyId())
                ->where('idempotency_key', $idempotencyKey)
                ->first();
            if ($existing) {
                return [
                    'replayed' => true,
                    'audit_id' => $existing->id,
                    'action' => $existing->action,
                    'entity' => $existing->entity_type,
                    'id' => $existing->entity_hashed_id,
                    'message' => 'تم تنفيذ هذا الإجراء مسبقاً',
                ];
            }
        }

        return DB::transaction(function () use (
            $user, $entityType, $hashedId, $action, $reason, $expectedUpdatedAt, $confirmed, $idempotencyKey, $ip, $userAgent
        ) {
            $record = $this->resolve($user, $entityType, $hashedId, true);
            $this->assertCanEdit($user, $entityType, $record);
            $this->assertFresh($record, $expectedUpdatedAt);

            $inspection = $this->inspectRecord($user, $entityType, $record);
            $allowed = collect($inspection['actions'] ?? [])->firstWhere('id', $action);
            if (! $allowed) {
                throw ValidationException::withMessages([
                    'action' => [$inspection['delete_blocked_reason'] ?? 'هذا الإجراء غير متاح لحالة السجل الحالية'],
                ]);
            }

            if (! $confirmed) {
                throw ValidationException::withMessages([
                    'confirm' => ['يلزم تأكيد الإجراء قبل التنفيذ'],
                ]);
            }

            if ($action === 'cancel' && trim((string) $reason) === '') {
                throw ValidationException::withMessages([
                    'reason' => ['سبب الإلغاء مطلوب لحفظ السجل المالي'],
                ]);
            }

            $before = $this->snapshot($record);
            $this->perform($user, $entityType, $record, $action, $reason);
            $record = $this->resolve($user, $entityType, $hashedId, true);
            $after = $this->snapshot($record);

            $audit = OdayManagementAudit::query()->create([
                'company_id' => $user->companyId(),
                'user_id' => $user->id,
                'entity_type' => $entityType,
                'entity_id' => (int) $record->getKey(),
                'entity_hashed_id' => $record->hashed_id ?? $hashedId,
                'action' => $action,
                'before' => $before,
                'after' => $after,
                'reason' => $reason,
                'idempotency_key' => $idempotencyKey,
                'ip' => $ip,
                'user_agent' => $userAgent ? mb_substr($userAgent, 0, 255) : null,
            ]);

            return [
                'replayed' => false,
                'audit_id' => $audit->id,
                'action' => $action,
                'entity' => $entityType,
                'id' => $record->hashed_id ?? $hashedId,
                'updated_at' => $this->stamp($record),
                'message' => $this->actionMessage($action),
                'inspection' => $this->inspectRecord($user, $entityType, $record),
            ];
        });
    }

    public function listAudits(User $user, array $filters): LengthAwarePaginator
    {
        $query = OdayManagementAudit::query()
            ->with('user')
            ->where('company_id', $user->companyId())
            ->orderByDesc('id');

        if (! empty($filters['entity'])) {
            $query->where('entity_type', $filters['entity']);
        }
        if (! empty($filters['action'])) {
            $query->where('action', $filters['action']);
        }
        if (! empty($filters['from'])) {
            $query->whereDate('created_at', '>=', $filters['from']);
        }
        if (! empty($filters['to'])) {
            $query->whereDate('created_at', '<=', $filters['to']);
        }

        $perPage = min(max((int) ($filters['per_page'] ?? 50), 1), 100);

        return $query->paginate($perPage);
    }

    /**
     * @return array<string, mixed>
     */
    public function presentAudit(OdayManagementAudit $audit): array
    {
        $user = $audit->user;
        $name = $user ? trim(($user->first_name ?? '').' '.($user->last_name ?? '')) : '';

        return [
            'id' => $audit->id,
            'entity' => $audit->entity_type,
            'entity_label' => $this->entityLabel($audit->entity_type),
            'record_id' => $audit->entity_hashed_id,
            'action' => $audit->action,
            'action_label' => $this->actionLabel($audit->action),
            'reason' => $audit->reason,
            'before' => $this->redact($audit->before ?? []),
            'after' => $this->redact($audit->after ?? []),
            'user' => [
                'id' => $user?->hashed_id,
                'name' => $name !== '' ? $name : ($user?->email ?? 'مستخدم محذوف'),
            ],
            'created_at' => optional($audit->created_at)->toIso8601String() ?? $audit->created_at,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function inspectRecord(User $user, string $entityType, Model $record): array
    {
        $archived = $this->isArchived($record);
        $deleted = (bool) ($record->is_deleted ?? false);
        $dependents = $this->dependents($entityType, $record);
        $dependentCount = collect($dependents)->sum('count');
        $canEdit = $this->canEdit($user, $entityType, $record);

        $actions = [];
        $actions[] = ['id' => 'view', 'label' => 'عرض التفاصيل'];

        if ($canEdit && ! $deleted && ! $archived) {
            $actions[] = ['id' => 'edit', 'label' => 'تعديل'];
        }
        if ($canEdit && ! $deleted && ! $archived) {
            $actions[] = ['id' => 'archive', 'label' => 'أرشفة'];
        }
        if ($canEdit && $archived && ! $deleted) {
            $actions[] = ['id' => 'restore', 'label' => 'استعادة من الأرشيف'];
        }

        $deleteBlocked = null;
        $canDelete = $canEdit && $this->canDelete($entityType, $record, $dependentCount);
        if ($canDelete) {
            $actions[] = ['id' => 'delete', 'label' => 'حذف'];
        } elseif ($canEdit && ! $deleted) {
            $deleteBlocked = $this->deleteBlockedReason($entityType, $record, $dependentCount);
        }

        if ($canEdit && $this->canCancel($entityType, $record)) {
            $actions[] = ['id' => 'cancel', 'label' => 'إلغاء العملية المالية'];
        }

        return [
            'entity' => $entityType,
            'id' => $record->hashed_id ?? (string) $record->getKey(),
            'updated_at' => $this->stamp($record),
            'archived' => $archived,
            'deleted' => $deleted,
            'label' => $this->recordLabel($entityType, $record),
            'dependents' => $dependents,
            'dependent_count' => $dependentCount,
            'delete_blocked_reason' => $deleteBlocked,
            'safe_alternative' => $deleteBlocked ? ($this->canCancel($entityType, $record) ? 'cancel' : 'archive') : null,
            'actions' => $actions,
        ];
    }

    private function perform(User $user, string $entityType, Model $record, string $action, ?string $reason): void
    {
        match ($action) {
            'archive' => $this->archive($user, $entityType, $record),
            'restore' => $this->restore($user, $entityType, $record),
            'delete' => $this->delete($user, $entityType, $record),
            'cancel' => $this->cancel($user, $entityType, $record, (string) $reason),
            default => throw ValidationException::withMessages(['action' => ['إجراء غير معروف']]),
        };
    }

    private function archive(User $user, string $entityType, Model $record): void
    {
        match ($entityType) {
            'client' => $this->clients->archive($record),
            'project' => $this->projects->archive($record),
            'invoice' => $this->invoices->archive($record),
            'payment' => $this->payments->archive($record),
            'expense' => $this->expenses->archive($record),
            'document' => $this->archiveDocument($record),
            'bank_account' => $this->banks->archive($record),
            'cheque' => $this->cheques->softDelete($record, $user),
            'employee' => $this->payroll->softDelete($record),
            'payroll_payment' => throw ValidationException::withMessages([
                'action' => ['صرف الراتب عملية مالية. استخدم الإلغاء بدل الأرشفة.'],
            ]),
            default => throw ValidationException::withMessages(['entity' => ['نوع غير مدعوم']]),
        };
    }

    private function restore(User $user, string $entityType, Model $record): void
    {
        match ($entityType) {
            'client' => $this->clients->restore($record),
            'project' => $this->projects->restore($record),
            'invoice' => $this->invoices->restore($record),
            'payment' => $this->payments->restore($record),
            'expense' => $this->expenses->restore($record),
            'document' => $this->restoreDocument($record),
            'bank_account' => $this->banks->restore($record),
            'cheque' => $this->cheques->restore($record, $user),
            'employee' => $this->payroll->restore($record),
            'payroll_payment' => throw ValidationException::withMessages([
                'action' => ['لا يمكن استعادة صرف راتب ملغى. أنشئ صرفاً جديداً إذا لزم.'],
            ]),
            default => throw ValidationException::withMessages(['entity' => ['نوع غير مدعوم']]),
        };
    }

    private function delete(User $user, string $entityType, Model $record): void
    {
        $dependents = $this->dependents($entityType, $record);
        $count = collect($dependents)->sum('count');
        if (! $this->canDelete($entityType, $record, $count)) {
            throw ValidationException::withMessages([
                'action' => [$this->deleteBlockedReason($entityType, $record, $count)],
            ]);
        }

        match ($entityType) {
            'client' => $this->clients->delete($record),
            'project' => $this->projects->delete($record),
            'invoice' => $this->invoices->delete($record),
            'payment' => $this->payments->delete($record),
            'expense' => $this->expenses->delete($record),
            'document' => $this->documents->delete($record),
            'bank_account' => $this->banks->delete($record),
            'cheque' => $this->cheques->softDelete($record, $user),
            'employee' => $this->payroll->softDelete($record),
            default => throw ValidationException::withMessages(['entity' => ['لا يمكن حذف هذا النوع']]),
        };
    }

    private function archiveDocument(Model $record): void
    {
        if ($record->trashed()) {
            return;
        }

        $record->delete();
    }

    private function restoreDocument(Model $record): void
    {
        if ($record->trashed()) {
            $record->restore();
        }
    }

    private function cancel(User $user, string $entityType, Model $record, string $reason): void
    {
        match ($entityType) {
            'invoice' => $record->service()->handleCancellation($reason)->save(),
            'payment' => $this->payments->delete($record),
            'expense' => $this->expenses->delete($record),
            'cheque' => $this->cheques->cancelFinancial($record, $user, $reason),
            'payroll_payment' => $this->payroll->cancelPayment($record, $user, $reason),
            default => throw ValidationException::withMessages([
                'action' => ['لا يوجد إلغاء مالي لهذا النوع. استخدم الأرشفة أو الحذف.'],
            ]),
        };
    }

    /**
     * @return list<array{type:string,label:string,count:int}>
     */
    private function dependents(string $entityType, Model $record): array
    {
        $companyId = (int) $record->company_id;

        return match ($entityType) {
            'client' => array_values(array_filter([
                $this->dep('project', 'مشاريع', Project::query()->where('company_id', $companyId)->where('client_id', $record->id)->where('is_deleted', false)->count()),
                $this->dep('invoice', 'فواتير', Invoice::query()->where('company_id', $companyId)->where('client_id', $record->id)->where('is_deleted', false)->count()),
                $this->dep('payment', 'دفعات', Payment::query()->where('company_id', $companyId)->where('client_id', $record->id)->where('is_deleted', false)->count()),
                $this->dep('cheque', 'شيكات', OdayCheque::query()->where('company_id', $companyId)->where('client_id', $record->id)->where('is_deleted', false)->count()),
                $this->dep('document', 'مرفقات', Document::query()->where('company_id', $companyId)->where('documentable_type', Client::class)->where('documentable_id', $record->id)->count()),
            ])),
            'project' => array_values(array_filter([
                $this->dep('invoice', 'فواتير', Invoice::query()->where('company_id', $companyId)->where('project_id', $record->id)->where('is_deleted', false)->count()),
                $this->dep('expense', 'مصاريف', Expense::query()->where('company_id', $companyId)->where('project_id', $record->id)->where('is_deleted', false)->count()),
                $this->dep('cheque', 'شيكات', OdayCheque::query()->where('company_id', $companyId)->where('project_id', $record->id)->where('is_deleted', false)->count()),
                $this->dep('document', 'مرفقات', Document::query()->where('company_id', $companyId)->where('documentable_type', Project::class)->where('documentable_id', $record->id)->count()),
            ])),
            'invoice' => array_values(array_filter([
                $this->dep('payment', 'دفعات مرتبطة', (int) ($record->payments()->where('payments.is_deleted', false)->count() ?? 0)),
                $this->dep('cheque', 'شيكات', OdayCheque::query()->where('company_id', $companyId)->where('invoice_id', $record->id)->where('is_deleted', false)->count()),
            ])),
            'payment' => array_values(array_filter([
                $this->dep('cheque', 'شيكات مربوطة', OdayCheque::query()->where('company_id', $companyId)->where('payment_id', $record->id)->where('is_deleted', false)->count()),
            ])),
            'expense' => array_values(array_filter([
                $this->dep('payroll_payment', 'صرف رواتب', OdayPayrollPayment::query()->where('company_id', $companyId)->where('expense_id', $record->id)->where('is_deleted', false)->count()),
            ])),
            'cheque' => array_values(array_filter([
                $this->dep('payment', 'دفعة تحصيل', $record->payment_id ? 1 : 0),
            ])),
            'employee' => array_values(array_filter([
                $this->dep('payroll_payment', 'صرف رواتب', OdayPayrollPayment::query()->where('company_id', $companyId)->where('employee_id', $record->id)->where('is_deleted', false)->count()),
            ])),
            'payroll_payment' => array_values(array_filter([
                $this->dep('expense', 'مصروف الراتب', $record->expense_id ? 1 : 0),
            ])),
            'bank_account' => array_values(array_filter([
                $this->dep('bank_transaction', 'حركات بنكية', BankTransaction::query()->where('company_id', $companyId)->where('bank_integration_id', $record->id)->where('is_deleted', false)->count()),
            ])),
            default => [],
        };
    }

    /**
     * @return array{type:string,label:string,count:int}|null
     */
    private function dep(string $type, string $label, int $count): ?array
    {
        if ($count <= 0) {
            return null;
        }

        return ['type' => $type, 'label' => $label, 'count' => $count];
    }

    private function canDelete(string $entityType, Model $record, int $dependentCount): bool
    {
        if ($record->is_deleted ?? false) {
            return false;
        }

        return match ($entityType) {
            'client', 'project', 'employee', 'bank_account' => $dependentCount === 0,
            'invoice' => (int) $record->status_id === Invoice::STATUS_DRAFT && $dependentCount === 0,
            'payment' => (int) $record->status_id === Payment::STATUS_PENDING && $dependentCount === 0,
            'expense' => $dependentCount === 0 && (float) ($record->amount ?? 0) >= 0,
            'cheque' => in_array((string) $record->status, [OdayCheque::STATUS_DRAFT, OdayCheque::STATUS_RECEIVED, OdayCheque::STATUS_PRINTED], true)
                && ! $record->payment_id,
            'document' => true,
            'payroll_payment' => false,
            default => false,
        };
    }

    private function canCancel(string $entityType, Model $record): bool
    {
        if ($record->is_deleted ?? false) {
            return false;
        }

        return match ($entityType) {
            'invoice' => method_exists($record, 'invoiceCancellable') && $record->invoiceCancellable($record),
            'payment' => in_array((int) $record->status_id, [Payment::STATUS_COMPLETED, Payment::STATUS_PENDING, Payment::STATUS_PARTIALLY_REFUNDED], true),
            'expense' => true,
            'cheque' => ! in_array((string) $record->status, [OdayCheque::STATUS_CANCELLED, OdayCheque::STATUS_RETURNED], true),
            'payroll_payment' => ! (bool) $record->is_deleted,
            default => false,
        };
    }

    private function deleteBlockedReason(string $entityType, Model $record, int $dependentCount): string
    {
        if ($dependentCount > 0) {
            return 'لا يمكن الحذف لوجود سجلات مرتبطة. استخدم الأرشفة أو إلغاء العملية المالية.';
        }

        return match ($entityType) {
            'invoice' => 'الفاتورة المعتمدة لا تُحذف. ألغِ العملية المالية أو أرشفها.',
            'payment', 'payroll_payment' => 'الدفعة المكتملة لا تُحذف. ألغِ العملية المالية لحفظ التاريخ.',
            'cheque' => 'الشيك في حالة نهائية أو مربوط بدفعة. استخدم الإلغاء.',
            default => 'الحذف غير آمن لهذا السجل. استخدم الأرشفة أو الإلغاء.',
        };
    }

    private function resolve(User $user, string $entityType, string $hashedId, bool $lock = false): Model
    {
        $id = $this->decodeId($hashedId);
        $companyId = (int) $user->companyId();
        $class = $this->modelClass($entityType);

        $query = $class::query()->withTrashed()->where('company_id', $companyId);
        if ($lock) {
            $query->lockForUpdate();
        }

        $record = $query->find($id);
        if (! $record) {
            abort(404, 'السجل غير موجود في هذا المكتب');
        }

        if ((int) $record->company_id !== $companyId) {
            abort(404, 'السجل غير موجود في هذا المكتب');
        }

        return $record;
    }

    private function modelClass(string $entityType): string
    {
        return match ($entityType) {
            'client' => Client::class,
            'project' => Project::class,
            'invoice' => Invoice::class,
            'payment' => Payment::class,
            'expense' => Expense::class,
            'cheque' => OdayCheque::class,
            'employee' => OdayEmployee::class,
            'payroll_payment' => OdayPayrollPayment::class,
            'document' => Document::class,
            'bank_account' => BankIntegration::class,
            default => throw ValidationException::withMessages(['entity' => ['نوع غير مدعوم']]),
        };
    }

    private function permissionStem(string $entityType): string
    {
        return match ($entityType) {
            'client', 'document' => 'client',
            'project' => 'project',
            'invoice' => 'invoice',
            'payment', 'cheque' => 'payment',
            'expense', 'employee', 'payroll_payment' => 'expense',
            'bank_account' => 'bank_transaction',
            default => 'client',
        };
    }

    private function assertCanView(User $user, string $entityType, Model $record): void
    {
        if ($this->canView($user, $entityType, $record)) {
            return;
        }

        throw new HttpException(403, 'لا صلاحية لعرض هذا السجل');
    }

    private function assertCanEdit(User $user, string $entityType, Model $record): void
    {
        if ($this->canEdit($user, $entityType, $record)) {
            return;
        }

        throw new HttpException(403, 'لا صلاحية لتعديل هذا السجل');
    }

    private function canView(User $user, string $entityType, Model $record): bool
    {
        if ((int) $record->company_id !== (int) $user->companyId()) {
            return false;
        }
        if ($user->isSuperUser()) {
            return true;
        }
        $stem = $this->permissionStem($entityType);

        return $user->hasPermission('view_'.$stem) || $user->hasPermission('edit_'.$stem) || $user->hasPermission('create_'.$stem);
    }

    private function canEdit(User $user, string $entityType, Model $record): bool
    {
        if ((int) $record->company_id !== (int) $user->companyId()) {
            return false;
        }
        if ($user->isSuperUser()) {
            return true;
        }
        $stem = $this->permissionStem($entityType);

        return $user->hasPermission('edit_'.$stem);
    }

    private function assertFresh(Model $record, mixed $expected): void
    {
        if ($expected === null || $expected === '') {
            throw new ConflictHttpException('يلزم تأكيد نسخة السجل الحالية قبل تنفيذ الإجراء.');
        }

        $current = $this->stamp($record);
        if ((string) $expected !== $current && (string) $expected !== (string) $record->updated_at) {
            throw new ConflictHttpException('تم تعديل السجل من جهة أخرى. حدّث الصفحة ثم أعد المحاولة.');
        }
    }

    private function isArchived(Model $record): bool
    {
        if (array_key_exists('is_deleted', $record->getAttributes()) && ($record->is_deleted ?? false)) {
            return false;
        }

        return $record->deleted_at !== null;
    }

    private function stamp(Model $record): string
    {
        $value = $record->updated_at;
        if ($value instanceof \DateTimeInterface) {
            return $value->format(DATE_ATOM);
        }

        return (string) $value;
    }

    /**
     * @return array<string, mixed>
     */
    private function snapshot(Model $record): array
    {
        $record->refresh();
        $attrs = $record->getAttributes();

        return $this->redact($attrs);
    }

    /**
     * @param  array<string, mixed>|null  $payload
     * @return array<string, mixed>
     */
    private function redact(?array $payload): array
    {
        $out = [];
        foreach ($payload ?? [] as $key => $value) {
            $lower = strtolower((string) $key);
            foreach (self::SENSITIVE_KEYS as $needle) {
                if (str_contains($lower, $needle)) {
                    continue 2;
                }
            }
            if (is_array($value) || is_object($value)) {
                continue;
            }
            $out[$key] = $value;
        }

        return $out;
    }

    private function decodeId(string $hashedId): int
    {
        if (ctype_digit($hashedId)) {
            return (int) $hashedId;
        }

        try {
            return (int) $this->decodePrimaryKey($hashedId);
        } catch (\Throwable) {
            abort(404, 'معرّف السجل غير صالح');
        }
    }

    private function recordLabel(string $entityType, Model $record): string
    {
        return match ($entityType) {
            'client', 'project', 'employee', 'bank_account' => (string) ($record->name ?? $record->nickname ?? $record->bank_account_name ?? $record->hashed_id),
            'invoice', 'payment', 'expense', 'cheque' => (string) ($record->number ?? $record->hashed_id),
            'payroll_payment' => (string) ($record->period ?? $record->hashed_id),
            'document' => (string) ($record->name ?? $record->hashed_id),
            default => (string) $record->hashed_id,
        };
    }

    private function entityLabel(string $entityType): string
    {
        return match ($entityType) {
            'client' => 'عميل',
            'project' => 'مشروع',
            'invoice' => 'فاتورة',
            'payment' => 'دفعة',
            'expense' => 'مصروف',
            'cheque' => 'شيك',
            'employee' => 'موظف',
            'payroll_payment' => 'صرف راتب',
            'document' => 'مستند',
            'bank_account' => 'حساب بنكي',
            default => $entityType,
        };
    }

    private function actionLabel(string $action): string
    {
        return match ($action) {
            'archive' => 'أرشفة',
            'restore' => 'استعادة من الأرشيف',
            'delete' => 'حذف',
            'cancel' => 'إلغاء العملية المالية',
            'edit' => 'تعديل',
            'view' => 'عرض التفاصيل',
            default => $action,
        };
    }

    private function actionMessage(string $action): string
    {
        return match ($action) {
            'archive' => 'تمت أرشفة السجل',
            'restore' => 'تمت استعادة السجل من الأرشيف',
            'delete' => 'تم حذف السجل',
            'cancel' => 'أُلغيت العملية المالية وحُفظ التاريخ',
            default => 'تم تنفيذ الإجراء',
        };
    }
}
