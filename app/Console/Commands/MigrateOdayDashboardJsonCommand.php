<?php

namespace App\Console\Commands;

use App\Models\Company;
use App\Models\OdayDashboardItem;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;

class MigrateOdayDashboardJsonCommand extends Command
{
    protected $signature = 'oday:dashboard-migrate-json
        {--dry-run : Inspect only, do not write}
        {--force : Apply without confirmation}
        {--import-archive : Import only verified office-settings:{companyId} rows from the migration archive}';

    protected $description = 'Migrate storage/app/oday/dashboard.json into company-scoped oday_dashboard_items (safe ownership rules).';

    public function handle(): int
    {
        if ($this->option('import-archive')) {
            return $this->importVerifiedArchiveRows();
        }

        $path = storage_path('app/oday/dashboard.json');
        if (! File::exists($path)) {
            $this->warn('No dashboard.json found — nothing to migrate.');

            return self::SUCCESS;
        }

        $backupPath = storage_path('app/oday/dashboard.json.bak.'.now()->format('Ymd-His'));
        $raw = (string) File::get($path);
        $items = json_decode($raw, true);
        if (! is_array($items)) {
            $this->error('dashboard.json is not valid JSON.');

            return self::FAILURE;
        }

        $archive = [
            'migrated_at' => now()->toIso8601String(),
            'ambiguous' => [],
            'imported' => [],
        ];

        $companyCount = Company::query()->count();
        $soleCompanyId = $companyCount === 1 ? (int) Company::query()->value('id') : null;

        $dryRun = (bool) $this->option('dry-run');

        if (! $dryRun && ! $this->option('force') && ! $this->confirm('Migrate dashboard.json to MySQL?', true)) {
            return self::SUCCESS;
        }

        if (! $dryRun) {
            File::copy($path, $backupPath);
            $this->info("Backup: {$backupPath}");
        }

        foreach ($items as $key => $row) {
            if (! is_array($row)) {
                continue;
            }
            $value = $row['value'] ?? '';
            $updatedAt = (int) ($row['updated_at'] ?? 0);
            if (! is_string($value)) {
                continue;
            }

            $companyId = null;
            $itemKey = (string) $key;

            if (preg_match('/^office-settings:(\d+)$/', $itemKey, $m)) {
                $companyId = (int) $m[1];
                $itemKey = 'office-settings';
            } elseif (in_array($itemKey, ['quick-notes', 'dashboard-settings', 'dead-debts-v1', 'office-settings'], true)) {
                if ($itemKey === 'office-settings' && $soleCompanyId !== null) {
                    $companyId = $soleCompanyId;
                    $itemKey = 'office-settings';
                } elseif ($itemKey !== 'office-settings' && $soleCompanyId !== null) {
                    $companyId = $soleCompanyId;
                } else {
                    $archive['ambiguous'][(string) $key] = $row;
                    continue;
                }
            } else {
                $archive['ambiguous'][(string) $key] = $row;
                continue;
            }

            if ($companyId === null || $companyId < 1) {
                $archive['ambiguous'][(string) $key] = $row;
                continue;
            }

            if (! Company::query()->where('id', $companyId)->exists()) {
                $archive['ambiguous'][(string) $key] = $row;
                continue;
            }

            $archive['imported'][] = ['company_id' => $companyId, 'item_key' => $itemKey, 'updated_at' => $updatedAt];

            if ($dryRun) {
                continue;
            }

            $existing = OdayDashboardItem::query()
                ->where('company_id', $companyId)
                ->where('item_key', $itemKey)
                ->first();

            if ($existing && (int) $existing->updated_at_ms > $updatedAt) {
                continue;
            }

            OdayDashboardItem::query()->updateOrCreate(
                ['company_id' => $companyId, 'item_key' => $itemKey],
                ['value' => $value, 'updated_at_ms' => max($updatedAt, (int) ($existing->updated_at_ms ?? 0))]
            );
        }

        if (! $dryRun && count($archive['ambiguous']) > 0) {
            $archivePath = storage_path('app/oday/dashboard-migration-archive.json');
            File::put($archivePath, json_encode($archive, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
            $this->warn('Ambiguous keys archived: '.$archivePath);
        }

        $this->line('Imported rows: '.count($archive['imported']));
        $this->line('Ambiguous keys: '.count($archive['ambiguous']));

        return self::SUCCESS;
    }

    private function importVerifiedArchiveRows(): int
    {
        $archivePath = storage_path('app/oday/dashboard-migration-archive.json');
        if (! File::exists($archivePath)) {
            $this->error('No dashboard-migration-archive.json found.');

            return self::FAILURE;
        }

        $archive = json_decode((string) File::get($archivePath), true);
        if (! is_array($archive) || ! is_array($archive['ambiguous'] ?? null)) {
            $this->error('Archive format is invalid.');

            return self::FAILURE;
        }

        $dryRun = (bool) $this->option('dry-run');
        $imported = 0;
        $skipped = [];
        $remaining = [];

        foreach ($archive['ambiguous'] as $key => $row) {
            if (! is_array($row) || ! is_string($row['value'] ?? null)) {
                $remaining[$key] = $row;
                continue;
            }

            if (preg_match('/^office-settings:(\d+)$/', (string) $key, $m)) {
                $companyId = (int) $m[1];
                if ($companyId < 1 || ! Company::query()->where('id', $companyId)->exists()) {
                    $skipped[$key] = 'company_missing';
                    $remaining[$key] = $row;
                    continue;
                }

                $updatedAt = (int) ($row['updated_at'] ?? 0);
                $imported++;

                if ($dryRun) {
                    continue;
                }

                $existing = OdayDashboardItem::query()
                    ->where('company_id', $companyId)
                    ->where('item_key', 'office-settings')
                    ->first();

                if ($existing && (int) $existing->updated_at_ms > $updatedAt) {
                    continue;
                }

                OdayDashboardItem::query()->updateOrCreate(
                    ['company_id' => $companyId, 'item_key' => 'office-settings'],
                    ['value' => (string) $row['value'], 'updated_at_ms' => max($updatedAt, (int) ($existing->updated_at_ms ?? 0))]
                );
                unset($remaining[$key]);
                continue;
            }

            $remaining[$key] = $row;
        }

        if (! $dryRun) {
            $archive['ambiguous'] = $remaining;
            $archive['archive_import_at'] = now()->toIso8601String();
            $archive['archive_imported_office_settings'] = $imported;
            File::put($archivePath, json_encode($archive, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
        }

        $this->line('Verified office-settings imports: '.$imported);
        $this->line('Unresolved archive keys: '.count($remaining));
        foreach ($skipped as $key => $reason) {
            $this->warn("Skipped {$key}: {$reason}");
        }

        return self::SUCCESS;
    }
}