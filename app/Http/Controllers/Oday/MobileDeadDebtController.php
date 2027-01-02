<?php

namespace App\Http\Controllers\Oday;

use App\Http\Controllers\Controller;
use App\Services\Oday\DeadDebtConflictException;
use App\Services\Oday\DeadDebtLedger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class MobileDeadDebtController extends Controller
{
    public function index(DeadDebtLedger $ledger): JsonResponse
    {
        return response()->json(['data' => $ledger->list($this->companyId())]);
    }

    public function store(Request $request, DeadDebtLedger $ledger): JsonResponse
    {
        $data = $request->validate([
            'id' => 'required|string|max:80',
            'client_name' => 'required|string|max:190',
            'amount' => 'required|numeric|gt:0',
            'debt_year' => 'nullable|string|max:8',
            'notes' => 'nullable|string|max:2000',
            'created_at' => 'nullable|integer',
        ]);

        try {
            $rows = $ledger->create($this->companyId(), $data);
        } catch (ValidationException $e) {
            throw $e;
        }

        return response()->json(['data' => $rows], 201);
    }

    public function update(Request $request, string $deadDebt, DeadDebtLedger $ledger): JsonResponse
    {
        $data = $request->validate([
            'client_name' => 'required|string|max:190',
            'amount' => 'required|numeric|gt:0',
            'debt_year' => 'nullable|string|max:8',
            'notes' => 'nullable|string|max:2000',
            'expected_revision' => 'required|integer|min:1',
        ]);

        try {
            $rows = $ledger->update($this->companyId(), $deadDebt, $data, (int) $data['expected_revision']);
        } catch (DeadDebtConflictException $e) {
            return response()->json([
                'message' => 'conflict',
                'server_revision' => $e->serverRevision,
                'record' => $e->record,
            ], 409);
        }

        return response()->json(['data' => $rows]);
    }

    public function destroy(Request $request, string $deadDebt, DeadDebtLedger $ledger): JsonResponse
    {
        $data = $request->validate([
            'expected_revision' => 'required|integer|min:1',
        ]);

        try {
            $rows = $ledger->delete($this->companyId(), $deadDebt, (int) $data['expected_revision']);
        } catch (DeadDebtConflictException $e) {
            return response()->json([
                'message' => 'conflict',
                'server_revision' => $e->serverRevision,
                'record' => $e->record,
            ], 409);
        }

        return response()->json(['data' => $rows]);
    }

    public function importMissing(Request $request, DeadDebtLedger $ledger): JsonResponse
    {
        $data = $request->validate([
            'records' => 'required|array|max:500',
        ]);

        return response()->json([
            'data' => $ledger->importMissing($this->companyId(), $data['records']),
        ]);
    }

    private function companyId(): int
    {
        return (int) auth()->user()->companyId();
    }
}
