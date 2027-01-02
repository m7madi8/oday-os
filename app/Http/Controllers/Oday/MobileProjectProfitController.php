<?php

namespace App\Http\Controllers\Oday;

use App\Http\Controllers\Controller;
use App\Services\Oday\ProjectProfitService;
use App\Utils\Traits\MakesHash;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MobileProjectProfitController extends Controller
{
    use MakesHash;

    public function show(Request $request, string $project, ProjectProfitService $profit): JsonResponse
    {
        $projectId = $this->decodePrimaryKey($project);
        $year = (int) $request->query('year', (int) date('Y'));
        if ($year < 2000 || $year > 2100) {
            return response()->json(['message' => 'سنة غير صالحة'], 422);
        }

        $summary = $profit->summarize((int) auth()->user()->companyId(), $projectId, $year);
        if ($summary === null) {
            return response()->json(['message' => 'المشروع غير موجود'], 404);
        }

        return response()->json(['data' => $summary]);
    }
}
