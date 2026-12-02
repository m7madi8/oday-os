<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class OdayDashboardItem extends Model
{
    protected $table = 'oday_dashboard_items';

    protected $fillable = [
        'company_id',
        'item_key',
        'value',
        'updated_at_ms',
    ];

    protected $casts = [
        'company_id' => 'integer',
        'updated_at_ms' => 'integer',
    ];
}