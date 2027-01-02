<?php

namespace App\Http\Controllers\Oday;

use App\Http\Controllers\Controller;
use App\Models\OdayPayrollPayment;
use App\Services\Oday\Backup\CompanyChangeFingerprint;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Schema;

class MobileRevisionController extends Controller
{
    public function show(CompanyChangeFingerprint $fingerprints): JsonResponse
    {
        $companyId = (int) auth()->user()->companyId();
        $payroll = '0';
        if (Schema::hasTable('oday_payroll_payments')) {
            $value = OdayPayrollPayment::query()->where('company_id', $companyId)->max('updated_at');
            $payroll = $value ? (string) $value : '0';
        }

        $fingerprint = $fingerprints->compute($companyId, 0);

        return response()->json([
            'revision' => hash('sha256', $fingerprint.'|payroll:'.$payroll),
            'generated_at' => (int) round(microtime(true) * 1000),
        ]);
    }
}
