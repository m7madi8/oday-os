<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('oday_management_audits')) {
            return;
        }

        Schema::create('oday_management_audits', function (Blueprint $table) {
            $table->id();
            $table->unsignedInteger('company_id');
            $table->unsignedInteger('user_id')->nullable();
            $table->string('entity_type', 40);
            $table->unsignedBigInteger('entity_id');
            $table->string('entity_hashed_id', 64)->nullable();
            $table->string('action', 32);
            $table->json('before')->nullable();
            $table->json('after')->nullable();
            $table->text('reason')->nullable();
            $table->string('idempotency_key', 80)->nullable();
            $table->string('ip', 45)->nullable();
            $table->string('user_agent', 255)->nullable();
            $table->timestamps(6);

            $table->index(['company_id', 'created_at']);
            $table->index(['company_id', 'entity_type', 'entity_id']);
            $table->unique(['company_id', 'idempotency_key'], 'oday_mgmt_audits_company_idempotency_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('oday_management_audits');
    }
};
