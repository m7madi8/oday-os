<?php

namespace Tests\Feature\Oday;

use App\Models\User;
use PHPUnit\Framework\Attributes\WithoutProcessIsolation;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\MockAccountData;
use Tests\TestCase;

/**
 * Opt-in live drill for Phase 1B — HTTP + MySQL on an isolated database only.
 * Run with ODAY_PHASE1B=1 and DB_* pointing at the disposable database (e.g. oday_phase1b @ 3307).
 */
#[WithoutProcessIsolation]
class Phase1bLiveIntegrationTest extends TestCase
{
    use MockAccountData;

    protected function setUp(): void
    {
        parent::setUp();
        if (getenv('ODAY_PHASE1B') !== '1') {
            $this->markTestSkipped('Phase 1B live drill is opt-in (ODAY_PHASE1B=1).');
        }
    }

    public function test_mobile_login_health_and_project_crud_via_api(): void
    {
        $dbName = (string) DB::select('SELECT DATABASE() AS d')[0]->d;
        $this->assertSame('oday_phase1b', $dbName);

        $this->makeTestData();

        $runId = substr(md5((string) microtime(true)), 0, 8);
        $projectName = "Phase1B-Cross-{$runId}";
        $projectUpdated = "Phase1B-Updated-{$runId}";

        $email = 'phase1b.office@example.test';
        $password = 'Phase1b-Office-2026';
        $existing = User::query()->where('email', $email)->first();
        if ($existing && (int) $existing->id !== (int) $this->user->id) {
            $this->user = $existing;
            $this->company = $existing->companies()->first() ?? $this->company;
        } else {
            $this->user->email = $email;
        }
        $this->user->password = Hash::make($password);
        $this->user->save();

        $login = $this->postJson('/api/oday/mobile/login', [
            'email' => $email,
            'password' => $password,
        ]);
        $login->assertOk();
        $token = (string) $login->json('token');
        $this->assertNotSame('', $token);

        $this->getJson('/api/oday/mobile/health')->assertOk()->assertJsonPath('database', 'ok');

        $headers = ['X-API-TOKEN' => $token];

        $client = $this->withHeaders($headers)->postJson('/api/v1/clients', [
            'name' => 'Phase1B Test Client',
            'contacts' => [[
                'first_name' => 'Phase1B',
                'email' => 'phase1b.client@example.test',
            ]],
        ]);
        $client->assertStatus(200);
        $clientId = $client->json('data.id');
        $clientPk = $this->decodePrimaryKey((string) $clientId);

        $project = $this->withHeaders($headers)->postJson('/api/v1/projects', [
            'name' => $projectName,
            'client_id' => $clientId,
            'budgeted_amount' => '50000.00',
        ]);
        $project->assertStatus(200);
        $projectId = (string) $project->json('data.id');
        $projectPk = $this->decodePrimaryKey($projectId);

        $read = $this->withHeaders($headers)->getJson("/api/v1/projects/{$projectId}");
        $read->assertOk()->assertJsonPath('data.name', $projectName);

        $updated = $this->withHeaders($headers)->putJson("/api/v1/projects/{$projectId}", [
            'name' => $projectUpdated,
        ]);
        $updated->assertStatus(200);

        $reread = $this->withHeaders($headers)->getJson("/api/v1/projects/{$projectId}");
        $reread->assertOk()->assertJsonPath('data.name', $projectUpdated);

        $row = DB::table('projects')->where('id', $projectPk)->first();
        $this->assertNotNull($row);
        $this->assertSame($projectUpdated, $row->name);
        $this->assertSame($clientPk, (int) $row->client_id);
        $this->assertSame((int) $this->company->id, (int) $row->company_id);

        $namedCount = (int) DB::table('projects')
            ->where('company_id', $this->company->id)
            ->where('name', $projectUpdated)
            ->count();
        $this->assertSame(1, $namedCount);

        $this->withHeaders(['X-API-TOKEN' => 'invalid-phase1b-token'])
            ->getJson('/api/v1/projects')
            ->assertStatus(403);
    }
}