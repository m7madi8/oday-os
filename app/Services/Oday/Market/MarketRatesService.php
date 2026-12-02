<?php

namespace App\Services\Oday\Market;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class MarketRatesService
{
    public const TROY_OZ_GRAMS = 31.1034768;

    public const TIMEZONE = 'Asia/Hebron';

    private const CACHE_KEY = 'oday.market.snapshot.v3';

    private const LEGACY_CACHE_KEYS = [
        'oday.market.snapshot',
        'oday.market.snapshot.v2',
    ];

    private const LOCK_GOLD = 'oday.market.gold.lock';

    private const LOCK_FX = 'oday.market.fx.lock';

    private const SNAPSHOT_SCHEMA = 3;

    /** Supported fiat codes excluding ILS (bridge). GBP intentionally omitted. */
    private const FX_CODES = [
        'USD' => 'الدولار الأمريكي',
        'EUR' => 'اليورو',
        'JOD' => 'الدينار الأردني',
    ];

    private const SYMBOLS = [
        'USD' => '$',
        'EUR' => '€',
        'JOD' => 'JD',
        'ILS' => '₪',
        'XAU' => 'Au',
    ];

    private const CONVERTER_CURRENCIES = ['USD', 'ILS', 'EUR', 'JOD'];

    private const SOURCE_LABELS = [
        'bank_of_israel' => 'بنك إسرائيل',
        'frankfurter' => 'Frankfurter (ECB)',
        'bank_of_israel+frankfurter' => 'بنك إسرائيل + Frankfurter',
        'gold-api.com' => 'gold-api.com',
    ];

    /**
     * @return array<string, mixed>
     */
    public function snapshotForClient(bool $allowLazyGoldRefresh = true): array
    {
        $this->purgeLegacyCaches();

        $snapshot = $this->readSnapshot();
        $fxTtl = (int) config('oday.market.fx_cache_seconds', 3600);
        $goldTtl = (int) config('oday.market.gold_cache_seconds', 60);

        if ($snapshot === null || ! $this->isUsableSnapshot($snapshot)) {
            $snapshot = $this->refreshAll(false);
        }

        $now = now();
        $fxFetched = $this->parseTime($snapshot['fxFetchedAt'] ?? null);
        $goldFetched = $this->parseTime($snapshot['gold']['fetchedAt'] ?? null);

        if ($allowLazyGoldRefresh && ($goldFetched === null || $goldFetched->diffInSeconds($now) >= $goldTtl)) {
            $snapshot = $this->refreshGold($snapshot);
        }

        if ($fxFetched === null || $fxFetched->diffInSeconds($now) >= $fxTtl) {
            $refreshed = $this->refreshFx($snapshot);
            if ($refreshed !== null) {
                $snapshot = $refreshed;
            }
        }

        return $this->present($snapshot);
    }

    /**
     * @return array<string, mixed>
     */
    public function refreshAll(bool $forceGold = true): array
    {
        $this->purgeLegacyCaches();

        $current = $this->readSnapshot() ?? $this->emptySnapshot();

        $fx = $this->refreshFx($current);
        $snapshot = $fx ?? $current;

        if ($forceGold || empty($snapshot['gold']['xauUsdPerOz'])) {
            $snapshot = $this->refreshGold($snapshot);
        }

        return $this->present($snapshot);
    }

    public function refreshGoldOnly(): void
    {
        $current = $this->readSnapshot() ?? $this->emptySnapshot();
        $this->refreshGold($current);
    }

    /**
     * Invalidate obsolete market snapshots without touching unrelated caches.
     */
    public function invalidateMarketCaches(): void
    {
        Cache::forget(self::CACHE_KEY);
        foreach (self::LEGACY_CACHE_KEYS as $key) {
            Cache::forget($key);
        }

        $path = $this->snapshotPath();
        if (File::exists($path)) {
            File::delete($path);
        }
    }

    /**
     * @param  array<string, mixed>  $previous
     * @return array<string, mixed>|null null when refresh failed and no merge possible
     */
    public function refreshFx(array $previous): ?array
    {
        $lock = Cache::lock(self::LOCK_FX, 30);
        if (! $lock->get()) {
            return $previous ?: null;
        }

        try {
            $merged = $previous ?: $this->emptySnapshot();
            $merged['lastFxAttemptAt'] = now()->toIso8601String();

            $fromBoi = $this->fetchBankOfIsrael();
            $fromFrankfurter = $this->fetchFrankfurterFallback();

            $ilsPerUnit = [];
            $changes = [];
            $publishedAt = null;
            $sources = [];

            if ($fromBoi !== null) {
                $ilsPerUnit = array_merge($ilsPerUnit, $fromBoi['ilsPerUnit']);
                $changes = array_merge($changes, $fromBoi['changes']);
                $publishedAt = $fromBoi['publishedAt'];
                $sources[] = 'bank_of_israel';
            }

            foreach (self::FX_CODES as $code => $_) {
                if (isset($ilsPerUnit[$code]) && $ilsPerUnit[$code] > 0) {
                    continue;
                }
                if (isset($fromFrankfurter['ilsPerUnit'][$code]) && $fromFrankfurter['ilsPerUnit'][$code] > 0) {
                    $ilsPerUnit[$code] = $fromFrankfurter['ilsPerUnit'][$code];
                    if (! in_array('frankfurter', $sources, true)) {
                        $sources[] = 'frankfurter';
                    }
                    if ($publishedAt === null) {
                        $publishedAt = $fromFrankfurter['publishedAt'] ?? null;
                    }
                }
            }

            // Drop unsupported / removed codes (e.g. GBP) from any prior snapshot merge.
            $ilsPerUnit = array_intersect_key($ilsPerUnit, array_flip(array_keys(self::FX_CODES)));

            if (count($ilsPerUnit) < 2) {
                Log::warning('oday.market: insufficient FX providers', ['codes' => array_keys($ilsPerUnit)]);
                // Preserve any previous genuine rates; never invent replacements.
                $merged['fxError'] = true;
                $merged['lastFxErrorAt'] = now()->toIso8601String();
                $this->writeSnapshot($merged);

                return $merged;
            }

            $newPublished = $this->parseTime($publishedAt);
            $oldPublished = $this->parseTime($merged['fxPublishedAt'] ?? null);

            // Never let an older provider publication overwrite a newer valid snapshot.
            if (
                $oldPublished
                && $newPublished
                && $newPublished->lt($oldPublished)
                && $this->hasRequiredFx($merged['ilsPerUnit'] ?? [])
            ) {
                Log::warning('oday.market: rejected older FX publication', [
                    'incoming' => $publishedAt,
                    'existing' => $merged['fxPublishedAt'],
                ]);
                $merged['fxFetchedAt'] = now()->toIso8601String();
                $merged['fxError'] = false;
                $this->writeSnapshot($merged);

                return $merged;
            }

            $ilsPerUnit['ILS'] = 1.0;

            $fxSource = match (true) {
                $sources === ['bank_of_israel'] => 'bank_of_israel',
                $sources === ['frankfurter'] => 'frankfurter',
                default => 'bank_of_israel+frankfurter',
            };

            $merged['ilsPerUnit'] = $ilsPerUnit;
            $merged['changePct'] = $changes;
            $merged['fxSource'] = $fxSource;
            $merged['fxPublishedAt'] = $publishedAt;
            $merged['fxFetchedAt'] = now()->toIso8601String();
            $merged['fxError'] = false;
            $merged['schemaVersion'] = self::SNAPSHOT_SCHEMA;

            $this->writeSnapshot($merged);

            return $merged;
        } finally {
            $lock->release();
        }
    }

    /**
     * @param  array<string, mixed>  $previous
     * @return array<string, mixed>
     */
    public function refreshGold(array $previous): array
    {
        $lock = Cache::lock(self::LOCK_GOLD, 15);
        if (! $lock->get()) {
            return $previous;
        }

        try {
            $previous = $previous ?: $this->emptySnapshot();
            $previous['lastGoldAttemptAt'] = now()->toIso8601String();

            $gold = $this->fetchGoldSpot();
            if ($gold === null) {
                $previous['goldError'] = true;
                $previous['lastGoldErrorAt'] = now()->toIso8601String();
                $this->writeSnapshot($previous);

                return $previous;
            }

            $newPublished = $this->parseTime($gold['publishedAt'] ?? null);
            $oldPublished = $this->parseTime($previous['gold']['publishedAt'] ?? null);
            $oldPrice = (float) ($previous['gold']['xauUsdPerOz'] ?? 0);

            if (
                $oldPrice > 0
                && $oldPublished
                && $newPublished
                && $newPublished->lt($oldPublished)
            ) {
                Log::warning('oday.market: rejected older gold publication', [
                    'incoming' => $gold['publishedAt'],
                    'existing' => $previous['gold']['publishedAt'],
                ]);
                $previous['goldError'] = false;
                $previous['gold']['fetchedAt'] = now()->toIso8601String();
                $this->writeSnapshot($previous);

                return $previous;
            }

            $ilsPerUsd = (float) ($previous['ilsPerUnit']['USD'] ?? 0);
            if ($ilsPerUsd <= 0) {
                $ilsPerUsd = (float) (($this->readSnapshot() ?? [])['ilsPerUnit']['USD'] ?? 0);
            }

            $xauUsd = (float) $gold['xauUsdPerOz'];
            $xauIls = $ilsPerUsd > 0 ? $xauUsd * $ilsPerUsd : null;

            $previous['gold'] = [
                'xauUsdPerOz' => $xauUsd,
                'xauIlsPerOz' => $xauIls,
                'usdPerGram24k' => $xauUsd / self::TROY_OZ_GRAMS,
                'ilsPerGram24k' => $xauIls !== null ? $xauIls / self::TROY_OZ_GRAMS : null,
                'publishedAt' => $gold['publishedAt'],
                'fetchedAt' => now()->toIso8601String(),
                'source' => 'gold-api.com',
            ];
            $previous['goldError'] = false;
            $previous['schemaVersion'] = self::SNAPSHOT_SCHEMA;

            $this->writeSnapshot($previous);

            return $previous;
        } finally {
            $lock->release();
        }
    }

    /**
     * @return array{ilsPerUnit: array<string, float>, changes: array<string, float>, publishedAt: string|null}|null
     */
    private function fetchBankOfIsrael(): ?array
    {
        $url = (string) config('oday.market.boi_url', 'https://www.boi.org.il/PublicApi/GetExchangeRates');

        try {
            $response = $this->httpGet($url, [], 20);
            if (! $response->successful()) {
                return null;
            }

            $payload = $response->json();
            $rows = $payload['exchangeRates'] ?? [];
            if (! is_array($rows)) {
                return null;
            }

            $wanted = array_keys(self::FX_CODES);
            $ilsPerUnit = [];
            $changes = [];
            $publishedAt = null;

            foreach ($rows as $row) {
                if (! is_array($row)) {
                    continue;
                }
                $key = strtoupper((string) ($row['key'] ?? ''));
                if (! in_array($key, $wanted, true)) {
                    continue;
                }

                $unit = (float) ($row['unit'] ?? 1);
                if ($unit <= 0) {
                    continue;
                }

                $rawRate = (float) ($row['currentExchangeRate'] ?? 0);
                if ($rawRate <= 0) {
                    continue;
                }

                // BOI quotes ILS per `unit` foreign currency units.
                $ilsPerUnit[$key] = $rawRate / $unit;

                // currentChange is already a percentage (e.g. 0.03 => 0.03%). Do NOT multiply by 100.
                if (isset($row['currentChange']) && is_numeric($row['currentChange'])) {
                    $changes[$key] = round((float) $row['currentChange'], 4);
                }

                $rowPublished = $this->normalizeProviderTimestamp($row['lastUpdate'] ?? null);
                if ($rowPublished !== null) {
                    $publishedAt = $this->maxTimestamp($publishedAt, $rowPublished);
                }
            }

            if (count($ilsPerUnit) < 2) {
                return null;
            }

            return [
                'ilsPerUnit' => $ilsPerUnit,
                'changes' => $changes,
                'publishedAt' => $publishedAt,
            ];
        } catch (\Throwable $e) {
            Log::warning('oday.market: BOI fetch failed', ['message' => $e->getMessage()]);

            return null;
        }
    }

    /**
     * Secondary FX source for ECB currencies only (no JOD).
     *
     * @return array{ilsPerUnit: array<string, float>, publishedAt: string|null}|null
     */
    private function fetchFrankfurterFallback(): ?array
    {
        $baseUrl = rtrim((string) config('oday.market.frankfurter_url', 'https://api.frankfurter.app'), '/');
        // Frankfurter/ECB does not publish JOD — request only currencies it supports.
        $to = ['USD', 'EUR'];

        try {
            $response = $this->httpGet($baseUrl.'/latest', [
                'from' => 'ILS',
                'to' => implode(',', $to),
            ], 15);

            if (! $response->successful()) {
                return null;
            }

            $payload = $response->json();
            $rates = $payload['rates'] ?? [];
            if (! is_array($rates) || $rates === []) {
                return null;
            }

            $ilsPerUnit = [];
            foreach ($rates as $code => $perIls) {
                $code = strtoupper((string) $code);
                if (! isset(self::FX_CODES[$code])) {
                    continue;
                }
                $perIls = (float) $perIls;
                if ($perIls <= 0) {
                    continue;
                }
                $ilsPerUnit[$code] = 1 / $perIls;
            }

            if ($ilsPerUnit === []) {
                return null;
            }

            $publishedAt = null;
            if (! empty($payload['date'])) {
                $publishedAt = Carbon::parse((string) $payload['date'], self::TIMEZONE)
                    ->startOfDay()
                    ->toIso8601String();
            }

            return [
                'ilsPerUnit' => $ilsPerUnit,
                'publishedAt' => $publishedAt,
            ];
        } catch (\Throwable $e) {
            Log::warning('oday.market: Frankfurter fetch failed', ['message' => $e->getMessage()]);

            return null;
        }
    }

    /**
     * @return array{xauUsdPerOz: float, publishedAt: string|null}|null
     */
    private function fetchGoldSpot(): ?array
    {
        $url = rtrim((string) config('oday.market.gold_url', 'https://api.gold-api.com'), '/');

        try {
            $response = $this->httpGet($url.'/price/XAU', [], 15);
            if (! $response->successful()) {
                return null;
            }

            $payload = $response->json();
            $price = (float) ($payload['price'] ?? 0);
            if ($price <= 0) {
                return null;
            }

            return [
                'xauUsdPerOz' => $price,
                'publishedAt' => $this->normalizeProviderTimestamp($payload['updatedAt'] ?? null),
            ];
        } catch (\Throwable $e) {
            Log::warning('oday.market: gold-api fetch failed', ['message' => $e->getMessage()]);

            return null;
        }
    }

    /**
     * @param  array<string, mixed>  $query
     * @return \Illuminate\Http\Client\Response
     */
    private function httpGet(string $url, array $query = [], int $timeout = 20)
    {
        try {
            return $this->http()->timeout($timeout)->get($url, $query);
        } catch (\Throwable $e) {
            if (! $this->shouldRetryInsecureTls($e)) {
                throw $e;
            }

            Log::warning('oday.market: TLS verify failed; retrying insecurely in non-production only', [
                'url' => $url,
                'message' => $e->getMessage(),
            ]);

            return Http::acceptJson()
                ->withOptions(['verify' => false])
                ->timeout($timeout)
                ->get($url, $query);
        }
    }

    /**
     * @return \Illuminate\Http\Client\PendingRequest
     */
    private function http()
    {
        return Http::acceptJson()->withOptions([
            'verify' => $this->tlsVerifyOption(),
        ]);
    }

    /**
     * Resolve TLS verification for Windows/local hosts that lack a working default CA store.
     * Production keeps verification enabled (bool true or an explicit CA bundle path).
     *
     * @return bool|string
     */
    private function tlsVerifyOption(): bool|string
    {
        if (! (bool) config('oday.market.http_verify', true)) {
            return false;
        }

        $configured = trim((string) config('oday.market.ca_bundle', ''));
        if ($configured !== '' && is_file($configured)) {
            return $configured;
        }

        $candidates = [
            base_path('cacert.pem'),
            storage_path('certs/cacert.pem'),
        ];

        if (class_exists(\Composer\CaBundle\CaBundle::class)) {
            $candidates[] = \Composer\CaBundle\CaBundle::getSystemCaRootBundlePath();
        }

        foreach ($candidates as $path) {
            if (is_string($path) && $path !== '' && is_file($path)) {
                return $path;
            }
        }

        return true;
    }

    private function shouldRetryInsecureTls(\Throwable $e): bool
    {
        if (! app()->environment(['local', 'development'])) {
            return false;
        }

        $message = $e->getMessage();

        return str_contains($message, 'cURL error 60')
            || str_contains($message, 'SSL certificate')
            || str_contains($message, 'certificate verify failed');
    }

    /**
     * @return array<string, mixed>|null
     */
    private function readSnapshot(): ?array
    {
        $cached = Cache::get(self::CACHE_KEY);
        if (is_array($cached) && $this->isUsableSnapshot($cached)) {
            return $this->sanitizeSnapshot($cached);
        }

        $path = $this->snapshotPath();
        if (! File::exists($path)) {
            return null;
        }

        $decoded = json_decode((string) File::get($path), true);
        if (! is_array($decoded) || ! $this->isUsableSnapshot($decoded)) {
            return null;
        }

        $sanitized = $this->sanitizeSnapshot($decoded);
        Cache::put(self::CACHE_KEY, $sanitized, now()->addDays(7));

        return $sanitized;
    }

    /**
     * @param  array<string, mixed>  $snapshot
     */
    private function writeSnapshot(array $snapshot): void
    {
        $snapshot['schemaVersion'] = self::SNAPSHOT_SCHEMA;
        $snapshot = $this->sanitizeSnapshot($snapshot);

        Cache::put(self::CACHE_KEY, $snapshot, now()->addDays(7));

        $path = $this->snapshotPath();
        File::ensureDirectoryExists(dirname($path));
        File::put($path, json_encode($snapshot, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
    }

    private function snapshotPath(): string
    {
        return storage_path('app/oday/market-rates.json');
    }

    private function purgeLegacyCaches(): void
    {
        foreach (self::LEGACY_CACHE_KEYS as $key) {
            Cache::forget($key);
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function emptySnapshot(): array
    {
        return [
            'schemaVersion' => self::SNAPSHOT_SCHEMA,
            'ilsPerUnit' => ['ILS' => 1.0],
            'changePct' => [],
            'fxSource' => null,
            'fxPublishedAt' => null,
            'fxFetchedAt' => null,
            'fxError' => false,
            'gold' => null,
            'goldError' => false,
        ];
    }

    /**
     * @param  array<string, mixed>  $snapshot
     */
    private function isUsableSnapshot(array $snapshot): bool
    {
        if ((int) ($snapshot['schemaVersion'] ?? 0) < self::SNAPSHOT_SCHEMA) {
            // Allow upgrade path if genuine rates exist; otherwise force refresh.
            if (! $this->hasRequiredFx($snapshot['ilsPerUnit'] ?? [])) {
                return false;
            }
        }

        return $this->hasRequiredFx($snapshot['ilsPerUnit'] ?? [])
            || (is_array($snapshot['gold'] ?? null) && (float) ($snapshot['gold']['xauUsdPerOz'] ?? 0) > 0);
    }

    /**
     * @param  array<string, mixed>  $ilsPerUnit
     */
    private function hasRequiredFx(array $ilsPerUnit): bool
    {
        return (float) ($ilsPerUnit['USD'] ?? 0) > 0;
    }

    /**
     * @param  array<string, mixed>  $snapshot
     * @return array<string, mixed>
     */
    private function sanitizeSnapshot(array $snapshot): array
    {
        $ils = $snapshot['ilsPerUnit'] ?? [];
        if (! is_array($ils)) {
            $ils = [];
        }

        $allowed = array_merge(array_keys(self::FX_CODES), ['ILS']);
        $ils = array_intersect_key($ils, array_flip($allowed));
        $ils['ILS'] = 1.0;
        $snapshot['ilsPerUnit'] = $ils;

        $changes = $snapshot['changePct'] ?? [];
        if (is_array($changes)) {
            $snapshot['changePct'] = array_intersect_key($changes, self::FX_CODES);
        } else {
            $snapshot['changePct'] = [];
        }

        return $snapshot;
    }

    /**
     * @param  array<string, mixed>  $snapshot
     * @return array<string, mixed>
     */
    private function present(array $snapshot): array
    {
        $snapshot = $this->sanitizeSnapshot($snapshot);
        $ilsPerUnit = $snapshot['ilsPerUnit'] ?? [];
        $changes = $snapshot['changePct'] ?? [];
        $gold = is_array($snapshot['gold'] ?? null) ? $snapshot['gold'] : null;

        $hasFx = $this->hasRequiredFx($ilsPerUnit);
        $hasGold = is_array($gold) && (float) ($gold['xauUsdPerOz'] ?? 0) > 0;

        [$status, $statusLabel] = $this->resolveStatus($snapshot, $hasFx, $hasGold);

        $quotes = [];
        foreach (self::FX_CODES as $code => $nameAr) {
            $rate = (float) ($ilsPerUnit[$code] ?? 0);
            if ($rate <= 0) {
                $quotes[] = [
                    'code' => $code,
                    'nameAr' => $nameAr,
                    'symbol' => self::SYMBOLS[$code] ?? $code,
                    'ilsPerUnit' => null,
                    'displayRate' => null,
                    'changePct' => null,
                    'unavailable' => true,
                    'unavailableLabel' => 'السعر غير متاح حاليا',
                ];
                continue;
            }

            // Only expose provider-supplied daily change; never fabricate.
            $changePct = null;
            if (isset($changes[$code]) && is_numeric($changes[$code])) {
                $changePct = round((float) $changes[$code], 2);
            }

            $quotes[] = [
                'code' => $code,
                'nameAr' => $nameAr,
                'symbol' => self::SYMBOLS[$code] ?? $code,
                'ilsPerUnit' => round($rate, 6),
                'displayRate' => round($rate, 4),
                'changePct' => $changePct,
                'unavailable' => false,
            ];
        }

        if ($hasGold) {
            $quotes[] = [
                'code' => 'XAU',
                'nameAr' => 'أونصة الذهب',
                'symbol' => self::SYMBOLS['XAU'],
                'ilsPerUnit' => null,
                'displayRate' => round((float) $gold['xauUsdPerOz'], 2),
                'rateUnit' => 'USD/oz',
                'changePct' => null,
                'unavailable' => false,
            ];
        }

        $fxSource = $snapshot['fxSource'] ?? null;
        $goldSource = $hasGold ? ($gold['source'] ?? 'gold-api.com') : null;

        return [
            'status' => $status,
            'statusLabel' => $statusLabel,
            'fxSource' => $fxSource,
            'fxSourceLabel' => $fxSource ? (self::SOURCE_LABELS[$fxSource] ?? $fxSource) : null,
            'goldSource' => $goldSource,
            'goldSourceLabel' => $goldSource ? (self::SOURCE_LABELS[$goldSource] ?? $goldSource) : null,
            'fxPublishedAt' => $snapshot['fxPublishedAt'] ?? null,
            'fxFetchedAt' => $snapshot['fxFetchedAt'] ?? null,
            'lastFxAttemptAt' => $snapshot['lastFxAttemptAt'] ?? null,
            'goldPublishedAt' => $hasGold ? ($gold['publishedAt'] ?? null) : null,
            'goldFetchedAt' => $hasGold ? ($gold['fetchedAt'] ?? null) : null,
            'displayTimezone' => self::TIMEZONE,
            'quotes' => $quotes,
            'ilsPerUnit' => $hasFx ? $ilsPerUnit : ['ILS' => 1.0],
            'gold' => $hasGold ? $gold : null,
            'goldDisclaimerAr' => 'الأسعار التقديرية لقيمة المعدن الخام فقط، دون مصنعية أو هامش تاجر أو ضريبة.',
            'converterCurrencies' => self::CONVERTER_CURRENCIES,
            'troyOzGrams' => self::TROY_OZ_GRAMS,
            'unavailableLabel' => 'السعر غير متاح حاليا',
        ];
    }

    /**
     * @param  array<string, mixed>  $snapshot
     * @return array{0: string, 1: string}
     */
    private function resolveStatus(array $snapshot, bool $hasFx, bool $hasGold): array
    {
        if (! $hasFx && ! $hasGold) {
            return ['error', 'السعر غير متاح'];
        }

        $fxError = ! empty($snapshot['fxError']);
        $goldError = ! empty($snapshot['goldError']);

        $fxPublished = $this->parseTime($snapshot['fxPublishedAt'] ?? null);
        $goldPublished = $this->parseTime($snapshot['gold']['publishedAt'] ?? null);

        $fxFreshness = $this->classifyFxPublicationFreshness($fxPublished);
        $goldFreshness = $this->classifyGoldPublicationFreshness($goldPublished);

        // Publication age wins over fetch success: months-old prints are never "محدث".
        if ($hasFx && $fxFreshness === 'stale') {
            return ['stale', 'بيانات قديمة'];
        }

        if ($hasGold && ! $hasFx && $goldFreshness === 'stale') {
            return ['stale', 'بيانات قديمة'];
        }

        // Provider outage while retaining genuine recent/official prices.
        if (($fxError && $hasFx) || ($goldError && $hasGold && ! $hasFx) || ($fxError && $goldError)) {
            return ['error', 'تعذر تحديث الأسعار'];
        }

        if ($hasFx) {
            if ($fxFreshness === 'fresh') {
                return ['fresh', 'محدث'];
            }
            if ($fxFreshness === 'official') {
                return ['official', 'آخر سعر رسمي متاح'];
            }
        }

        if ($hasGold && ! $hasFx) {
            if ($goldFreshness === 'fresh') {
                return ['fresh', 'محدث'];
            }
            if ($goldFreshness === 'official') {
                return ['official', 'آخر سعر رسمي متاح'];
            }
        }

        return ['error', 'تعذر تحديث الأسعار'];
    }

    private function classifyFxPublicationFreshness(?Carbon $published): string
    {
        if ($published === null) {
            return 'unknown';
        }

        $now = Carbon::now(self::TIMEZONE);
        $publishedLocal = $published->copy()->timezone(self::TIMEZONE);

        // Same calendar day in Asia/Hebron → current official print.
        if ($publishedLocal->isSameDay($now)) {
            return 'fresh';
        }

        $expectedLatest = $this->expectedLatestBoiBusinessDay($now);
        if ($publishedLocal->toDateString() === $expectedLatest->toDateString()) {
            return 'official';
        }

        // Allow short holiday gaps (up to 4 calendar days behind expected business day).
        if ($publishedLocal->diffInDays($expectedLatest) <= 4 && $publishedLocal->lte($expectedLatest)) {
            return 'official';
        }

        return 'stale';
    }

    private function classifyGoldPublicationFreshness(?Carbon $published): string
    {
        if ($published === null) {
            return 'unknown';
        }

        $ageMinutes = $published->diffInMinutes(now());
        if ($ageMinutes <= 30) {
            return 'fresh';
        }
        if ($ageMinutes <= 24 * 60) {
            return 'official';
        }

        return 'stale';
    }

    /**
     * BOI typically does not publish new FX on Fri/Sat (Asia/Hebron weekend).
     */
    private function expectedLatestBoiBusinessDay(Carbon $nowLocal): Carbon
    {
        $day = $nowLocal->copy()->startOfDay();

        // Sun–Thu are BOI business days (dayOfWeek: 0=Sun … 6=Sat).
        while (in_array($day->dayOfWeek, [Carbon::FRIDAY, Carbon::SATURDAY], true)) {
            $day->subDay();
        }

        return $day;
    }

    private function parseTime(mixed $value): ?Carbon
    {
        if ($value === null || $value === '') {
            return null;
        }

        try {
            return Carbon::parse((string) $value);
        } catch (\Throwable) {
            return null;
        }
    }

    private function normalizeProviderTimestamp(mixed $value): ?string
    {
        $parsed = $this->parseTime($value);

        return $parsed?->toIso8601String();
    }

    private function maxTimestamp(?string $current, string $candidate): string
    {
        if ($current === null) {
            return $candidate;
        }

        $a = $this->parseTime($current);
        $b = $this->parseTime($candidate);
        if ($a === null) {
            return $candidate;
        }
        if ($b === null) {
            return $current;
        }

        return $b->gt($a) ? $candidate : $current;
    }
}
