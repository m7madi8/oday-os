<?php

namespace Tests\Feature\Oday;

use App\Models\CompanyToken;
use Tests\MockAccountData;
use Tests\TestCase;

class MobileSessionRevocationTest extends TestCase
{
    use MockAccountData;

    protected function setUp(): void
    {
        parent::setUp();
        $this->makeTestData();
    }

    public function test_logout_revokes_only_the_current_session_token(): void
    {
        $session = new CompanyToken();
        $session->user_id = $this->user->id;
        $session->company_id = $this->company->id;
        $session->account_id = $this->account->id;
        $session->name = 'oday-session:test-device';
        $session->token = str_repeat('a', 64);
        $session->is_system = true;
        $session->save();

        $other = new CompanyToken();
        $other->user_id = $this->user->id;
        $other->company_id = $this->company->id;
        $other->account_id = $this->account->id;
        $other->name = 'oday-session:other-device';
        $other->token = str_repeat('b', 64);
        $other->is_system = true;
        $other->save();

        $this->withHeaders([
            'X-API-SECRET' => config('ninja.api_secret'),
            'X-API-TOKEN' => $session->token,
        ])->postJson('/api/oday/mobile/logout')->assertOk();

        $this->assertNull(CompanyToken::query()->where('token', $session->token)->first());
        $this->assertNotNull(CompanyToken::query()->where('token', $other->token)->first());

        $this->withHeaders([
            'X-API-SECRET' => config('ninja.api_secret'),
            'X-API-TOKEN' => $session->token,
        ])->getJson('/api/oday/mobile/session')->assertStatus(403);

        $this->withHeaders([
            'X-API-SECRET' => config('ninja.api_secret'),
            'X-API-TOKEN' => $other->token,
        ])->getJson('/api/oday/mobile/session')->assertOk();
    }
}
