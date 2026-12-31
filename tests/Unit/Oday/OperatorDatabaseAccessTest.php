<?php

namespace Tests\Unit\Oday;

use App\Services\Oday\Backup\BackupArchiveBuilder;
use App\Services\Oday\Backup\BackupRestoreUnavailable;
use App\Services\Oday\Backup\BackupRestoreService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use ReflectionClass;
use Tests\MockAccountData;
use Tests\TestCase;

/**
 * Company-scoped app archives are not operator full-database backups.
 */
class OperatorDatabaseAccessTest extends TestCase
{
    use DatabaseTransactions;
    use MockAccountData;

    public function test_company_archive_builder_does_not_invoke_shell_dump(): void
    {
        $ref = new ReflectionClass(BackupArchiveBuilder::class);
        $source = file_get_contents($ref->getFileName());
        $this->assertIsString($source);
        $this->assertDoesNotMatchRegularExpression('/Process::run|shell_exec|proc_open/', $source);
        $this->assertStringNotContainsString('database.sql', $source);
        $this->assertStringContainsString('database.json', $source);
    }

    public function test_app_restore_endpoint_remains_disabled(): void
    {
        $this->makeTestData();
        config(['oday.backup.encryption_key' => 'unit-test-backup-key']);

        $this->expectException(BackupRestoreUnavailable::class);
        app(BackupRestoreService::class)->restoreFromRun($this->company->id, 1);
    }
}