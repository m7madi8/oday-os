<?php

namespace App\Services\Oday;

use App\Services\OdayDashboardStore;
use Illuminate\Validation\ValidationException;

final class DeadDebtLedger
{
    public const ITEM_KEY = 'dead-debts-v1';

    public function __construct(private OdayDashboardStore $store) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function list(int $companyId): array
    {
        $row = $this->store->getForCompany($companyId, self::ITEM_KEY);

        return $this->decode($row['value'] ?? null);
    }

    /**
     * @param  array<string, mixed>  $input
     * @return list<array<string, mixed>>
     */
    public function create(int $companyId, array $input): array
    {
        $record = $this->normalize($input, true);

        return $this->mutate($companyId, function (array $rows) use ($record) {
            foreach ($rows as $row) {
                if ((string) ($row['id'] ?? '') !== $record['id']) {
                    continue;
                }
                if ($this->sameBusinessFields($row, $record)) {
                    return $rows;
                }
                throw ValidationException::withMessages([
                    'id' => ['سجل بهذا المعرّف موجود مسبقاً'],
                ]);
            }
            array_unshift($rows, $record);

            return $rows;
        });
    }

    /**
     * @param  array<string, mixed>  $input
     * @return list<array<string, mixed>>
     */
    public function update(int $companyId, string $id, array $input, int $expectedRevision): array
    {
        return $this->mutate($companyId, function (array $rows) use ($id, $input, $expectedRevision) {
            foreach ($rows as $index => $row) {
                if ((string) ($row['id'] ?? '') !== $id) {
                    continue;
                }
                $currentRevision = (int) ($row['revision'] ?? 1);
                if ($currentRevision !== $expectedRevision) {
                    throw new DeadDebtConflictException($currentRevision, $row);
                }
                $next = $this->normalize(array_merge($row, $input, [
                    'id' => $id,
                    'created_at' => $row['created_at'] ?? null,
                ]), false);
                $next['revision'] = $currentRevision + 1;
                $rows[$index] = $next;

                return $rows;
            }

            throw ValidationException::withMessages([
                'id' => ['السجل غير موجود'],
            ]);
        });
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function delete(int $companyId, string $id, int $expectedRevision): array
    {
        return $this->mutate($companyId, function (array $rows) use ($id, $expectedRevision) {
            foreach ($rows as $index => $row) {
                if ((string) ($row['id'] ?? '') !== $id) {
                    continue;
                }
                $currentRevision = (int) ($row['revision'] ?? 1);
                if ($currentRevision !== $expectedRevision) {
                    throw new DeadDebtConflictException($currentRevision, $row);
                }
                array_splice($rows, $index, 1);

                return array_values($rows);
            }

            return $rows;
        });
    }

    /**
     * Import only records whose IDs are not already stored.
     *
     * @param  list<array<string, mixed>>  $incoming
     * @return list<array<string, mixed>>
     */
    public function importMissing(int $companyId, array $incoming): array
    {
        return $this->mutate($companyId, function (array $rows) use ($incoming) {
            $seen = [];
            foreach ($rows as $row) {
                $seen[(string) ($row['id'] ?? '')] = true;
            }
            foreach ($incoming as $raw) {
                if (! is_array($raw)) {
                    continue;
                }
                $record = $this->normalize($raw, true);
                if (isset($seen[$record['id']])) {
                    continue;
                }
                $rows[] = $record;
                $seen[$record['id']] = true;
            }

            return $rows;
        });
    }

    /**
     * @param  callable(list<array<string, mixed>>): list<array<string, mixed>>  $mutator
     * @return list<array<string, mixed>>
     */
    private function mutate(int $companyId, callable $mutator): array
    {
        $saved = $this->store->mutateCompanyItem($companyId, self::ITEM_KEY, function (?string $value) use ($mutator) {
            $rows = $mutator($this->decode($value));
            $encoded = json_encode(array_values($rows), JSON_UNESCAPED_UNICODE);
            if (! is_string($encoded) || strlen($encoded) > 200000) {
                throw ValidationException::withMessages([
                    'records' => ['تعذر حفظ سجل الديون'],
                ]);
            }

            return $encoded;
        });

        return $this->decode($saved['value'] ?? null);
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function decode(mixed $raw): array
    {
        if (! is_string($raw) || $raw === '') {
            return [];
        }
        $decoded = json_decode($raw, true);
        if (! is_array($decoded)) {
            return [];
        }
        $rows = [];
        foreach ($decoded as $row) {
            if (! is_array($row) || empty($row['id'])) {
                continue;
            }
            $row['revision'] = (int) ($row['revision'] ?? 1);
            $rows[] = $row;
        }

        return $rows;
    }

    /**
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     */
    private function normalize(array $input, bool $creating): array
    {
        $id = trim((string) ($input['id'] ?? ''));
        $name = trim((string) ($input['client_name'] ?? ''));
        $amount = $input['amount'] ?? null;
        if ($id === '' || strlen($id) > 80) {
            throw ValidationException::withMessages(['id' => ['معرّف السجل غير صالح']]);
        }
        if ($name === '') {
            throw ValidationException::withMessages(['client_name' => ['أدخل اسم العميل أو الجهة']]);
        }
        if (! is_numeric($amount) || (float) $amount <= 0) {
            throw ValidationException::withMessages(['amount' => ['أدخل مبلغًا صحيحًا']]);
        }

        $now = (int) round(microtime(true) * 1000);

        return [
            'id' => $id,
            'client_name' => $name,
            'amount' => round((float) $amount, 2),
            'debt_year' => isset($input['debt_year']) ? (string) $input['debt_year'] : '',
            'notes' => trim((string) ($input['notes'] ?? '')),
            'created_at' => (int) ($input['created_at'] ?? $now),
            'updated_at' => $now,
            'revision' => $creating ? 1 : (int) ($input['revision'] ?? 1),
        ];
    }

    /**
     * @param  array<string, mixed>  $left
     * @param  array<string, mixed>  $right
     */
    private function sameBusinessFields(array $left, array $right): bool
    {
        return (string) ($left['client_name'] ?? '') === (string) $right['client_name']
            && round((float) ($left['amount'] ?? 0), 2) === round((float) $right['amount'], 2)
            && (string) ($left['debt_year'] ?? '') === (string) $right['debt_year']
            && (string) ($left['notes'] ?? '') === (string) $right['notes'];
    }
}
