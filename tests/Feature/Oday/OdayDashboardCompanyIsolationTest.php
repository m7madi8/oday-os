<?php

namespace Tests\Feature\Oday;

use App\Models\Company;
use App\Models\CompanyToken;
use App\Models\OdayDashboardItem;
use App\Services\OdayDashboardStore;
use Illuminate\Support\Facades\Schema;
use Tests\MockAccountData;
use Tests\TestCase;

class OdayDashboardCompanyIsolationTest extends TestCase
{
    use MockAccountData;

    protected function setUp(): void
    {
        parent::setUp();
        config(['oday.dashboard.driver' => 'mysql']);
        $this->makeTestData();
    }

    public function test_dashboard_items_are_isolated_between_companies(): void
    {
        $other = Company::factory()->create(['account_id' => $this->account->id]);
        $this->assertNotSame((int) $other->id, (int) $this->company->id);
        if (Schema::hasTable('oday_dashboard_items')) {
            OdayDashboardItem::query()
                ->whereIn('company_id', [(int) $this->company->id, (int) $other->id])
                ->where('item_key', 'quick-notes')
                ->delete();
        }
        $store = app(OdayDashboardStore::class);
        $ts = (int) round(microtime(true) * 1000);

        $store->putForCompany((int) $this->company->id, 'quick-notes', '["A"]', $ts);
        $store->putForCompany((int) $other->id, 'quick-notes', '["B"]', $ts + 1);

        $tokenCompanyId = (int) CompanyToken::query()->where('token', $this->token)->value('company_id');
        $this->assertSame((int) $this->company->id, $tokenCompanyId);
        $this->assertSame('["A"]', $store->getForCompany((int) $this->company->id, 'quick-notes')['value'] ?? null);

        $headers = [
            'X-API-SECRET' => config('ninja.api_secret'),
            'X-API-TOKEN' => $this->token,
        ];

        $items = $this->withHeaders($headers)->getJson('/api/oday/mobile/items')->assertOk()->json('items');
        $this->assertSame('["A"]', $items['quick-notes']['value'] ?? null);

        $this->withHeaders($headers)
            ->putJson('/api/oday/mobile/items/quick-notes', [
                'value' => '["A2"]',
                'expected_updated_at' => $ts,
            ])
            ->assertOk()
            ->assertJsonPath('value', '["A2"]');

        $this->assertSame(
            '["B"]',
            $store->getForCompany((int) $other->id, 'quick-notes')['value'] ?? null
        );
    }

    public function test_stale_updated_at_returns_conflict(): void
    {
        $store = app(OdayDashboardStore::class);
        $store->putForCompany((int) $this->company->id, 'dashboard-settings', '{"x":1}', 100);

        $headers = [
            'X-API-SECRET' => config('ninja.api_secret'),
            'X-API-TOKEN' => $this->token,
        ];

        $this->withHeaders($headers)
            ->putJson('/api/oday/mobile/items/dashboard-settings', [
                'value' => '{"x":0}',
                'expected_updated_at' => 50,
            ])
            ->assertStatus(409)
            ->assertJsonPath('message', 'conflict')
            ->assertJsonPath('server_updated_at', 100);

        $this->withHeaders($headers)
            ->putJson('/api/oday/mobile/items/dashboard-settings', [
                'value' => '{"x":0}',
            ])
            ->assertStatus(409)
            ->assertJsonPath('code', 'expected_updated_at_required');
    }
}