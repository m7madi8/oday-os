<?php

namespace Tests\Feature\Oday;

use App\DataMapper\CompanySettings;
use App\Factory\CompanyUserFactory;
use App\Jobs\Company\CreateCompanyTaskStatuses;
use App\Jobs\Company\CreateCompanyToken;
use App\Models\Account;
use App\Models\Company;
use App\Models\User;
use PHPUnit\Framework\Attributes\WithoutProcessIsolation;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\MockAccountData;
use Tests\TestCase;
use App\Utils\Traits\MakesHash;

/**
 * Opt-in Phase 1C — multi-company API isolation on disposable DB only (e.g. oday_phase1b @ 3307).
 * Run with ODAY_PHASE1C=1 and DB_* aligned with the live isolated Laravel instance.
 */
#[WithoutProcessIsolation]
class Phase1cCompanyIsolationLiveTest extends TestCase
{
    use MakesHash;
    use MockAccountData;

    protected function setUp(): void
    {
        parent::setUp();
        if (getenv('ODAY_PHASE1C') !== '1') {
            $this->markTestSkipped('Phase 1C company isolation drill is opt-in (ODAY_PHASE1C=1).');
        }
    }

    public function test_two_companies_cannot_access_each_others_clients_or_projects(): void
    {
        $dbName = (string) DB::select('SELECT DATABASE() AS d')[0]->d;
        $this->assertSame('oday_phase1b', $dbName);

        $this->makeTestData();

        $runId = substr(md5((string) microtime(true)), 0, 8);
        $emailA = "phase1c-a-{$runId}@example.test";
        $passwordA = 'Phase1c-CompanyA-2026';
        $this->user->email = $emailA;
        $this->user->password = Hash::make($passwordA);
        $this->user->save();

        [$companyB, $userB, $tokenBPlain] = $this->spawnSecondCompanyTenant(
            "phase1c-b-{$runId}@example.test",
            'Phase1c-CompanyB-2026',
        );

        $invoiceRowsAfterSetup = (int) DB::table('invoices')->count();
        $paymentRowsAfterSetup = (int) DB::table('payments')->count();

        $loginA = $this->postJson('/api/oday/mobile/login', [
            'email' => $emailA,
            'password' => $passwordA,
        ]);
        $loginA->assertOk();
        $tokenA = (string) $loginA->json('token');
        $headersA = [
            'X-API-SECRET' => config('ninja.api_secret'),
            'X-API-TOKEN' => $tokenA,
        ];

        $loginB = $this->postJson('/api/oday/mobile/login', [
            'email' => $userB->email,
            'password' => 'Phase1c-CompanyB-2026',
        ]);
        $loginB->assertOk();
        $tokenB = (string) $loginB->json('token');
        $this->assertNotSame($tokenA, $tokenB);
        $headersB = [
            'X-API-SECRET' => config('ninja.api_secret'),
            'X-API-TOKEN' => $tokenB,
        ];

        $clientA = $this->withHeaders($headersA)->postJson('/api/v1/clients', [
            'name' => 'Phase1C Company A Client',
            'contacts' => [[
                'first_name' => 'ClientA',
                'email' => 'phase1c.clienta@example.test',
            ]],
        ]);
        $clientA->assertStatus(200);
        $clientAId = (string) $clientA->json('data.id');

        $projectA = $this->withHeaders($headersA)->postJson('/api/v1/projects', [
            'name' => 'Phase1C Company A Project',
            'client_id' => $clientAId,
            'budgeted_amount' => '75000.00',
        ]);
        $projectA->assertStatus(200);
        $projectAId = (string) $projectA->json('data.id');
        $projectAPk = $this->decodePrimaryKey($projectAId);

        $clientB = $this->withHeaders($headersB)->postJson('/api/v1/clients', [
            'name' => 'Phase1C Company B Client',
            'contacts' => [[
                'first_name' => 'ClientB',
                'email' => 'phase1c.clientb@example.test',
            ]],
        ]);
        $clientB->assertStatus(200);
        $clientBId = (string) $clientB->json('data.id');

        $projectB = $this->withHeaders($headersB)->postJson('/api/v1/projects', [
            'name' => 'Phase1C Company B Project',
            'client_id' => $clientBId,
            'budgeted_amount' => '25000.00',
        ]);
        $projectB->assertStatus(200);
        $projectBId = (string) $projectB->json('data.id');

        $this->withHeaders($headersA)->getJson("/api/v1/projects/{$projectAId}")
            ->assertOk()
            ->assertJsonPath('data.name', 'Phase1C Company A Project');

        $this->withHeaders($headersB)->getJson("/api/v1/projects/{$projectBId}")
            ->assertOk()
            ->assertJsonPath('data.name', 'Phase1C Company B Project');

        $crossAReadsB = $this->withHeaders($headersA)->getJson("/api/v1/projects/{$projectBId}");
        $this->assertContains($crossAReadsB->status(), [401, 403], 'Company A must not read Company B project');

        $crossBReadsA = $this->withHeaders($headersB)->getJson("/api/v1/projects/{$projectAId}");
        $this->assertContains($crossBReadsA->status(), [401, 403], 'Company B must not read Company A project');

        $crossBUpdatesA = $this->withHeaders($headersB)->putJson("/api/v1/projects/{$projectAId}", [
            'name' => 'Phase1C Hijack Attempt',
        ]);
        $this->assertContains($crossBUpdatesA->status(), [401, 403], 'Company B must not update Company A project');

        $rowAfterHijack = DB::table('projects')->where('id', $projectAPk)->first();
        $this->assertSame('Phase1C Company A Project', $rowAfterHijack->name);

        $crossBReadsClientA = $this->withHeaders($headersB)->getJson("/api/v1/clients/{$clientAId}");
        $this->assertContains($crossBReadsClientA->status(), [401, 403], 'Company B must not read Company A client');

        $listA = $this->withHeaders($headersA)->getJson('/api/v1/projects?per_page=200');
        $listA->assertOk();
        $namesA = collect($listA->json('data'))->pluck('name')->all();
        $this->assertContains('Phase1C Company A Project', $namesA);
        $this->assertNotContains('Phase1C Company B Project', $namesA);

        $listB = $this->withHeaders($headersB)->getJson('/api/v1/projects?per_page=200');
        $listB->assertOk();
        $namesB = collect($listB->json('data'))->pluck('name')->all();
        $this->assertContains('Phase1C Company B Project', $namesB);
        $this->assertNotContains('Phase1C Company A Project', $namesB);

        $this->withHeaders(['X-API-TOKEN' => 'invalid-phase1c-token'])
            ->getJson('/api/v1/projects')
            ->assertStatus(403);

        $this->assertSame(1, (int) DB::table('projects')
            ->where('company_id', $this->company->id)
            ->where('name', 'Phase1C Company A Project')
            ->count());

        $this->assertSame(1, (int) DB::table('projects')
            ->where('company_id', $companyB->id)
            ->where('name', 'Phase1C Company B Project')
            ->count());

        $this->assertSame((int) $this->company->id, (int) DB::table('projects')->where('id', $projectAPk)->value('company_id'));
        $this->assertSame((int) $companyB->id, (int) DB::table('projects')->where('id', $this->decodePrimaryKey($projectBId))->value('company_id'));

        $this->assertSame($invoiceRowsAfterSetup, (int) DB::table('invoices')->count());
        $this->assertSame($paymentRowsAfterSetup, (int) DB::table('payments')->count());
    }

    /**
     * @return array{0: Company, 1: User, 2: string}
     */
    private function spawnSecondCompanyTenant(string $email, string $plainPassword): array
    {
        $account = Account::factory()->create([
            'hosted_company_count' => 1000000,
        ]);

        $company = Company::factory()->create([
            'account_id' => $account->id,
        ]);

        $settings = CompanySettings::defaults();
        $settings->name = 'Phase1C Company B';
        $company->settings = $settings;
        $company->save();

        $user = User::factory()->create([
            'account_id' => $account->id,
            'email' => $email,
            'password' => Hash::make($plainPassword),
        ]);

        $companyUser = CompanyUserFactory::create($user->id, $company->id, $account->id);
        $companyUser->is_admin = true;
        $companyUser->is_owner = true;
        $companyUser->save();

        CreateCompanyTaskStatuses::dispatchSync($company, $user);

        $token = (new CreateCompanyToken($company, $user, 'Phase1C B'))->handle();
        $this->assertNotNull($token);

        return [$company, $user, (string) $token->token];
    }
}