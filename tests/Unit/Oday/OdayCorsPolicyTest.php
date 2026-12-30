<?php

namespace Tests\Unit\Oday;

use App\Services\Oday\OdayCorsPolicy;
use Illuminate\Support\Facades\Config;
use Tests\TestCase;

class OdayCorsPolicyTest extends TestCase
{
    public function test_rejects_unknown_origin_when_allowlist_set(): void
    {
        Config::set('oday.cors.origins', 'https://oday-os-two.vercel.app');
        Config::set('oday.dashboard_url', '');
        Config::set('oday.cors.allow_oday_scheme', true);
        Config::set('oday.cors.allow_null_origin', false);

        $this->assertSame(
            'https://oday-os-two.vercel.app',
            OdayCorsPolicy::resolveAllowedOrigin('https://oday-os-two.vercel.app')
        );
        $this->assertNull(OdayCorsPolicy::resolveAllowedOrigin('https://evil.example'));
    }

    public function test_oday_scheme_allowed_when_enabled(): void
    {
        Config::set('oday.cors.origins', '');
        Config::set('oday.dashboard_url', 'https://oday-os-two.vercel.app');
        Config::set('oday.cors.allow_oday_scheme', true);

        $this->assertSame('oday://index.html', OdayCorsPolicy::resolveAllowedOrigin('oday://index.html'));
    }

    public function test_wildcard_when_no_allowlist_in_non_production(): void
    {
        Config::set('oday.cors.origins', '');
        Config::set('oday.dashboard_url', '');
        Config::set('oday.cors.allow_oday_scheme', false);
        Config::set('oday.cors.allow_null_origin', false);

        $this->assertSame('*', OdayCorsPolicy::resolveAllowedOrigin('https://anything.test'));
    }

    public function test_production_denies_when_no_allowlist(): void
    {
        $this->app['env'] = 'production';
        Config::set('oday.cors.origins', '');
        Config::set('oday.dashboard_url', '');
        Config::set('oday.cors.allow_oday_scheme', false);
        Config::set('oday.cors.allow_null_origin', false);

        $this->assertNull(OdayCorsPolicy::resolveAllowedOrigin('https://oday-os-two.vercel.app'));
    }
}