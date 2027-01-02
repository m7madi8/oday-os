<?php

namespace App\Services\Oday\Security;

use App\Models\CompanyToken;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use PragmaRX\Google2FA\Google2FA;

class AccountSecurity
{
    public const TOKEN_PREFIX = 'oday-secure:';

    public function account(int $userId): ?object
    {
        if (!Schema::hasTable('oday_security_accounts')) {
            return null;
        }
        return DB::table('oday_security_accounts')->where('user_id', $userId)->first();
    }

    public function event(?object $account, string $action, bool $success, ?int $target = null): void
    {
        if (!Schema::hasTable('oday_security_events')) return;
        DB::table('oday_security_events')->insert([
            'company_id' => $account->company_id ?? null,
            'actor_id' => $account->user_id ?? null,
            'role' => $account->role ?? null,
            'action' => $action,
            'success' => $success,
            'target_id' => $target,
            'device' => $this->device(request()),
            'created_at' => now(),
        ]);
    }

    public function device(Request $request): string
    {
        // Store a coarse, server-derived label, not arbitrary user-agent text.
        $agent = (string) $request->userAgent();
        if (stripos($agent, 'ODAYOSShell') !== false || stripos($agent, 'Android') !== false) return 'Android';
        if (stripos($agent, 'Electron') !== false) return 'Windows';
        if (preg_match('/iPhone|iPad/i', $agent)) return 'iOS';
        return 'Web';
    }

    public function revokeAll(int $userId): void
    {
        CompanyToken::query()->where('user_id', $userId)->delete();
        DB::table('oday_security_sessions')->where('user_id', $userId)->whereNull('revoked_at')
            ->update(['revoked_at' => now(), 'updated_at' => now()]);
    }

    public function revokeSession(int $userId, int $tokenId): bool
    {
        return DB::transaction(function () use ($userId, $tokenId) {
            $updated = DB::table('oday_security_sessions')->where('user_id', $userId)->where('token_id', $tokenId)
                ->whereNull('revoked_at')->update(['revoked_at' => now(), 'updated_at' => now()]);
            if ($updated) CompanyToken::query()->where('user_id', $userId)->whereKey($tokenId)->delete();
            return (bool) $updated;
        });
    }

    public function verifyMfa(User $user, string $code): bool
    {
        return DB::transaction(function () use ($user, $code) {
            $acct = DB::table('oday_security_accounts')->where('user_id', $user->id)->lockForUpdate()->first();
            if (!$acct || !$user->google_2fa_secret || $code === '') return false;
            if (preg_match('/^\d{6}$/D', $code)) {
                $google = new Google2FA();
                // Accept a narrow clock window, never the same TOTP step twice.
                $step = $google->verifyKeyNewer(decrypt($user->google_2fa_secret), $code, (int) ($acct->last_totp_step ?? 0), 1);
                if ($step === false) return false;
                DB::table('oday_security_accounts')->where('user_id', $user->id)->update(['last_totp_step' => $step]);
                return true;
            }
            $hashes = json_decode($acct->recovery_codes ?? '[]', true) ?: [];
            $digest = hash_hmac('sha256', strtoupper(trim($code)), (string) config('app.key'));
            foreach ($hashes as $i => $hash) {
                if (!hash_equals($hash, $digest)) continue;
                unset($hashes[$i]);
                DB::table('oday_security_accounts')->where('user_id', $user->id)->update(['recovery_codes' => json_encode(array_values($hashes))]);
                $this->event($acct, 'mfa_recovery_used', true);
                return true;
            }
            return false;
        });
    }

    public function startMfa(User $user): string
    {
        return DB::transaction(function () use ($user) {
            $acct = DB::table('oday_security_accounts')->where('user_id', $user->id)->lockForUpdate()->first();
            abort_unless($acct && !$user->fresh()->google_2fa_secret && !$acct->must_set_password, 403);
            // Reuse an unexpired pending enrollment so retries cannot invalidate the setup code.
            if ($acct->pending_totp && $acct->pending_until > now()->toDateTimeString()) return decrypt($acct->pending_totp);
            $secret = (new Google2FA())->generateSecretKey(32);
            DB::table('oday_security_accounts')->where('user_id', $user->id)->update([
                'pending_totp' => encrypt($secret), 'pending_until' => now()->addMinutes(10),
            ]);
            return $secret;
        });
    }

    public function finishMfa(User $user, string $code): ?array
    {
        return DB::transaction(function () use ($user, $code) {
            $acct = DB::table('oday_security_accounts')->where('user_id', $user->id)->lockForUpdate()->first();
            if (!$acct || $acct->must_set_password || $user->fresh()->google_2fa_secret || !$acct->pending_totp || $acct->pending_until <= now()->toDateTimeString()) return null;
            $secret = decrypt($acct->pending_totp);
            $google = new Google2FA();
            $step = $google->verifyKeyNewer($secret, $code, 0, 1);
            if ($step === false) return null;
            $codes = [];
            for ($i = 0; $i < 10; $i++) $codes[] = strtoupper(bin2hex(random_bytes(10)));
            $user->google_2fa_secret = encrypt($secret);
            $user->save();
            DB::table('oday_security_accounts')->where('user_id', $user->id)->update([
                'pending_totp' => null, 'pending_until' => null, 'last_totp_step' => $step,
                'recovery_codes' => json_encode(array_map(fn ($code) => hash_hmac('sha256', $code, (string) config('app.key')), $codes)),
            ]);
            $this->revokeAll($user->id);
            $this->event($acct, 'mfa_enabled', true);
            return $codes;
        });
    }

    public function session(User $user, int $companyId, CompanyToken $token, Request $request): string
    {
        $raw = Str::random(64);
        $token->token = hash('sha256', $raw);
        $token->name = self::TOKEN_PREFIX.Str::random(16);
        $token->save();
        DB::table('oday_security_sessions')->insert([
            'token_id' => $token->id, 'user_id' => $user->id,
            'device' => $this->device($request), 'expires_at' => now()->addDays(30),
            'last_seen_at' => now(), 'created_at' => now(), 'updated_at' => now(),
        ]);
        DB::table('oday_security_accounts')->where('user_id', $user->id)->where('company_id', $companyId)
            ->update(['last_login_at' => now()]);
        return $raw;
    }

    public function tokenAllowed(object $acct, CompanyToken $token): bool
    {
        if ($acct->must_set_password || ($acct->role === 'support' && !$token->user->google_2fa_secret) || (int) $acct->company_id !== (int) $token->company_id
            || !str_starts_with((string) $token->name, self::TOKEN_PREFIX)) return false;
        $session = DB::table('oday_security_sessions')->where('token_id', $token->id)
            ->where('user_id', $acct->user_id)->whereNull('revoked_at')->where('expires_at', '>', now())->first();
        if (!$session) return false;
        if ($session->last_seen_at < now()->subMinutes(5)->toDateTimeString()) {
            DB::table('oday_security_sessions')->where('token_id', $token->id)->whereNull('revoked_at')->update(['last_seen_at' => now()]);
        }
        return true;
    }

    public function routeAllowed(object $acct, Request $request): bool
    {
        $path = trim($request->path(), '/');
        if ($acct->role === 'support') {
            // Explicit allowlist; never inherit financial, token or legacy admin APIs.
            return in_array($request->method().' '.$path, [
                'GET api/oday/mobile/session', 'POST api/oday/mobile/logout',
                'GET api/oday/security/account', 'POST api/oday/security/password',
                'POST api/oday/security/sessions/revoke', 'GET api/oday/security/diagnostics',
                'GET api/oday/security/support-data',
            ], true);
        }
        if ($acct->role !== 'owner') return false;
        // Only the dedicated, audited routes control managed identities.
        return !preg_match('#^api/v1/(users?|company_users|tokens|one_time_token|passkeys|settings/(enable|disable)_two_factor|sms_reset)(/|$)#', $path);
    }

    public function mailAvailable(): bool
    {
        return config('oday.account_security_enabled') && config('oday.account_security_email_enabled')
            && !in_array(config('mail.default'), ['array', 'log', 'failover'], true)
            && filter_var(config('mail.from.address'), FILTER_VALIDATE_EMAIL)
            && str_starts_with((string) config('oday.dashboard_url'), 'https://');
    }

    public function issueRecovery(User $user): void
    {
        if (!$this->mailAvailable()) return;
        $raw = bin2hex(random_bytes(32));
        DB::transaction(function () use ($user, $raw) {
            $acct = DB::table('oday_security_accounts')->where('user_id', $user->id)->lockForUpdate()->first();
            if (!$acct) return;
            $previous = DB::table('oday_security_recovery')->where('user_id', $user->id)->first();
            if ($previous && $previous->created_at > now()->subMinutes(2)->toDateTimeString()) return;
            DB::table('oday_security_recovery')->updateOrInsert(['user_id' => $user->id], [
                'token_hash' => hash('sha256', $raw), 'email_hash' => hash('sha256', strtolower($user->email)), 'expires_at' => now()->addMinutes(30),
                'created_at' => now(), 'updated_at' => now(),
            ]);
            try {
                $url = config('oday.dashboard_url').'/account-recovery#token='.$raw;
                Mail::raw("ODAY OS\nلتعيين كلمة المرور أو استعادتها، افتح الرابط خلال 30 دقيقة:\n".$url."\nإذا لم تطلب ذلك، تجاهل الرسالة.", function ($message) use ($user) {
                    $message->to($user->email)->subject('ODAY OS | أمان الحساب');
                });
                $this->event($acct, 'recovery_requested', true);
            } catch (\Throwable) {
                DB::table('oday_security_recovery')->where('user_id', $user->id)->delete();
                $this->event($acct, 'recovery_delivery_failed', false);
            }
        });
    }

    public function notifyPasswordChanged(User $user): void
    {
        if (!$this->mailAvailable()) return;
        try {
            Mail::raw('تم تغيير كلمة مرور حسابك في ODAY OS وإلغاء الجلسات السابقة. إذا لم تقم بذلك، تواصل مع مالك النظام.', function ($message) use ($user) {
                $message->to($user->email)->subject('ODAY OS | تغيير كلمة المرور');
            });
        } catch (\Throwable) {
            $this->event($this->account($user->id), 'security_notification_failed', false);
        }
    }

    public function changePassword(User $user, string $password, object $acct): void
    {
        $user->password = Hash::make($password);
        $user->has_password = true;
        $user->remember_token = null;
        $user->save();
        DB::table('oday_security_accounts')->where('user_id', $user->id)->update([
            'must_set_password' => false, 'pending_totp' => null, 'pending_until' => null,
        ]);
        DB::table('oday_security_recovery')->where('user_id', $user->id)->delete();
        DB::table('password_resets')->where('email', $user->email)->delete();
        $this->revokeAll($user->id);
        $this->event($acct, 'password_changed', true);
    }
}
