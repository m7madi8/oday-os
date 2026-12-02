<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('oday_dashboard_items', function (Blueprint $table) {
            $table->id();
            $table->unsignedInteger('company_id');
            $table->string('item_key', 64);
            $table->longText('value');
            $table->unsignedBigInteger('updated_at_ms');
            $table->timestamps();

            $table->unique(['company_id', 'item_key'], 'oday_dashboard_items_company_key_unique');
            $table->index('company_id', 'oday_dashboard_items_company_id_index');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('oday_dashboard_items');
    }
};