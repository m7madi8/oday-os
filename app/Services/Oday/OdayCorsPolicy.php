<?php

namespace App\Services\Oday;

/**
 * CORS allowlist for ODAY web (Vercel) and Electron (oday:// / remote dashboard).
 */
final class OdayCorsPolicy
{
    /**
     * @return list<string>
     */
    public static function allowedOrigins(): array
    {
        $raw = (string) config('oday.cors.origins', '');
        $fromEnv = array_filter(array_map('trim', explode(',', $raw)));

        $origins = $fromEnv;

        $dashboard = rtrim((string) config('oday.dashboard_url', ''), '/');
        if ($dashboard !== '') {
            $origins[] = $dashboard;
        }

        return array_values(array_unique(array_filter($origins)));
    }

    public static function usesAllowlist(): bool
    {
        return self::allowedOrigins() !== [] || self::allowedOriginPatterns() !== [] || self::allowNullOrigin();
    }

    /**
     * @return list<string>
     */
    public static function allowedOriginPatterns(): array
    {
        $raw = (string) config('oday.cors.origin_patterns', '');
        $patterns = array_filter(array_map('trim', explode(',', $raw)));

        if (filter_var(config('oday.cors.allow_oday_scheme'), FILTER_VALIDATE_BOOL)) {
            $patterns[] = '#^oday://#i';
        }

        return array_values(array_unique($patterns));
    }

    public static function allowNullOrigin(): bool
    {
        return filter_var(config('oday.cors.allow_null_origin'), FILTER_VALIDATE_BOOL);
    }

    public static function resolveAllowedOrigin(?string $origin): ?string
    {
        if ($origin === null || $origin === '') {
            return self::allowNullOrigin() ? 'null' : null;
        }

        if (! self::usesAllowlist()) {
            return app()->environment('production') ? null : '*';
        }

        $allowed = self::allowedOrigins();
        if (in_array($origin, $allowed, true)) {
            return $origin;
        }

        foreach (self::allowedOriginPatterns() as $pattern) {
            if (@preg_match($pattern, $origin) === 1) {
                return $origin;
            }
        }

        return null;
    }
}