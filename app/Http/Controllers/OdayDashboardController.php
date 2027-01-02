<?php

/**
 * نظام عدي أبو ضحى — واجهة مزامنة لوحة التحكم.
 */

namespace App\Http\Controllers;

use App\Services\OdayDashboardStore;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OdayDashboardController extends Controller
{
    public function index(OdayDashboardStore $store): JsonResponse
    {
        $companyId = (int) auth()->user()->companyId();
        $items = $store->allForCompany($companyId);
        $items = $this->withoutHiddenOfficeKeys($items);

        return response()->json(['items' => $items]);
    }

    public function show(string $key, OdayDashboardStore $store): JsonResponse
    {
        if ($error = $this->invalidKey($key)) {
            return $error;
        }

        if ($this->isBlockedItemKey($key)) {
            return response()->json(['message' => 'not found'], 404);
        }

        $companyId = (int) auth()->user()->companyId();
        $row = $store->getForCompany($companyId, $key);

        return response()->json([
            'key' => $key,
            'value' => $row['value'] ?? null,
            'updated_at' => $row['updated_at'] ?? null,
        ]);
    }

    public function upsert(string $key, Request $request, OdayDashboardStore $store): JsonResponse
    {
        if ($error = $this->invalidKey($key)) {
            return $error;
        }

        $value = $request->input('value');
        if ($value === null) {
            $value = '';
        }
        if (! is_string($value)) {
            return response()->json(['message' => 'value must be a string'], 422);
        }
        if (strlen($value) > 200000) {
            return response()->json(['message' => 'value too large'], 422);
        }

        if ($this->isBlockedItemKey($key)) {
            return response()->json(['message' => 'not found'], 404);
        }

        if ($key === 'dead-debts-v1') {
            return response()->json([
                'message' => 'استخدم عمليات السجل الذرية للديون الميتة',
                'code' => 'use_record_api',
            ], 409);
        }

        $companyId = (int) auth()->user()->companyId();
        $existing = $store->getForCompany($companyId, $key);
        $expected = $request->exists('expected_updated_at')
            ? (int) $request->input('expected_updated_at')
            : null;

        if ($existing && $expected === null) {
            return response()->json([
                'message' => 'conflict',
                'code' => 'expected_updated_at_required',
                'server_updated_at' => (int) $existing['updated_at'],
            ], 409);
        }

        $row = $store->compareAndPut($companyId, $key, $value, $existing ? $expected : ($expected ?? 0));
        if (! $row) {
            $existing = $store->getForCompany($companyId, $key);

            return response()->json([
                'message' => 'conflict',
                'server_updated_at' => (int) ($existing['updated_at'] ?? 0),
            ], 409);
        }

        return response()->json([
            'key' => $key,
            'value' => $row['value'],
            'updated_at' => $row['updated_at'],
        ]);
    }

    private function invalidKey(string $key): ?JsonResponse
    {
        if (! preg_match('/^[A-Za-z0-9._-]{1,64}$/', $key)) {
            return response()->json(['message' => 'invalid key'], 422);
        }

        return null;
    }

    /**
     * Office settings use the dedicated /office-settings API.
     *
     * @param  array<string, mixed>  $items
     * @return array<string, mixed>
     */
    private function withoutHiddenOfficeKeys(array $items): array
    {
        unset($items['office-settings']);

        return $items;
    }

    private function isBlockedItemKey(string $key): bool
    {
        return $key === 'office-settings' || str_starts_with($key, 'office-settings:');
    }
}