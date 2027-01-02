<?php

/**
 * نظام عدي أبو ضحى — إعدادات الهوية والمزامنة والطبقة المتنقلة.
 */

return [
    'owner' => 'عدي أبو ضحى',
    'owner_en' => 'Oday Abu Doha',
    'firm' => 'Oday Abu Doha Architects',
    'product' => 'لوحة التحكم — عدي أبو ضحى',
    'dashboard_url' => rtrim(env('ODAY_DASHBOARD_URL', env('REACT_URL', 'http://localhost:5173')), '/'),
    'account_security_enabled' => env('ODAY_ACCOUNT_SECURITY_ENABLED', false),
    'account_security_email_enabled' => env('ODAY_ACCOUNT_SECURITY_EMAIL_ENABLED', false),
    'dashboard_token' => env('ODAY_DASHBOARD_TOKEN', ''),
    'cors' => [
        // Comma-separated browser origins (e.g. Vercel preview + production). Never put secrets here.
        'origins' => env('ODAY_CORS_ORIGINS', ''),
        'origin_patterns' => env('ODAY_CORS_ORIGIN_PATTERNS', ''),
        // Electron bundled UI (oday://) and some desktop webviews.
        'allow_oday_scheme' => env('ODAY_CORS_ALLOW_ODAY_SCHEME', true),
        'allow_null_origin' => env('ODAY_CORS_ALLOW_NULL_ORIGIN', false),
    ],
    'ai' => [
        'api_key' => env('ODAY_AI_API_KEY', ''),
        'base_url' => env('ODAY_AI_BASE_URL', 'https://api.openai.com/v1'),
        'model' => env('ODAY_AI_MODEL', 'gpt-4o-mini'),
    ],
    'desktop' => [
        'feed_url' => env('ODAY_UPDATE_FEED_URL', ''),
    ],
    'google_drive_backup' => [
        'client_id' => env('GOOGLE_CLIENT_ID'),
        'client_secret' => env('GOOGLE_CLIENT_SECRET'),
        'redirect_uri' => env(
            'GOOGLE_REDIRECT_URI',
            env(
                'GOOGLE_OAUTH_REDIRECT',
                rtrim(env('APP_URL', 'http://127.0.0.1:8000'), '/').'/api/backup/google/callback'
            )
        ),
    ],
    'cheques' => [
        // Duplicate key = SHA-256(bank_id|bank_name|account_reference|cheque_number). Null/empty account_reference is treated as "" (collisions possible across cheques with no account on file).
    ],
    'dashboard' => [
        // mysql | json — falls back to json until oday_dashboard_items exists
        'driver' => env('ODAY_DASHBOARD_DRIVER', 'mysql'),
    ],
    'market' => [
        // Preferred FX source: Bank of Israel official rates (ILS-based).
        'boi_url' => env('ODAY_MARKET_BOI_URL', 'https://www.boi.org.il/PublicApi/GetExchangeRates'),
        // Secondary ECB source for USD/EUR only (does not publish JOD).
        'frankfurter_url' => env('ODAY_MARKET_FRANKFURTER_URL', 'https://api.frankfurter.app'),
        // Free commercial-use XAU/USD spot (no API key for /price). Cache ~30–60s per provider guidance.
        'gold_url' => env('ODAY_MARKET_GOLD_URL', 'https://api.gold-api.com'),
        'fx_cache_seconds' => (int) env('ODAY_MARKET_FX_CACHE_SECONDS', 3600),
        'gold_cache_seconds' => (int) env('ODAY_MARKET_GOLD_CACHE_SECONDS', 60),
        // Set ODAY_MARKET_HTTP_VERIFY=false only on broken-local CA hosts (never in production).
        'http_verify' => filter_var(env('ODAY_MARKET_HTTP_VERIFY', true), FILTER_VALIDATE_BOOL),
        // Absolute path to a CA bundle (.pem). Empty = auto-detect project/composer CA bundle.
        'ca_bundle' => env('ODAY_MARKET_CA_BUNDLE', ''),
    ],
    'backup' => [
        'smart_enabled_default' => filter_var(env('ODAY_BACKUP_SMART_ENABLED', true), FILTER_VALIDATE_BOOL),
        'intraday_interval_hours' => (int) env('ODAY_BACKUP_INTRADAY_HOURS', 2),
        'retention_intraday_hours' => (int) env('ODAY_BACKUP_RETENTION_INTRADAY_HOURS', 48),
        'retention_daily_count' => (int) env('ODAY_BACKUP_RETENTION_DAILY', 30),
        'retention_monthly_count' => (int) env('ODAY_BACKUP_RETENTION_MONTHLY', 12),
        // Historical encrypted archives live on the approved Windows folder (desktop sync), not on Railway disk.
        'windows_primary_history' => filter_var(env('ODAY_BACKUP_WINDOWS_PRIMARY', true), FILTER_VALIDATE_BOOL),
        'server_staging_max_pending' => (int) env('ODAY_BACKUP_SERVER_STAGING_MAX', 3),
        'server_staging_ttl_hours' => (int) env('ODAY_BACKUP_SERVER_STAGING_TTL_HOURS', 6),
        'encryption_key' => env('BACKUP_ENCRYPTION_KEY'),
        'cron_secret' => env('CRON_SECRET'),
        'google_redirect_uri' => env(
            'GOOGLE_REDIRECT_URI',
            env(
                'GOOGLE_OAUTH_REDIRECT',
                rtrim(env('APP_URL', 'http://127.0.0.1:8000'), '/').'/api/backup/google/callback'
            )
        ),
    ],
];
