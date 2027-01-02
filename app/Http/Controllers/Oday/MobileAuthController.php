<?php

/**
 * نظام عدي أبو ضحى — مصادقة الجوال عبر توكن Invoice Ninja.
 */

namespace App\Http\Controllers\Oday;

use App\Events\User\UserLoggedIn;
use App\Http\Controllers\Controller;
use App\Jobs\Company\CreateCompanyToken;
use App\Libraries\MultiDB;
use App\Models\CompanyToken;
use App\Models\CompanyUser;
use App\Models\User;
use App\Utils\Ninja;
use App\Utils\Traits\MakesHash;
use App\Utils\TruthSource;
use App\Services\Oday\Security\AccountSecurity;
use Illuminate\Support\Facades\DB;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use PragmaRX\Google2FA\Google2FA;

class MobileAuthController extends Controller
{
    use MakesHash;

    public function precheck(Request $request): JsonResponse
    {
        $request->validate([
            'email' => 'required|string|max:255',
        ]);

        // Never disclose account existence or MFA status before password proof.
        return response()->json(['methods' => ['password'], 'totp_required' => false]);
    }

    public function login(Request $request): JsonResponse
    {
        $request->validate([
            'email' => 'required|string|max:255',
            'password' => 'required|string|max:1000',
            'one_time_password' => 'nullable|string|max:32',
            'enroll_mfa' => 'nullable|boolean',
        ]);

        $user = $this->findOfficeUser((string) $request->input('email'));

        if (!$user) {
            // Equivalent expensive check for unknown identifiers.
            Hash::check((string) $request->input('password'), '$2y$10$PTB2ZjeS2vPxSqVJV55OqOfO0kVMkqLdyQde18MR.ybtpDZOOJlwi');
            app(AccountSecurity::class)->event(null, 'login_failed', false);
            return response()->json(['message' => 'بيانات الدخول غير صحيحة'], 401);
        }
        $security = app(AccountSecurity::class);
        if ($security->account($user->id)) {
            return DB::transaction(function () use ($request, $user, $security) {
                $managed = DB::table('oday_security_accounts')->where('user_id', $user->id)->lockForUpdate()->first();
                return $this->authenticate($request, $user->fresh(), $security, $managed);
            });
        }
        return $this->authenticate($request, $user, $security, null);
    }

    private function authenticate(Request $request, User $user, AccountSecurity $security, ?object $managed): JsonResponse
    {
        if (! Hash::check((string) $request->input('password'), (string) $user->password)) {
            $security->event($managed, 'login_failed', false);
            return response()->json(['message' => 'بيانات الدخول غير صحيحة'], 401);
        }
        if ($managed && $managed->must_set_password) {
            return response()->json(['message' => 'يرجى تعيين كلمة المرور من رابط البريد الإلكتروني.', 'activation_required' => true], 403);
        }
        if ($managed && $managed->role === 'support' && !$user->google_2fa_secret) {
            if ($request->boolean('enroll_mfa')) {
                $codes = $security->finishMfa($user, (string) $request->input('one_time_password'));
                if (!$codes) return response()->json(['message' => 'رمز التحقق غير صحيح'], 422);
                // No session until the next login with MFA.
                return response()->json(['mfa_enrolled' => true, 'recovery_codes' => $codes], 409)->header('Cache-Control', 'no-store');
            }
            return response()->json([
                'message' => 'يلزم إعداد المصادقة الثنائية.',
                'mfa_setup_required' => true, 'secret' => $security->startMfa($user),
            ], 409)->header('Cache-Control', 'no-store');
        }

        if ($user->google_2fa_secret) {
            $otp = (string) $request->input('one_time_password', '');
            if ($otp === '') {
                return response()->json([
                    'message' => 'رمز التحقق مطلوب',
                    'totp_required' => true,
                ], 400);
            }

            $google2fa = new Google2FA();
            if (! ($managed ? $security->verifyMfa($user, $otp) : $google2fa->verifyKey(decrypt($user->google_2fa_secret), $otp))) {
                $security->event($managed, 'mfa_failed', false);
                return response()->json(['message' => 'رمز التحقق غير صحيح'], 422);
            }
        }

        Auth::setUser($user);

        $companyUser = CompanyUser::query()
            ->where('user_id', $user->id)
            ->when($managed, fn ($query) => $query->where('company_id', $managed->company_id))
            ->where('is_locked', false)
            ->first();

        if (! $companyUser) {
            return response()->json(['message' => 'المستخدم غير مرتبط بأي شركة'], 400);
        }

        $company = $companyUser->company;
        $user->setCompany($company);

        $token = (new CreateCompanyToken($company, $user, 'oday-session:'.bin2hex(random_bytes(8))))->handle();

        if (! $token) {
            return response()->json(['message' => 'تعذر إصدار رمز الدخول'], 500);
        }

        $returnedToken = $managed ? $security->session($user, $company->id, $token, $request) : $token->token;
        $security->event($managed, 'login_success', true, $token->id);
        $truth = app()->make(TruthSource::class);
        $truth->setCompanyUser($companyUser);
        $truth->setUser($user);
        $truth->setCompany($company);
        $truth->setCompanyToken($token);

        event(new UserLoggedIn($user, $company, Ninja::eventVars($user->id)));

        $settings = $company->settings;

        return response()->json([
            'token' => $returnedToken,
            'user' => [
                'id' => $this->encodePrimaryKey($user->id),
                'email' => $user->email,
                'first_name' => $user->first_name ?: '',
                'last_name' => $user->last_name ?: '',
                'role' => $managed->role ?? null,
                'is_admin' => $managed && $managed->role === 'support' ? false : (bool) $companyUser->is_admin,
                'is_owner' => $managed && $managed->role === 'support' ? false : (bool) $companyUser->is_owner,
                'permissions' => $managed && $managed->role === 'support' ? '' : (string) ($companyUser->permissions ?: ''),
            ],
            'company' => [
                'id' => $this->encodePrimaryKey($company->id),
                'name' => (string) ($settings->name ?: $company->present()->name()),
                'currency_id' => (string) ($settings->currency_id ?? '1'),
            ],
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $security = app(AccountSecurity::class);
        $managed = $security->account(auth()->id());
        if ($managed) {
            $token = app(TruthSource::class)->getCompanyToken();
            $security->revokeSession(auth()->id(), $token->id);
            $security->event($managed, 'session_revoked', true, $token->id);
            return response()->json(['message' => 'تم تسجيل الخروج']);
        }
        $presented = (string) $request->header('X-API-TOKEN', '');
        if ($presented !== '') {
            $token = CompanyToken::query()->where('token', $presented)->first();
            if ($token && str_starts_with((string) $token->name, 'oday-session:')) {
                $token->delete();
            }
        }

        return response()->json(['message' => 'تم تسجيل الخروج']);
    }

    public function session(): JsonResponse
    {
        /** @var User $user */
        $user = auth()->user();
        $managed = app(AccountSecurity::class)->account($user->id);
        $company = $user->company();
        $companyUser = $user->co_user();
        $settings = $company->settings;

        return response()->json([
            'user' => [
                'id' => $this->encodePrimaryKey($user->id),
                'email' => $user->email,
                'first_name' => $user->first_name ?: '',
                'last_name' => $user->last_name ?: '',
                'role' => $managed->role ?? null,
                'is_admin' => $managed && $managed->role === 'support' ? false : (bool) $companyUser->is_admin,
                'is_owner' => $managed && $managed->role === 'support' ? false : (bool) $companyUser->is_owner,
                'permissions' => $managed && $managed->role === 'support' ? '' : (string) ($companyUser->permissions ?: ''),
            ],
            'company' => [
                'id' => $this->encodePrimaryKey($company->id),
                'name' => (string) ($settings->name ?: $company->present()->name()),
                'currency_id' => (string) ($settings->currency_id ?? '1'),
            ],
        ]);
    }

    private function findOfficeUser(string $identifier): ?User
    {
        $identifier = trim($identifier);
        if ($identifier === '') {
            return null;
        }

        $user = MultiDB::hasUser([
            'email' => $identifier,
            'is_deleted' => 0,
            'deleted_at' => null,
        ]);

        if ($user) {
            return $user;
        }

        if (str_contains($identifier, '@')) {
            return null;
        }

        $matchUsername = function () use ($identifier) {
            $matches = User::query()
                ->where('is_deleted', 0)
                ->whereNull('deleted_at')
                ->whereRaw("LOWER(email) LIKE ? ESCAPE '!'", [str_replace(['!', '%', '_'], ['!!', '!%', '!_'], strtolower($identifier)).'@%'])
                ->limit(2)->get();
            return $matches->count() === 1 ? $matches->first() : null;
        };

        if (! config('ninja.db.multi_db_enabled')) {
            return $matchUsername();
        }

        $current = config('database.default');
        foreach (MultiDB::$dbs as $db) {
            MultiDB::setDB($db);
            $found = $matchUsername();
            if ($found) {
                return $found;
            }
        }

        MultiDB::setDB($current);

        return null;
    }
}
