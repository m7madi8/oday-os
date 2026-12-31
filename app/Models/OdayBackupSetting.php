<?php

namespace App\Models;

class OdayBackupSetting extends BaseModel
{
    protected $table = 'backup_settings';

    protected $fillable = [
        'company_id',
        'google_refresh_token_encrypted',
        'google_account_email',
        'drive_folder_id',
        'drive_enabled',
        'local_enabled',
        'local_folder_path',
        'local_folder_label',
        'local_mode',
        'frequency',
        'time_of_day',
        'weekday',
        'timezone',
        'retention_count_drive',
        'retention_count_local',
        'last_success_at',
        'last_scheduled_at',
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
        'missed_recovery_points',
    ];

    protected $casts = [
        'missed_recovery_points' => 'array',
        'drive_enabled' => 'boolean',
        'local_enabled' => 'boolean',
        'last_success_at' => 'datetime',
        'last_scheduled_at' => 'datetime',
        'smart_enabled' => 'boolean',
        'last_intraday_backup_at' => 'datetime',
        'last_daily_backup_at' => 'datetime',
        'last_monthly_backup_at' => 'datetime',
    ];
}
