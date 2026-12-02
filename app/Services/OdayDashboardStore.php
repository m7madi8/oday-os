<?php

/**
 * نظام عدي أبو ضحى — مخزن لوحة التحكم (ملف JSON أو MySQL معزول حسب الشركة).
 */

namespace App\Services;

use App\Models\OdayDashboardItem;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

class OdayDashboardStore
{
    public function driver(): string
    {
        $driver = (string) config('oday.dashboard.driver', 'mysql');

        if ($driver === 'mysql' && ! $this->mysqlTableExists()) {
            return 'json';
        }

        return $driver === 'json' ? 'json' : 'mysql';
    }

    /**
     * @return array<string, array{value: string, updated_at: int}>
     */
    public function allForCompany(int $companyId): array
    {
        if ($this->driver() === 'mysql') {
            return $this->mysqlAllForCompany($companyId);
        }

        return $this->jsonItemsForCompany($companyId);
    }

    /**
     * @return array{value: string, updated_at: int}|null
     */
    public function getForCompany(int $companyId, string $itemKey): ?array
    {
        if ($this->driver() === 'mysql') {
            $row = OdayDashboardItem::query()
                ->where('company_id', $companyId)
                ->where('item_key', $itemKey)
                ->first();

            if (! $row) {
                return null;
            }

            return [
                'value' => (string) $row->value,
                'updated_at' => (int) $row->updated_at_ms,
            ];
        }

        $items = $this->jsonItemsForCompany($companyId);

        return $items[$itemKey] ?? null;
    }

    /**
     * @return array{value: string, updated_at: int}|null null when incoming timestamp is stale (conflict)
     */
    public function putForCompany(int $companyId, string $itemKey, string $value, int $updatedAt): ?array
    {
        if ($this->driver() === 'mysql') {
            return DB::transaction(function () use ($companyId, $itemKey, $value, $updatedAt) {
                $row = OdayDashboardItem::query()
                    ->where('company_id', $companyId)
                    ->where('item_key', $itemKey)
                    ->lockForUpdate()
                    ->first();

                if ($row && $updatedAt < (int) $row->updated_at_ms) {
                    return null;
                }

                OdayDashboardItem::query()->updateOrCreate(
                    ['company_id' => $companyId, 'item_key' => $itemKey],
                    ['value' => $value, 'updated_at_ms' => $updatedAt]
                );

                return ['value' => $value, 'updated_at' => $updatedAt];
            });
        }

        return $this->putJsonScoped($companyId, $itemKey, $value, $updatedAt);
    }

    /** @deprecated JSON-global read used only for migration/backup introspection */
    public function all(): array
    {
        return $this->readJsonFile();
    }

    /** @deprecated legacy global JSON put — use putForCompany */
    public function put(string $key, string $value, int $updatedAt): array
    {
        $data = $this->mutateJson(function (array $items) use ($key, $value, $updatedAt) {
            $current = (int) ($items[$key]['updated_at'] ?? 0);
            if ($updatedAt >= $current) {
                $items[$key] = [
                    'value' => $value,
                    'updated_at' => $updatedAt,
                ];
            }

            return $items;
        });

        return $data[$key];
    }

    /**
     * @return array<string, array{value: string, updated_at: int}>
     */
    private function mysqlAllForCompany(int $companyId): array
    {
        $out = [];
        foreach (
            OdayDashboardItem::query()->where('company_id', $companyId)->get(['item_key', 'value', 'updated_at_ms']) as $row
        ) {
            $out[(string) $row->item_key] = [
                'value' => (string) $row->value,
                'updated_at' => (int) $row->updated_at_ms,
            ];
        }

        return $out;
    }

    /**
     * @return array<string, array{value: string, updated_at: int}>
     */
    private function jsonItemsForCompany(int $companyId): array
    {
        $items = $this->readJsonFile();
        $scopedOffice = 'office-settings:'.$companyId;
        $out = [];

        foreach ($items as $key => $row) {
            if (! is_array($row)) {
                continue;
            }
            if ($key === $scopedOffice) {
                $out['office-settings'] = [
                    'value' => (string) ($row['value'] ?? ''),
                    'updated_at' => (int) ($row['updated_at'] ?? 0),
                ];
                continue;
            }
            if (in_array($key, ['quick-notes', 'dashboard-settings', 'dead-debts-v1'], true)) {
                $out[$key] = [
                    'value' => (string) ($row['value'] ?? ''),
                    'updated_at' => (int) ($row['updated_at'] ?? 0),
                ];
            }
        }

        return $out;
    }

    /**
     * @return array{value: string, updated_at: int}|null
     */
    private function putJsonScoped(int $companyId, string $itemKey, string $value, int $updatedAt): ?array
    {
        $storageKey = $itemKey === 'office-settings' ? 'office-settings:'.$companyId : $itemKey;

        $data = $this->mutateJson(function (array $items) use ($storageKey, $value, $updatedAt) {
            $current = (int) ($items[$storageKey]['updated_at'] ?? 0);
            if ($updatedAt < $current) {
                return $items;
            }
            $items[$storageKey] = ['value' => $value, 'updated_at' => $updatedAt];

            return $items;
        });

        $current = (int) ($data[$storageKey]['updated_at'] ?? 0);
        if ($updatedAt < $current) {
            return null;
        }

        return $data[$storageKey] ?? null;
    }

    private function mysqlTableExists(): bool
    {
        return DB::getSchemaBuilder()->hasTable('oday_dashboard_items');
    }

    /**
     * @return array<string, array{value: string, updated_at: int}>
     */
    private function readJsonFile(): array
    {
        $path = $this->jsonPath();
        if (! File::exists($path)) {
            return [];
        }

        return $this->decode((string) File::get($path));
    }

    /**
     * @return array<string, array{value: string, updated_at: int}>
     */
    private function mutateJson(callable $callback): array
    {
        $path = $this->jsonPath();
        File::ensureDirectoryExists(dirname($path));

        $handle = fopen($path, File::exists($path) ? 'c+' : 'w+');
        if ($handle === false) {
            throw new \RuntimeException('Could not open dashboard store.');
        }

        try {
            flock($handle, LOCK_EX);
            rewind($handle);
            $raw = stream_get_contents($handle);
            $items = $this->decode(is_string($raw) ? $raw : '');
            $items = $callback($items);
            ftruncate($handle, 0);
            rewind($handle);
            fwrite($handle, json_encode($items, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
            fflush($handle);

            return $items;
        } finally {
            flock($handle, LOCK_UN);
            fclose($handle);
        }
    }

    /**
     * @return array<string, array{value: string, updated_at: int}>
     */
    private function decode(string $raw): array
    {
        if (trim($raw) === '') {
            return [];
        }

        $decoded = json_decode($raw, true);

        return is_array($decoded) ? $decoded : [];
    }

    private function jsonPath(): string
    {
        return storage_path('app/oday/dashboard.json');
    }
}