<?php

namespace Tests\Unit\Oday;

use App\Http\Middleware\RequireHttps;
use Illuminate\Http\Request;
use Tests\TestCase;

class RailwayHealthHttpsPolicyTest extends TestCase
{
    public function test_internal_health_probe_is_the_only_plain_http_exception(): void
    {
        config(['ninja.require_https' => true]);
        $middleware = new RequireHttps();
        $next = fn (Request $request) => response()->json(['allowed' => true]);

        foreach (['GET', 'HEAD'] as $method) {
            $response = $middleware->handle(
                Request::create('http://healthcheck.railway.app/api/oday/mobile/health', $method),
                $next
            );
            $this->assertSame(200, $response->getStatusCode());
        }

        foreach ([
            ['POST', '/api/oday/mobile/health'],
            ['GET', '/api/oday/mobile/health/other'],
            ['POST', '/api/oday/mobile/login'],
            ['POST', '/api/v1/oday/management/act'],
            ['GET', '/api/v1/clients'],
        ] as [$method, $path]) {
            $response = $middleware->handle(
                Request::create('http://healthcheck.railway.app'.$path, $method),
                $next
            );
            $this->assertSame(426, $response->getStatusCode());
        }

        $response = $middleware->handle(
            Request::create('https://oday-os-production.up.railway.app/api/v1/clients', 'GET'),
            $next
        );
        $this->assertSame(200, $response->getStatusCode());
    }
}
