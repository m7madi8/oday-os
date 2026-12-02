<?php

namespace Tests\Unit\Oday;

use App\Services\Oday\Market\MarketRatesService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class MarketRatesServiceTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        app(MarketRatesService::class)->invalidateMarketCaches();
    }

    protected function tearDown(): void
    {
        Http::fake();
        app(MarketRatesService::class)->invalidateMarketCaches();
        parent::tearDown();
    }

    public function test_refresh_all_merges_boi_fx_and_gold_without_gbp(): void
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
                        'currentChange' => -0.4527,
                        'lastUpdate' => now()->toIso8601String(),
                    ],
                    [
                        'key' => 'GBP',
                        'unit' => 1,
                        'currentExchangeRate' => 4.245,
                        'currentChange' => -0.3,
                        'lastUpdate' => now()->toIso8601String(),
                    ],
                    [
                        'key' => 'JOD',
                        'unit' => 1,
                        'currentExchangeRate' => 4.5946,
                        'currentChange' => 0.0152,
                        'lastUpdate' => now()->toIso8601String(),
                    ],
                ],
            ], 200),
            'https://api.frankfurter.app/*' => Http::response([
                'amount' => 1.0,
                'base' => 'ILS',
                'date' => now()->toDateString(),
                'rates' => ['EUR' => 0.28218, 'USD' => 0.30633],
            ], 200),
            'https://api.gold-api.com/*' => Http::response([
                'price' => 3649.81,
                'updatedAt' => now()->toIso8601String(),
            ], 200),
        ]);

        $service = app(MarketRatesService::class);
        $payload = $service->refreshAll(true);

        $this->assertSame('محدث', $payload['statusLabel']);
        $this->assertSame('bank_of_israel', $payload['fxSource']);
        $this->assertSame(['USD', 'ILS', 'EUR', 'JOD'], $payload['converterCurrencies']);
        $this->assertFalse(in_array('GBP', $payload['converterCurrencies'], true));
        $this->assertArrayNotHasKey('GBP', $payload['ilsPerUnit']);

        $codes = array_column($payload['quotes'], 'code');
        $this->assertSame(['USD', 'EUR', 'JOD', 'XAU'], $codes);

        $usd = collect($payload['quotes'])->firstWhere('code', 'USD');
        $this->assertSame(3.258, $usd['displayRate']);
        // BOI currentChange is already a percentage — must not be ×100.
        $this->assertSame(0.03, $usd['changePct']);

        $this->assertSame(3649.81, $payload['gold']['xauUsdPerOz']);
        $this->assertNotNull($payload['gold']['ilsPerGram24k']);
        $this->assertSame('Asia/Hebron', $payload['displayTimezone']);
    }

    public function test_change_pct_not_fabricated_when_provider_omits_it(): void
    {
        Http::fake([
            'https://www.boi.org.il/*' => Http::response([
                'exchangeRates' => [
                    [
                        'key' => 'USD',
                        'unit' => 1,
                        'currentExchangeRate' => 3.26,
                        'lastUpdate' => now()->toIso8601String(),
                    ],
                    [
                        'key' => 'EUR',
                        'unit' => 1,
                        'currentExchangeRate' => 3.54,
                        'lastUpdate' => now()->toIso8601String(),
                    ],
                    [
                        'key' => 'JOD',
                        'unit' => 1,
                        'currentExchangeRate' => 4.59,
                        'lastUpdate' => now()->toIso8601String(),
                    ],
                ],
            ], 200),
            'https://api.frankfurter.app/*' => Http::response(['rates' => [], 'date' => now()->toDateString()], 200),
            'https://api.gold-api.com/*' => Http::response(['price' => 3600, 'updatedAt' => now()->toIso8601String()], 200),
        ]);

        $payload = app(MarketRatesService::class)->refreshAll(true);
        $usd = collect($payload['quotes'])->firstWhere('code', 'USD');
        $this->assertNull($usd['changePct']);
    }

    public function test_stale_publication_is_labeled_old_not_updated(): void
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

        $payload = app(MarketRatesService::class)->refreshAll(true);

        $this->assertSame('stale', $payload['status']);
        $this->assertSame('بيانات قديمة', $payload['statusLabel']);
        $this->assertNotSame('محدث', $payload['statusLabel']);
    }

    public function test_failed_providers_do_not_invent_prices(): void
    {
        Http::fake([
            'https://www.boi.org.il/*' => Http::response('nope', 500),
            'https://api.frankfurter.app/*' => Http::response('nope', 500),
            'https://api.gold-api.com/*' => Http::response('nope', 500),
        ]);

        $payload = app(MarketRatesService::class)->refreshAll(true);

        $this->assertSame('السعر غير متاح', $payload['statusLabel']);
        $this->assertNull($payload['gold']);
        $this->assertSame(['ILS' => 1.0], $payload['ilsPerUnit']);
        $this->assertTrue(collect($payload['quotes'])->every(
            static fn (array $row) => ! empty($row['unavailable']) || $row['code'] === 'XAU'
        ));
    }

    public function test_older_publication_cannot_overwrite_newer_snapshot(): void
    {
        $service = app(MarketRatesService::class);

        Http::fake([
            'https://www.boi.org.il/*' => Http::sequence()
                ->push([
                    'exchangeRates' => [
                        [
                            'key' => 'USD',
                            'unit' => 1,
                            'currentExchangeRate' => 3.26,
                            'currentChange' => 0.01,
                            'lastUpdate' => '2026-12-02T12:00:00Z',
                        ],
                        [
                            'key' => 'EUR',
                            'unit' => 1,
                            'currentExchangeRate' => 3.54,
                            'currentChange' => 0.0,
                            'lastUpdate' => '2026-12-02T12:00:00Z',
                        ],
                        [
                            'key' => 'JOD',
                            'unit' => 1,
                            'currentExchangeRate' => 4.59,
                            'currentChange' => 0.0,
                            'lastUpdate' => '2026-12-02T12:00:00Z',
                        ],
                    ],
                ], 200)
                ->push([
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
                            'currentChange' => 0.0,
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
            'https://api.frankfurter.app/*' => Http::response(['rates' => [], 'date' => '2026-12-02'], 200),
            'https://api.gold-api.com/*' => Http::response([
                'price' => 3649.81,
                'updatedAt' => '2026-12-02T12:00:00Z',
            ], 200),
        ]);

        $first = $service->refreshAll(true);
        $this->assertSame(3.26, $first['ilsPerUnit']['USD']);

        $second = $service->refreshAll(true);
        $this->assertSame(3.26, $second['ilsPerUnit']['USD']);
        $this->assertStringContainsString('2026-12-02', (string) $second['fxPublishedAt']);
    }

    public function test_legacy_cache_key_is_purged(): void
    {
        Cache::put('oday.market.snapshot', ['ilsPerUnit' => ['USD' => 3.65, 'ILS' => 1]], now()->addDay());

        Http::fake([
            'https://www.boi.org.il/*' => Http::response([
                'exchangeRates' => [
                    [
                        'key' => 'USD',
                        'unit' => 1,
                        'currentExchangeRate' => 3.258,
                        'currentChange' => 0.03,
                        'lastUpdate' => now()->toIso8601String(),
                    ],
                    [
                        'key' => 'EUR',
                        'unit' => 1,
                        'currentExchangeRate' => 3.54,
                        'currentChange' => 0.0,
                        'lastUpdate' => now()->toIso8601String(),
                    ],
                    [
                        'key' => 'JOD',
                        'unit' => 1,
                        'currentExchangeRate' => 4.59,
                        'currentChange' => 0.0,
                        'lastUpdate' => now()->toIso8601String(),
                    ],
                ],
            ], 200),
            'https://api.frankfurter.app/*' => Http::response(['rates' => [], 'date' => now()->toDateString()], 200),
            'https://api.gold-api.com/*' => Http::response([
                'price' => 3649.81,
                'updatedAt' => now()->toIso8601String(),
            ], 200),
        ]);

        $payload = app(MarketRatesService::class)->snapshotForClient(false);

        $this->assertFalse(Cache::has('oday.market.snapshot'));
        $this->assertSame(3.258, $payload['ilsPerUnit']['USD']);
    }
}
