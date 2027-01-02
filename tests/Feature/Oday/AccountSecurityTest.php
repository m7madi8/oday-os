<?php

namespace Tests\Feature\Oday;

use App\Events\User\UserLoggedIn;
use App\Factory\CompanyUserFactory;
use App\Models\CompanyToken;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Hash;
use PragmaRX\Google2FA\Google2FA;
use Tests\MockAccountData;
use Tests\TestCase;

class AccountSecurityTest extends TestCase
{
    use MockAccountData;

    private User $supportUser;
    private string $password = 'Synthetic-Account-Password-2027';

    protected function setUp(): void
    {
        parent::setUp();
        $this->makeTestData();
        config(['oday.account_security_enabled' => true, 'oday.account_security_email_enabled' => false]);
        Event::fake([UserLoggedIn::class]);
        $this->user->password = Hash::make($this->password);
        $this->user->google_2fa_secret = null;
        $this->user->save();
        $this->supportUser = User::factory()->create([
            'account_id' => $this->account->id,
            'email' => 'support-'.bin2hex(random_bytes(5)).'@example.test',
            'password' => Hash::make($this->password),
            'google_2fa_secret' => null,
        ]);
        $cu = CompanyUserFactory::create($this->supportUser->id, $this->company->id, $this->account->id);
        $cu->is_owner = false;
        $cu->is_admin = true; // Prove the security allowlist wins even over legacy admin flags.
        $cu->is_locked = false;
        $cu->save();
        foreach ([[$this->user, 'owner'], [$this->supportUser, 'support']] as [$user, $role]) {
            DB::table('oday_security_accounts')->insert([
                'user_id' => $user->id, 'company_id' => $this->company->id, 'role' => $role,
                'must_set_password' => false, 'created_at' => now(), 'updated_at' => now(),
            ]);
        }
    }

    private function login(User $user, array $additional = [])
    {
        return $this->withHeaders(['X-API-SECRET' => config('ninja.api_secret'), 'X-API-TOKEN' => ''])
            ->postJson('/api/oday/mobile/login', array_merge(['email' => $user->email, 'password' => $this->password], $additional));
    }

    private function tokenHeader(string $token): self
    {
        return $this->withHeaders(['X-API-SECRET' => config('ninja.api_secret'), 'X-API-TOKEN' => $token]);
    }

    public function test_precheck_never_discloses_mfa_or_existing_identity(): void
    {
        $this->supportUser->google_2fa_secret = encrypt((new Google2FA())->generateSecretKey());
        $this->supportUser->save();
        $a = $this->postJson('/api/oday/mobile/login/precheck', ['email' => $this->supportUser->email])->assertOk()->json();
        $b = $this->postJson('/api/oday/mobile/login/precheck', ['email' => 'unknown@example.test'])->assertOk()->json();
        $this->assertSame($a, $b);
        $this->assertFalse($a['totp_required']);
    }

    public function test_sessions_are_hashed_revoke_independently_and_deny_legacy_tokens(): void
    {
        $one = $this->login($this->user)->assertOk()->assertJsonPath('user.role', 'owner')->json('token');
        $two = $this->login($this->user)->assertOk()->json('token');
        $this->assertNotSame($one, $two);
        $digest = hash('sha256', $one);
        $this->assertNull(CompanyToken::query()->where('token', $one)->first());
        $this->assertNotNull(CompanyToken::query()->where('token', $digest)->first());
        $this->tokenHeader($digest)->getJson('/api/oday/mobile/session')->assertStatus(403);
        $this->tokenHeader($this->token)->getJson('/api/oday/mobile/session')->assertStatus(403);
        $sessions = $this->tokenHeader($one)->getJson('/api/oday/security/account')->assertOk()->json('sessions');
        $this->assertCount(2, $sessions);
        $this->tokenHeader($one)->postJson('/api/oday/mobile/logout')->assertOk();
        $this->tokenHeader($one)->getJson('/api/oday/mobile/session')->assertStatus(403);
        $this->tokenHeader($two)->getJson('/api/oday/mobile/session')->assertOk();
    }

    public function test_support_requires_mfa_and_cannot_touch_finance_or_grant_access(): void
    {
        $setup = $this->login($this->supportUser)->assertStatus(409)->assertJsonPath('mfa_setup_required', true);
        $this->assertNull($setup->json('token'));
        $secret = $setup->json('secret');
        $google = new Google2FA();
        $enrolled = $this->login($this->supportUser, ['enroll_mfa' => true, 'one_time_password' => $google->getCurrentOtp($secret)])
            ->assertStatus(409)->assertJsonPath('mfa_enrolled', true);
        $recovery = $enrolled->json('recovery_codes.0');
        $this->assertCount(10, $enrolled->json('recovery_codes'));
        $this->assertStringNotContainsString($recovery, DB::table('oday_security_accounts')->where('user_id', $this->supportUser->id)->value('recovery_codes'));
        $this->login($this->supportUser)->assertStatus(400);
        // Reusing the enrollment step is forbidden; a recovery code works exactly once.
        $token = $this->login($this->supportUser, ['one_time_password' => $recovery])->assertOk()->json('token');
        $this->login($this->supportUser, ['one_time_password' => $recovery])->assertStatus(422);
        $this->tokenHeader($token)->getJson('/api/oday/security/diagnostics')->assertOk()->assertJsonPath('api', 'ok');
        foreach (['/api/v1/invoices', '/api/v1/clients', '/api/v1/tokens', '/api/oday/mobile/office-settings', '/api/backup/settings'] as $url) {
            $this->tokenHeader($token)->getJson($url)->assertStatus(403);
        }
        $this->tokenHeader($token)->postJson('/api/v1/invoices', [])->assertStatus(403);
        $this->tokenHeader($token)->postJson('/api/oday/security/support/grant', ['minutes' => 60])->assertStatus(403);
        $this->tokenHeader($token)->getJson('/api/oday/security/support-data')->assertStatus(403);
        $owner = $this->login($this->user)->assertOk()->json('token');
        $this->tokenHeader($owner)->postJson('/api/oday/security/support/grant', ['minutes' => 15, 'current_password' => $this->password])->assertOk();
        $this->tokenHeader($token)->getJson('/api/oday/security/support-data')->assertOk()->assertJsonStructure(['counts', 'expires_at']);
        $this->tokenHeader($owner)->postJson('/api/oday/security/support/revoke')->assertOk();
        $this->tokenHeader($token)->getJson('/api/oday/security/support-data')->assertStatus(403);
        $this->assertTrue(DB::table('oday_security_events')->where('company_id', $this->company->id)->where('action', 'support_data_viewed')->exists());
    }

    public function test_recovery_expiry_single_use_and_password_reset_revokes_all_sessions(): void
    {
        $one = $this->login($this->user)->assertOk()->json('token');
        $raw = bin2hex(random_bytes(32));
        DB::table('oday_security_recovery')->insert([
            'user_id' => $this->user->id, 'token_hash' => hash('sha256', $raw),
            'email_hash' => hash('sha256', strtolower($this->user->email)), 'expires_at' => now()->subMinute(),
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $payload = ['token' => $raw, 'password' => 'Synthetic-New-Password-2027', 'password_confirmation' => 'Synthetic-New-Password-2027'];
        $this->postJson('/api/oday/security/recovery/reset', $payload)->assertStatus(422);
        DB::table('oday_security_recovery')->where('user_id', $this->user->id)->update(['expires_at' => now()->addMinutes(20)]);
        $this->postJson('/api/oday/security/recovery/reset', $payload)->assertOk();
        $this->postJson('/api/oday/security/recovery/reset', $payload)->assertStatus(422);
        $this->assertTrue(Hash::check($payload['password'], $this->user->fresh()->password));
        $this->tokenHeader($one)->getJson('/api/oday/mobile/session')->assertStatus(403);
        $this->login($this->user)->assertStatus(401);
        $this->login($this->user, ['password' => $payload['password']])->assertOk();
    }
}
