<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('oday_security_accounts', function (Blueprint $t) {
            $t->unsignedBigInteger('user_id')->primary();
            $t->unsignedBigInteger('company_id')->index();
            $t->string('role', 24);
            $t->boolean('must_set_password')->default(true);
            $t->text('pending_totp')->nullable();
            $t->timestamp('pending_until')->nullable();
            $t->text('recovery_codes')->nullable();
            $t->unsignedBigInteger('last_totp_step')->nullable();
            $t->timestamp('last_login_at')->nullable();
            $t->timestamps();
            $t->unique(['company_id', 'role']);
        });
        Schema::create('oday_security_sessions', function (Blueprint $t) {
            $t->unsignedBigInteger('token_id')->primary();
            $t->unsignedBigInteger('user_id')->index();
            $t->string('device', 120);
            $t->timestamp('expires_at');
            $t->timestamp('last_seen_at');
            $t->timestamp('revoked_at')->nullable();
            $t->timestamps();
        });
        Schema::create('oday_security_recovery', function (Blueprint $t) {
            $t->unsignedBigInteger('user_id')->primary();
            $t->char('token_hash', 64)->unique();
            $t->char('email_hash', 64);
            $t->timestamp('expires_at');
            $t->timestamps();
        });
        Schema::create('oday_security_grants', function (Blueprint $t) {
            $t->unsignedBigInteger('company_id')->primary();
            $t->unsignedBigInteger('owner_id');
            $t->unsignedBigInteger('support_id');
            $t->timestamp('expires_at');
            $t->timestamp('revoked_at')->nullable();
            $t->timestamps();
        });
        Schema::create('oday_security_events', function (Blueprint $t) {
            $t->bigIncrements('id');
            $t->unsignedBigInteger('company_id')->nullable()->index();
            $t->unsignedBigInteger('actor_id')->nullable();
            $t->string('role', 24)->nullable();
            $t->string('action', 64);
            $t->boolean('success');
            $t->unsignedBigInteger('target_id')->nullable();
            $t->string('device', 120)->nullable();
            $t->timestamp('created_at')->index();
        });
    }

    public function down(): void
    {
        // An explicit rollback of this migration destroys security history.
        // Production rollback must roll back code, never this migration.
        foreach (['events', 'grants', 'recovery', 'sessions', 'accounts'] as $table) {
            Schema::dropIfExists('oday_security_'.$table);
        }
    }
};
