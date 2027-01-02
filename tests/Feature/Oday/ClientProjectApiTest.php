<?php

namespace Tests\Feature\Oday;

use App\Models\Project;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\MockAccountData;
use Tests\TestCase;
use App\Utils\Traits\MakesHash;

class ClientProjectApiTest extends TestCase
{
    use DatabaseTransactions;
    use MakesHash;
    use MockAccountData;

    protected function setUp(): void
    {
        parent::setUp();
        $this->makeTestData();
    }

    private function headers(): array
    {
        return [
            'X-API-SECRET' => config('ninja.api_secret'),
            'X-API-TOKEN' => $this->token,
        ];
    }

    public function test_revision_changes_on_each_server_mutation(): void
    {
        $headers = $this->headers();
        $revision = fn () => $this->withHeaders($headers)->getJson('/api/oday/mobile/revision')->assertOk()->json('revision');
        $first = $revision();
        $project = $this->withHeaders($headers)->postJson('/api/v1/projects', [
            'name' => 'QA revision project',
            'client_id' => $this->client->hashed_id,
        ])->assertOk()->json('data.id');
        $second = $revision();
        $this->assertNotSame($first, $second);
        $this->withHeaders($headers)->putJson("/api/v1/projects/{$project}", [
            'name' => 'QA revision changed',
        ])->assertOk();
        $this->assertNotSame($second, $revision());
    }

    public function test_client_create_update_archive_and_delete(): void
    {
        $create = $this->withHeaders($this->headers())->postJson('/api/v1/clients', [
            'name' => 'QA Client',
            'contacts' => [
                ['first_name' => 'QA', 'email' => 'qa-client@example.test'],
            ],
        ]);
        $create->assertOk();
        $id = $create->json('data.id');
        $this->assertNotEmpty($id);

        $update = $this->withHeaders($this->headers())->putJson("/api/v1/clients/{$id}", [
            'name' => 'QA Client Updated',
        ]);
        $update->assertOk();
        $this->assertSame('QA Client Updated', $update->json('data.name'));

        $archive = $this->withHeaders($this->headers())->putJson("/api/v1/clients/{$id}", [
            'is_deleted' => true,
        ]);
        $archive->assertOk();

        $deleted = $this->withHeaders($this->headers())->deleteJson("/api/v1/clients/{$id}");
        $deleted->assertStatus(200);
    }

    public function test_project_create_update_and_list_with_filter(): void
    {
        $create = $this->withHeaders($this->headers())->postJson('/api/v1/projects', [
            'name' => 'QA Project',
            'client_id' => $this->client->hashed_id,
            'budgeted_hours' => 10,
        ]);
        $create->assertOk();
        $projectId = $create->json('data.id');

        $update = $this->withHeaders($this->headers())->putJson("/api/v1/projects/{$projectId}", [
            'name' => 'QA Project Renamed',
        ]);
        $update->assertOk();

        $list = $this->withHeaders($this->headers())->getJson('/api/v1/projects?per_page=5&sort=name|asc');
        $list->assertOk();
        $this->assertGreaterThanOrEqual(1, count($list->json('data')));
    }

    public function test_project_edit_rejects_stale_content_even_with_same_timestamp(): void
    {
        $created = $this->withHeaders($this->headers())->postJson('/api/v1/projects', [
            'name' => 'Concurrent QA Project',
            'client_id' => $this->client->hashed_id,
            'budgeted_hours' => 10,
        ])->assertOk();
        $id = $created->json('data.id');
        $version = $created->json('data.oday_record_version');
        $this->assertMatchesRegularExpression('/^[a-f0-9]{64}$/', $version);
        $saved = $this->withHeaders($this->headers())->putJson("/api/v1/projects/{$id}", [
            'name' => 'First device',
            'expected_record_version' => $version,
        ])->assertOk();
        $this->assertNotSame($version, $saved->json('data.oday_record_version'));

        $this->withHeaders($this->headers())->putJson("/api/v1/projects/{$id}", [
            'name' => 'Stale second device',
            'expected_record_version' => $version,
        ])->assertStatus(409)->assertJsonPath('code', 'record_version_conflict');
        $this->withHeaders($this->headers())->getJson("/api/v1/projects/{$id}")
            ->assertOk()->assertJsonPath('data.name', 'First device');
    }
}