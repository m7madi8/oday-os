<?php

namespace Tests\Feature\Oday;

use App\Models\OdayBackupRun;
use App\Services\Oday\Backup\BackupArchiveBuilder;
use App\Services\Oday\Backup\BackupEncryption;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\File;
use Tests\MockAccountData;
use Tests\TestCase;
use ZipArchive;

class BackupSmartArchiveDrillTest extends TestCase
{
    use DatabaseTransactions;
    use MockAccountData;

    protected function setUp(): void
    {
        parent::setUp();
        config(['oday.backup.encryption_key' => 'drill-key-32-bytes-minimum!!!!!']);
        $this->makeTestData();
    }

    public function test_encrypted_company_archive_round_trips_manifest_and_checksum(): void
    {
        $builder = app(BackupArchiveBuilder::class);
        $built = $builder->build((int) $this->company->id, 1, OdayBackupRun::TYPE_MANUAL, 'UTC');
        $plain = File::get($built['zip_path']);
        $encrypted = BackupEncryption::encrypt($plain);
        $checksum = hash('sha256', $encrypted);
        $roundTrip = BackupEncryption::decrypt($encrypted);
        $this->assertSame($plain, $roundTrip);

        $tmp = storage_path('app/oday/backups/tmp/drill-'.uniqid('', true).'.zip');
        File::ensureDirectoryExists(dirname($tmp));
        File::put($tmp, $roundTrip);

        $zip = new ZipArchive();
        $this->assertTrue($zip->open($tmp) === true);
        $manifest = $zip->getFromName('manifest.json');
        $this->assertNotFalse($manifest);
        $decoded = json_decode((string) $manifest, true);
        $this->assertSame((int) $this->company->id, (int) ($decoded['company_id'] ?? 0));
        $zip->close();
        File::delete($tmp);
        File::delete($built['zip_path']);

        $this->assertSame(64, strlen($checksum));
    }
}