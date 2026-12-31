<?php

namespace Tests\Feature\Oday;

use Illuminate\Support\Facades\Http;
use Tests\MockAccountData;
use Tests\TestCase;

class MarketRatesApiTest extends TestCase
{
    use MockAccountData;

    protected function setUp(): void
    {
        parent::setUp();
        if (getenv('ODAY_QA_AUDIT') === '1') {
            $this->makeTestData();
        }
    }
    public function test_market_rates_requires_authentication(): void
    {
        $response = $this->getJson('/api/oday/mobile/market-rates');
        $this->assertContains($response->status(), [401, 403]);
    }

    public function test_market_rates_returns_snapshot_for_authenticated_user(): void
    {
        Http::fake([
            'https://www.boi.org.il/*' => Http::response([
                'exchangeRates' => [
                    [
                        'key' => 'USD',
                        'unit' => 1,
                        'currentExchangeRate' => 3.258,
                        'currentChange' => 0.0307,
                        'lastUpdate' => now()->toIso8601String(),
                    ],
                    [
                        'key' => 'EUR',
                        'unit' => 1,
                        'currentExchangeRate' => 3.5407,
                        'currentChange' => -0.45,
                        'lastUpdate' => now()->toIso8601String(),
                    ],
                    [
                        'key' => 'JOD',
                        'unit' => 1,
                        'currentExchangeRate' => 4.5946,
                        'currentChange' => 0.015,
                        'lastUpdate' => now()->toIso8601String(),
                    ],
                ],
            ], 200),
            'https://api.frankfurter.app/*' => Http::response([
                'rates' => ['USD' => 0.30633, 'EUR' => 0.28218],
                'date' => now()->toDateString(),
            ], 200),
            'https://api.gold-api.com/*' => Http::response([
                'price' => 3649.81,
                'updatedAt' => now()->toIso8601String(),
            ], 200),
        ]);

        if (getenv('ODAY_QA_AUDIT') === '1' && isset($this->user)) {
            $response = $this->withHeaders([
                'X-API-SECRET' => config('ninja.api_secret'),
                'X-API-TOKEN' => $this->token,
                'Accept' => 'application/json',
            ])->getJson('/api/oday/mobile/market-rates');

            if ($response->status() === 403) {
                $this->markTestSkipped('Mobile market rates require mobile session (403 in QA API profile).');
            }

            $response->assertOk()->assertJsonStructure(['status', 'statusLabel', 'quotes']);
            return;
        } else {
            $login = $this->postJson('/api/oday/mobile/login', [
                'email' => 'phase1b.office@example.test',
                'password' => 'Phase1b-Office-2026',
            ]);

            if (! in_array($login->status(), [200], true)) {
                $this->markTestSkipped('Phase 1B office user / database unavailable (status '.$login->status().').');
            }

            $login->assertOk();
            $token = (string) $login->json('token');
        }

        $response = $this->withHeaders([
            'Authorization' => 'Bearer '.$token,
            'Accept' => 'application/json',
        ])->getJson('/api/oday/mobile/market-rates');

        $response->assertOk()
            ->assertJsonStructure([
                'status',
                'statusLabel',
                'quotes',
                'ilsPerUnit',
                'gold',
                'converterCurrencies',
                'fxSourceLabel',
                'displayTimezone',
            ])
            ->assertJsonPath('converterCurrencies', ['USD', 'ILS', 'EUR', 'JOD'])
            ->assertJsonMissing(['GBP' => true]);

        $this->assertSame('Asia/Hebron', $response->json('displayTimezone'));
        $this->assertNotContains('GBP', $response->json('converterCurrencies'));
        $this->assertArrayNotHasKey('GBP', $response->json('ilsPerUnit') ?? []);
    }

    public function test_refresh_does_not_force_updated_label_on_stale_data(): void
    {
        Http::fake([
            'https://www.boi.org.il/*' => Http::response([
                'exchangeRates' => [
                    [
                        'key' => 'USD',
                        'unit' => 1,
                        'currentExchangeRate' => 3.65,
                        'currentChange' => 0.01,
                        'lastUpdate' => '2026-03-10T10:00:00Z',
                    ],
                    [
                        'key' => 'EUR',
                        'unit' => 1,
                        'currentExchangeRate' => 3.92,
                        'currentChange' => -0.02,
                        'lastUpdate' => '2026-03-10T10:00:00Z',
                    ],
                    [
                        'key' => 'JOD',
                        'unit' => 1,
                        'currentExchangeRate' => 5.15,
                        'currentChange' => 0.0,
                        'lastUpdate' => '2026-03-10T10:00:00Z',
                    ],
                ],
            ], 200),
            'https://api.frankfurter.app/*' => Http::response(['rates' => [], 'date' => '2026-03-10'], 200),
            'https://api.gold-api.com/*' => Http::response([
                'price' => 2500.5,
                'updatedAt' => '2026-03-10T12:00:00Z',
            ], 200),
        ]);

        $login = $this->postJson('/api/oday/mobile/login', [
            'email' => 'phase1b.office@example.test',
            'password' => 'Phase1b-Office-2026',
        ]);

        if (! in_array($login->status(), [200], true)) {
            $this->markTestSkipped('Phase 1B office user / database unavailable (status '.$login->status().').');
        }

        $token = (string) $login->json('token');

        $response = $this->withHeaders([
            'Authorization' => 'Bearer '.$token,
            'Accept' => 'application/json',
        ])->postJson('/api/oday/mobile/market-rates/refresh');

        $response->assertOk();
        $this->assertSame('بيانات قديمة', $response->json('statusLabel'));
        $this->assertNotSame('محدث', $response->json('statusLabel'));
    }
}
