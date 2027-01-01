<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OdayManagementAudit extends BaseModel
{
    protected $table = 'oday_management_audits';

    public $timestamps = true;

    protected $fillable = [
        'company_id',
        'user_id',
        'entity_type',
        'entity_id',
        'entity_hashed_id',
        'action',
        'before',
        'after',
        'reason',
        'idempotency_key',
        'ip',
        'user_agent',
    ];

    protected $casts = [
        'before' => 'array',
        'after' => 'array',
        'created_at' => 'timestamp',
        'updated_at' => 'timestamp',
    ];

    public function getEntityType()
    {
        return self::class;
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class)->withTrashed();
    }
}
