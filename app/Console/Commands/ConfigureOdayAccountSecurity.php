<?php

namespace App\Console\Commands;

use App\Models\CompanyUser;
use App\Models\User;
use App\Services\Oday\Security\AccountSecurity;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class ConfigureOdayAccountSecurity extends Command
{
    protected $signature = 'oday:configure-account-security {--owner-email=} {--support-email=} {--apply : Activate only after backup and confirmed mail delivery}';
    protected $description = 'Validate existing identities; explicitly opt in to the managed ODAY account security policy.';

    public function handle(AccountSecurity $security): int
    {
        if (config('ninja.db.multi_db_enabled')) {
            $this->error('Requires the single-database ODAY deployment.');
            return self::FAILURE;
        }
        $owner = User::query()->where('email', $this->option('owner-email'))->where('is_deleted', false)->first();
        $support = User::query()->where('email', $this->option('support-email'))->where('is_deleted', false)->first();
        if (!$owner || !$support || $owner->id === $support->id) {
            $this->error('Two distinct existing active accounts must match. No account was created or changed.');
            return self::FAILURE;
        }
        $ownership = CompanyUser::query()->where('user_id', $owner->id)->where('is_owner', true)->where('is_locked', false)->get();
        if ($ownership->count() !== 1) {
            $this->error('The selected owner does not have exactly one existing owner membership. Stop and review ownership manually.');
            return self::FAILURE;
        }
        $companyId = $ownership->first()->company_id;
        $membership = CompanyUser::query()->where('user_id', $support->id)->where('company_id', $companyId)->where('is_locked', false)->first();
        if (!$membership || $membership->is_owner || CompanyUser::query()->where('user_id', $support->id)->count() !== 1) {
            $this->error('Support membership does not match the expected single-company non-owner shape.');
            return self::FAILURE;
        }
        if (CompanyUser::query()->where('company_id', $companyId)->where('is_locked', false)->count() !== 2) {
            $this->error('Unexpected active membership count. Review all existing users before enabling security.');
            return self::FAILURE;
        }
        $this->info('Identity and company membership checks passed. No personal values printed.');
        if (!$this->option('apply')) {
            $this->info('Dry run only. No writes.');
            return self::SUCCESS;
        }
        if (!config('oday.account_security_enabled') || !$security->mailAvailable()) {
            $this->error('Activation and verified mail configuration must be explicitly enabled first.');
            return self::FAILURE;
        }
        if (!$this->confirm('This revokes existing tokens and requires both users to set passwords privately by email. Verified backup and real delivery tested?', false)) {
            return self::FAILURE;
        }
        DB::transaction(function () use ($owner, $support, $membership, $companyId, $security) {
            abort_if(DB::table('oday_security_accounts')->where('company_id', $companyId)->orWhereIn('user_id', [$owner->id, $support->id])->exists(), 409, 'Already configured; refuse to overwrite.');
            foreach ([[$owner, 'owner'], [$support, 'support']] as [$user, $role]) {
                DB::table('oday_security_accounts')->insert([
                    'user_id' => $user->id, 'company_id' => $companyId, 'role' => $role,
                    'must_set_password' => true, 'created_at' => now(), 'updated_at' => now(),
                ]);
                $user->confirmation_code = null;
                $user->save();
                DB::table('password_resets')->where('email', $user->email)->delete();
                $security->revokeAll($user->id);
                $security->event($security->account($user->id), 'account_configured', true);
            }
            $membership->is_admin = false;
            $membership->permissions = '';
            $membership->save();
        });
        // Do not expose tokens; each user independently requests their own email link.
        $this->info('Managed account policy enabled. Each user must request their own secure link from ODAY OS.');
        return self::SUCCESS;
    }
}
