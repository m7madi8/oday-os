<?php

namespace Tests\Feature\Oday;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\MockAccountData;
use Tests\TestCase;
use App\Utils\Traits\MakesHash;

class QaAuthExportAttachmentTest extends TestCase
{
    use DatabaseTransactions;
    use MakesHash;
    use MockAccountData;

    protected function setUp(): void
    {
        parent::setUp();
        $this->makeTestData();
        Storage::fake('local');
    }

  private function headers(): array
    {
        return [
            'X-API-SECRET' => config('ninja.api_secret'),
            'X-API-TOKEN' => $this->token,
        ];
    }

    public function test_logout_invalidates_token_on_subsequent_request(): void
    {
        $this->withHeaders($this->headers())->getJson('/api/v1/clients')->assertOk();

        $this->withHeaders($this->headers())->postJson('/api/v1/logout')->assertOk();

        $this->withHeaders($this->headers())->getJson('/api/v1/clients')->assertStatus(403);
    }

    public function test_export_job_enqueue_returns_download_handle(): void
    {
        $response = $this->withHeaders($this->headers())->postJson('/api/v1/export', [
            'export' => 'csv',
            'entity' => 'client',
        ]);
        $response->assertOk();
        $this->assertNotEmpty($response->json('data.url') ?? $response->json('url'));
    }

    public function test_document_upload_and_download_roundtrip(): void
    {
        $invoice = $this->withHeaders($this->headers())->postJson('/api/v1/invoices?mark_sent=true', [
            'client_id' => $this->client->hashed_id,
            'line_items' => [['quantity' => 1, 'cost' => '10.00', 'notes' => 'QA attach invoice']],
        ]);
        $invoice->assertSuccessful();

        $payload = "ODAY-QA attachment\n";
        $file = UploadedFile::fake()->createWithContent('qa-attach.txt', $payload);
        $upload = $this->withHeaders($this->headers())->post('/api/v1/invoices/'.$invoice->json('data.id').'/upload', [
            '_method' => 'PUT',
            'is_public' => false,
            'documents' => [$file],
        ]);
        $upload->assertOk();

        $document = \App\Models\Document::query()
            ->where('company_id', $this->company->id)
            ->orderByDesc('id')
            ->first();
        $this->assertNotNull($document);

        $download = $this->withHeaders($this->headers())->get('/api/v1/documents/'.$this->encodePrimaryKey($document->id).'/download');
        $download->assertOk();
        $this->assertSame($payload, $download->streamedContent());
    }
}