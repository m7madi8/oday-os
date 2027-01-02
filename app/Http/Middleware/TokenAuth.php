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

use Closure;
use App\Services\Oday\Security\AccountSecurity;
use stdClass;
use App\Models\User;
use App\Utils\Ninja;
use App\Libraries\MultiDB;
use App\Utils\TruthSource;
use App\Models\CompanyToken;
use Illuminate\Http\Request;

class TokenAuth
{
    /**
     * Handle an incoming request.
     *
     * @param  Request  $request
     * @param Closure $next
     * @return mixed
     */
    public function handle($request, Closure $next)
    {

        if (config('ninja.db.multi_db_enabled')
           && $request->header('X-API-TOKEN')
            && ($company_token = MultiDB::getCompanyToken($request->header('X-API-TOKEN')))) {
        } elseif ($request->header('X-API-TOKEN') && ($company_token = CompanyToken::with([
            'user.account',
            'company',
            'account',
            'cu',
        ])->where(function ($query) use ($request) {
            $given = (string) $request->header('X-API-TOKEN');
            $query->where(function ($secure) use ($given) {
                $secure->where('name', 'like', AccountSecurity::TOKEN_PREFIX.'%')->where('token', hash('sha256', $given));
            })->orWhere(function ($legacy) use ($given) {
                $legacy->where('token', $given)->where(function ($name) {
                    $name->whereNull('name')->orWhere('name', 'not like', AccountSecurity::TOKEN_PREFIX.'%');
                });
            });
        })->first())) {
        } else {
            return response()->json(['message' => 'Invalid token'], 403);
        }

        $user = $company_token->user;

        $error = [
            'message' => 'User inactive',
            'errors' => new stdClass(),
        ];
        //user who once existed, but has been soft deleted
        if (! $user) {
            return response()->json($error, 403);
        }

        $security = app(AccountSecurity::class);
        $managed = $security->account($user->id);
        if (str_starts_with((string) $company_token->name, AccountSecurity::TOKEN_PREFIX) && (!$managed || !hash_equals((string) $company_token->token, hash('sha256', (string) $request->header('X-API-TOKEN'))))) {
            return response()->json(['message' => 'Invalid token'], 403);
        }
        if ($managed && (!$company_token->cu || $company_token->cu->is_locked || !$security->tokenAllowed($managed, $company_token))) {
            return response()->json(['message' => 'Invalid token'], 403);
        }
        if ($managed && !$security->routeAllowed($managed, $request)) {
            $security->event($managed, 'access_denied', false);
            return response()->json(['message' => 'لا صلاحية لهذا الإجراء'], 403);
        }

        if (Ninja::isHosted() && $company_token->is_system == 0 && ! $user->account->isPaid()) {
            $error = [
                'message' => 'Feature not available with free / unpaid account.',
                'errors' => new stdClass(),
            ];

            return response()->json($error, 403);
        }

        /*
        |
        | Necessary evil here: As we are authenticating on CompanyToken,
        | we need to link the company to the user manually. This allows
        | us to decouple a $user and their attached companies completely.
        |
        */
        $truth = app()->make(TruthSource::class);

        $truth->setCompanyUser($company_token->cu);
        $truth->setUser($company_token->user);
        $truth->setCompany($company_token->company);
        $truth->setCompanyToken($company_token);
        $truth->setPremiumHosted($company_token->account->isPremium());
        /*
        | This method binds the db to the jobs created using this
        | session
         */
        app('queue')->createPayloadUsing(function () use ($company_token) {
            return ['db' => $company_token->company->db];
        });

        //user who once existed, but has been soft deleted
        if (!$company_token->cu || $company_token->cu->is_locked) {
            $error = [
                'message' => 'User access locked',
                'errors' => new stdClass(),
            ];

            return response()->json($error, 403);
        }

        //stateless, don't remember the user.
        auth()->login($user, false);
        auth()->user()->setCompany($company_token->company);

        $response = $next($request);
        if ($managed && $request->isMethod('POST') && preg_match('#^api/backup/(run|restore|retry|settings|google/disconnect)(/|$)#', $request->path())) {
            $security->event($managed, 'backup_operation', $response->getStatusCode() < 400);
        }
        return $response;
    }
}
