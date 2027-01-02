<?php

namespace App\Http\Controllers\Oday;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\Oday\Security\AccountSecurity;
use App\Utils\TruthSource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;

class AccountSecurityController extends Controller
{
    public function __construct(private AccountSecurity $security) {}

    private function managed(): object
    {
        $acct = $this->security->account(auth()->id());
        abort_unless($acct, 403);
        return $acct;
    }

    private function owner(): object
    {
        $acct = $this->managed();
        abort_unless($acct->role === 'owner', 403);
        return $acct;
    }

    private function passwordRules(): array
    {
        // Existing Invoice Ninja uses bcrypt; prevent silent 72-byte truncation.
        return ['required', 'string', 'min:12', 'confirmed', function ($attr, $value, $fail) {
            if (strlen($value) > 72) $fail('كلمة المرور يجب ألا تتجاوز 72 بايت.');
        }];
    }

    private function verifyCurrent(Request $request, User $user): void
    {
        abort_unless(Hash::check((string) $request->input('current_password'), $user->password), 422, 'كلمة المرور الحالية غير صحيحة.');
    }

    public function availability(): JsonResponse
    {
        return response()->json(['recovery_available' => $this->security->mailAvailable()]);
    }

    public function requestRecovery(Request $request): JsonResponse
    {
        $request->validate(['email' => 'required|email|max:255']);
        $user = User::query()->where('email', $request->input('email'))->where('is_deleted', false)->first();
        $userId = $user?->id;
        // Keep mail transport latency and delivery outcomes out of the HTTP response.
        dispatch(function () use ($userId) {
            if (!$userId) return;
            $user = User::query()->find($userId);
            if ($user && app(AccountSecurity::class)->account($user->id)) app(AccountSecurity::class)->issueRecovery($user);
        })->afterResponse();
        // Same response for known, unknown, disabled and throttled accounts.
        return response()->json(['message' => 'إذا كان الحساب مؤهلاً، فسيصلك رابط آمن عبر البريد.'], 202);
    }

    public function reset(Request $request): JsonResponse
    {
        $request->validate(['token' => 'required|string|size:64', 'password' => $this->passwordRules()]);
        $hash = hash('sha256', $request->input('token'));
        $recovery = DB::table('oday_security_recovery')->where('token_hash', $hash)->first();
        abort_unless($recovery, 422, 'الرابط غير صالح أو منتهي الصلاحية.');
        $user = DB::transaction(function () use ($request, $hash, $recovery) {
            $acct = DB::table('oday_security_accounts')->where('user_id', $recovery->user_id)->lockForUpdate()->first();
            $valid = DB::table('oday_security_recovery')->where('user_id', $recovery->user_id)->where('token_hash', $hash)
                ->where('expires_at', '>', now())->lockForUpdate()->first();
            abort_unless($acct && $valid, 422, 'الرابط غير صالح أو منتهي الصلاحية.');
            $user = User::query()->where('is_deleted', false)->findOrFail($acct->user_id);
            abort_unless(hash_equals($valid->email_hash, hash('sha256', strtolower($user->email))), 422, 'الرابط غير صالح أو منتهي الصلاحية.');
            $user->email_verified_at = now();
            $this->security->changePassword($user, $request->input('password'), $acct);
            $this->security->event($acct, 'recovery_completed', true);
            return $user;
        });
        $this->security->notifyPasswordChanged($user);
        return response()->json(['message' => 'تم تعيين كلمة المرور. سجّل الدخول مجدداً.']);
    }

    public function account(): JsonResponse
    {
        $acct = $this->managed();
        $token = app(TruthSource::class)->getCompanyToken();
        $sessions = DB::table('oday_security_sessions')->where('user_id', $acct->user_id)->whereNull('revoked_at')
            ->where('expires_at', '>', now())->orderByDesc('last_seen_at')
            ->limit(100)->get(['token_id', 'device', 'expires_at', 'last_seen_at'])
            ->map(fn ($session) => [
                'id' => (string) $session->token_id, 'device' => $session->device, 'expires_at' => $session->expires_at,
                'last_seen_at' => $session->last_seen_at, 'current' => (int) $session->token_id === (int) $token->id,
            ]);
        $events = DB::table('oday_security_events')->where('company_id', $acct->company_id);
        if ($acct->role !== 'owner') $events->where('actor_id', $acct->user_id);
        $support = $acct->role === 'owner' ? DB::table('oday_security_accounts as a')->join('users as u', 'u.id', '=', 'a.user_id')
            ->where('a.company_id', $acct->company_id)->where('a.role', 'support')->first(['u.email', 'a.last_login_at']) : null;
        $grant = DB::table('oday_security_grants')->where('company_id', $acct->company_id)->whereNull('revoked_at')
            ->where('expires_at', '>', now())->first(['expires_at']);
        return response()->json([
            'role' => $acct->role, 'email' => auth()->user()->email,
            'mfa_enabled' => (bool) auth()->user()->google_2fa_secret,
            'last_login_at' => $acct->last_login_at, 'sessions' => $sessions,
            'events' => $events->orderByDesc('id')->limit(40)->get(['actor_id', 'role', 'action', 'device', 'success', 'created_at']),
            'support' => $support, 'grant' => $grant,
        ])->header('Cache-Control', 'no-store');
    }

    public function password(Request $request): JsonResponse
    {
        $acct = $this->managed();
        $request->validate(['current_password' => 'required|string|max:1000', 'password' => $this->passwordRules(), 'one_time_password' => 'nullable|string|max:32']);
        $user = DB::transaction(function () use ($request, $acct) {
            $locked = DB::table('oday_security_accounts')->where('user_id', $acct->user_id)->lockForUpdate()->first();
            $user = User::findOrFail($acct->user_id);
            $this->verifyCurrent($request, $user);
            if ($user->google_2fa_secret) abort_unless($this->security->verifyMfa($user, (string) $request->input('one_time_password')), 422, 'رمز التحقق غير صحيح.');
            $this->security->changePassword($user, $request->input('password'), $locked);
            return $user;
        });
        $this->security->notifyPasswordChanged($user);
        return response()->json(['message' => 'تم تغيير كلمة المرور وإلغاء الجلسات.']);
    }

    public function revoke(Request $request): JsonResponse
    {
        $acct = $this->managed();
        $request->validate(['id' => 'required|integer|min:1']);
        $id = (int) $request->input('id');
        abort_unless($this->security->revokeSession($acct->user_id, $id), 404);
        $this->security->event($acct, 'session_revoked', true, $id);
        return response()->json(['ok' => true]);
    }

    public function startMfa(Request $request): JsonResponse
    {
        $this->owner();
        $request->validate(['current_password' => 'required|string|max:1000']);
        $this->verifyCurrent($request, auth()->user());
        return response()->json(['secret' => $this->security->startMfa(auth()->user())])->header('Cache-Control', 'no-store');
    }

    public function finishMfa(Request $request): JsonResponse
    {
        $this->owner();
        $request->validate(['current_password' => 'required|string|max:1000', 'code' => 'required|digits:6']);
        $this->verifyCurrent($request, auth()->user());
        $codes = $this->security->finishMfa(auth()->user(), (string) $request->input('code'));
        abort_unless($codes, 422, 'رمز التحقق غير صحيح أو انتهت صلاحية الإعداد.');
        return response()->json(['recovery_codes' => $codes])->header('Cache-Control', 'no-store');
    }

    public function grant(Request $request): JsonResponse
    {
        $acct = $this->owner();
        $request->validate(['minutes' => 'required|integer|in:15,30,60,120', 'current_password' => 'required|string|max:1000', 'one_time_password' => 'nullable|string|max:32']);
        $this->verifyCurrent($request, auth()->user());
        if (auth()->user()->google_2fa_secret) abort_unless($this->security->verifyMfa(auth()->user(), (string) $request->input('one_time_password')), 422, 'رمز التحقق غير صحيح.');
        $support = DB::table('oday_security_accounts')->where('company_id', $acct->company_id)->where('role', 'support')->first();
        abort_unless($support, 404);
        DB::table('oday_security_grants')->updateOrInsert(['company_id' => $acct->company_id], [
            'owner_id' => $acct->user_id, 'support_id' => $support->user_id, 'expires_at' => now()->addMinutes($request->integer('minutes')),
            'revoked_at' => null, 'updated_at' => now(), 'created_at' => now(),
        ]);
        $this->security->event($acct, 'support_grant', true, $support->user_id);
        return response()->json(['ok' => true]);
    }

    public function revokeGrant(): JsonResponse
    {
        $acct = $this->owner();
        DB::table('oday_security_grants')->where('company_id', $acct->company_id)->update(['revoked_at' => now(), 'updated_at' => now()]);
        $this->security->event($acct, 'support_grant_revoked', true);
        return response()->json(['ok' => true]);
    }

    public function diagnostics(): JsonResponse
    {
        $acct = $this->managed();
        $this->security->event($acct, 'diagnostics_viewed', true);
        $backup = DB::table('backup_runs')->where('company_id', $acct->company_id)->latest('id')->first(['status', 'finished_at', 'local_status', 'drive_status']);
        return response()->json([
            'api' => 'ok', 'database' => DB::connection()->getPdo() ? 'ok' : 'unavailable',
            'storage' => is_writable(Storage::disk('local')->path('')) ? 'writable' : 'unavailable',
            'version' => config('ninja.app_version', 'ODAY OS'),
            'failed_jobs' => DB::table('failed_jobs')->count(),
            'last_backup' => $backup,
        ])->header('Cache-Control', 'no-store');
    }

    public function supportData(): JsonResponse
    {
        $acct = $this->managed();
        abort_unless($acct->role === 'support', 403);
        $grant = DB::table('oday_security_grants')->where('company_id', $acct->company_id)->where('support_id', $acct->user_id)
            ->whereNull('revoked_at')->where('expires_at', '>', now())->first();
        if (!$grant) {
            $this->security->event($acct, 'support_data_denied', false);
            abort(403);
        }
        // Narrow, read-only scope: record counts only; no amounts, details or documents.
        $counts = [];
        foreach (['clients', 'projects', 'invoices', 'payments', 'expenses', 'documents'] as $table) {
            $counts[$table] = DB::table($table)->where('company_id', $acct->company_id)->whereNull('deleted_at')->count();
        }
        $this->security->event($acct, 'support_data_viewed', true);
        return response()->json(['counts' => $counts, 'expires_at' => $grant->expires_at])->header('Cache-Control', 'no-store');
    }
}
