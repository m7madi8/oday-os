<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('backup_settings', function (Blueprint $table) {
            $table->boolean('smart_enabled')->default(true)->after('local_mode');
            $table->char('change_fingerprint', 64)->nullable()->after('smart_enabled');
            $table->char('last_backup_fingerprint', 64)->nullable()->after('change_fingerprint');
            $table->unsignedBigInteger('client_change_revision')->default(0)->after('last_backup_fingerprint');
            $table->timestamp('last_intraday_backup_at')->nullable()->after('last_scheduled_at');
            $table->timestamp('last_daily_backup_at')->nullable()->after('last_intraday_backup_at');
            $table->timestamp('last_monthly_backup_at')->nullable()->after('last_daily_backup_at');
            $table->unsignedSmallInteger('retention_intraday_hours')->default(48)->after('retention_count_local');
            $table->unsignedSmallInteger('retention_daily_count')->default(30)->after('retention_intraday_hours');
            $table->unsignedSmallInteger('retention_monthly_count')->default(12)->after('retention_daily_count');
            $table->unsignedSmallInteger('intraday_interval_hours')->default(2)->after('retention_monthly_count');
        });

        Schema::table('backup_runs', function (Blueprint $table) {
            $table->string('retention_tier', 16)->nullable()->after('type');
            $table->char('change_fingerprint', 64)->nullable()->after('checksum_sha256');
        });
    }

    public function down(): void
    {
        Schema::table('backup_runs', function (Blueprint $table) {
            $table->dropColumn(['retention_tier', 'change_fingerprint']);
        });

        Schema::table('backup_settings', function (Blueprint $table) {
            $table->dropColumn([
                'smart_enabled',
                'change_fingerprint',
                'last_backup_fingerprint',
                'client_change_revision',
                'last_intraday_backup_at',
                'last_daily_backup_at',
                'last_monthly_backup_at',
                'retention_intraday_hours',
                'retention_daily_count',
                'retention_monthly_count',
                'intraday_interval_hours',
            ]);
        });
    }
};