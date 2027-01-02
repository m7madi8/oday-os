<?php

/**
 * نظام عدي أبو ضحى — مسارات لوحة التحكم والجوال.
 */

use App\Http\Controllers\Oday\DesktopUpdateController;
use App\Http\Controllers\OdayDashboardController;
use App\Http\Controllers\Oday\MobileAiController;
use App\Http\Controllers\Oday\MobileAuthController;
use App\Http\Controllers\Oday\AccountSecurityController;
use App\Http\Controllers\Oday\MobileChequeController;
use App\Http\Controllers\Oday\MobileDeadDebtController;
use App\Http\Controllers\Oday\MobileDocumentController;
use App\Http\Controllers\Oday\MobileOfficeSettingsController;
use App\Http\Controllers\Oday\MobileProjectProfitController;
use App\Http\Controllers\Oday\MobileRevisionController;
use App\Http\Controllers\Oday\MobileMarketRatesController;
use App\Http\Controllers\Oday\MobileOverviewController;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

Route::prefix('api/oday/desktop')->middleware(['api', 'throttle:30,1'])->group(function () {
    Route::get('version', [DesktopUpdateController::class, 'version']);
});

Route::prefix('api/oday')->middleware(['api', 'throttle:60,1'])->group(function () {
    $disabled = function () {
        return response()->json([
            'message' => 'مسار المزامنة القديم غير متاح.',
            'code' => 'legacy_sync_disabled',
        ], 410);
    };
    Route::match(['GET', 'PUT', 'POST', 'DELETE'], 'items', $disabled);
    Route::match(['GET', 'PUT', 'POST', 'DELETE'], 'items/{key}', $disabled);
});

Route::prefix('api/oday/mobile')->middleware(['api', 'throttle:60,1'])->group(function () {
    Route::get('health', function () {
        try {
            DB::connection()->getPdo();

            return response()->json(['ok' => true, 'message' => 'ODAY mobile API', 'database' => 'ok']);
        } catch (\Throwable) {
            return response()->json([
                'ok' => false,
                'message' => 'تعذر الاتصال بقاعدة البيانات.',
            ], 503);
        }
    });
});

Route::prefix('api/oday/mobile')->middleware(['api', 'throttle:oday-login', 'email_db'])->group(function () {
    Route::post('login/precheck', [MobileAuthController::class, 'precheck']);
    Route::post('login', [MobileAuthController::class, 'login']);
});

Route::prefix('api/oday/mobile')->middleware(['api', 'throttle:api', 'token_auth', 'oday.idempotency', 'locale'])->group(function () {
    Route::post('logout', [MobileAuthController::class, 'logout']);
    Route::get('session', [MobileAuthController::class, 'session']);
    Route::get('revision', [MobileRevisionController::class, 'show']);
    Route::get('overview', [MobileOverviewController::class, 'show']);
    Route::get('market-rates', [MobileMarketRatesController::class, 'show']);
    Route::post('market-rates/refresh', [MobileMarketRatesController::class, 'refresh'])
        ->middleware('throttle:6,1');
    Route::get('office-settings', [MobileOfficeSettingsController::class, 'show']);
    Route::put('office-settings', [MobileOfficeSettingsController::class, 'update']);
    Route::post('ai/chat', [MobileAiController::class, 'chat']);

    Route::get('items', [OdayDashboardController::class, 'index']);
    Route::get('items/{key}', [OdayDashboardController::class, 'show']);
    Route::put('items/{key}', [OdayDashboardController::class, 'upsert']);

    Route::get('cheques', [MobileChequeController::class, 'index']);
    Route::post('cheques', [MobileChequeController::class, 'store']);
    Route::get('cheques/{cheque}', [MobileChequeController::class, 'show']);
    Route::put('cheques/{cheque}', [MobileChequeController::class, 'update']);
    Route::delete('cheques/{cheque}', [MobileChequeController::class, 'destroy']);

    Route::put('documents/{document}/assign-project', [MobileDocumentController::class, 'assignProject']);

    Route::get('dead-debts', [MobileDeadDebtController::class, 'index']);
    Route::post('dead-debts', [MobileDeadDebtController::class, 'store']);
    Route::post('dead-debts/import-missing', [MobileDeadDebtController::class, 'importMissing']);
    Route::put('dead-debts/{deadDebt}', [MobileDeadDebtController::class, 'update']);
    Route::delete('dead-debts/{deadDebt}', [MobileDeadDebtController::class, 'destroy']);
    Route::get('projects/{project}/profit', [MobileProjectProfitController::class, 'show']);
});

Route::prefix('api/oday/security')->middleware(['api', 'throttle:oday-security-public', 'email_db'])->group(function () {
    Route::get('availability', [AccountSecurityController::class, 'availability']);
    Route::post('recovery/request', [AccountSecurityController::class, 'requestRecovery']);
    Route::post('recovery/reset', [AccountSecurityController::class, 'reset']);
});
Route::prefix('api/oday/security')->middleware(['api', 'throttle:oday-security', 'token_auth', 'locale'])->group(function () {
    Route::get('account', [AccountSecurityController::class, 'account']);
    Route::post('password', [AccountSecurityController::class, 'password']);
    Route::post('sessions/revoke', [AccountSecurityController::class, 'revoke']);
    Route::post('mfa/start', [AccountSecurityController::class, 'startMfa']);
    Route::post('mfa/finish', [AccountSecurityController::class, 'finishMfa']);
    Route::post('support/grant', [AccountSecurityController::class, 'grant']);
    Route::post('support/revoke', [AccountSecurityController::class, 'revokeGrant']);
    Route::get('diagnostics', [AccountSecurityController::class, 'diagnostics']);
    Route::get('support-data', [AccountSecurityController::class, 'supportData']);
});
