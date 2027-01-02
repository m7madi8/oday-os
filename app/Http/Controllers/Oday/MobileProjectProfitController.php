<?php

namespace App\Http\Controllers\Oday;

use App\Http\Controllers\Controller;
use App\Models\Project;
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

        $user = auth()->user();
        $record = Project::query()->where('company_id', $user->companyId())->whereKey($projectId)->firstOrFail();
        abort_unless($user->can('view', $record) && ($user->isSuperUser() || $user->hasPermission('view_reports')), 403);

        $summary = $profit->summarize((int) $user->companyId(), $projectId, $year);
        if ($summary === null) {
            return response()->json(['message' => 'المشروع غير موجود'], 404);
        }

        return response()->json(['data' => $summary]);
    }
}
