<?php
/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2026. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */
namespace App\Http\Middleware;

use App\Services\Oday\OdayCorsPolicy;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Response;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;

class Cors
{
    private const ALLOW_HEADERS = 'X-CLIENT-PLATFORM,X-React,X-API-PASSWORD-BASE64,X-API-COMPANY-KEY,X-CLIENT-VERSION,X-API-TOKEN,X-API-PASSWORD,DNT,User-Agent,X-Requested-With,If-Modified-Since,Cache-Control,Content-Type,Content-Disposition,Range,X-CSRF-TOKEN,X-XSRF-TOKEN,X-LIVEWIRE,X-Socket-ID,sentry-trace,baggage';

    public function handle($request, Closure $next)
    {
        /** @var Request $request */
        $originHeader = $request->headers->get('Origin');
        $allowed = OdayCorsPolicy::resolveAllowedOrigin($originHeader);

        if ($request->getMethod() === 'OPTIONS') {
            return $this->preflight($allowed);
        }

        /** @var SymfonyResponse $response */
        $response = $next($request);

        if ($allowed !== null) {
            $response->headers->set('Access-Control-Allow-Origin', $allowed === 'null' ? 'null' : $allowed);
        }

        $response->headers->set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
        $response->headers->set('Access-Control-Allow-Headers', self::ALLOW_HEADERS);
        $response->headers->set('Access-Control-Expose-Headers', 'X-APP-VERSION,X-MINIMUM-CLIENT-VERSION,Content-Disposition');
        $response->headers->set('Vary', 'Origin', false);
        $response->headers->set('X-APP-VERSION', config('ninja.app_version'));
        $response->headers->set('X-MINIMUM-CLIENT-VERSION', config('ninja.minimum_client_version'));

        return $response;
    }

    private function preflight(?string $allowed): SymfonyResponse
    {
        if ($allowed === null) {
            return Response::make('Forbidden', 403);
        }

        $headers = [
            'Access-Control-Allow-Origin' => $allowed === 'null' ? 'null' : $allowed,
            'Access-Control-Allow-Methods' => 'POST, GET, OPTIONS, PUT, DELETE',
            'Access-Control-Allow-Headers' => self::ALLOW_HEADERS,
            'Vary' => 'Origin',
        ];

        return Response::make('OK', 200, $headers);
    }
}