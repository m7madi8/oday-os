<?php

namespace App\Http\Controllers\Oday;

use App\Http\Controllers\Controller;
use App\Http\Requests\Oday\ManagementActRequest;
use App\Http\Requests\Oday\ManagementInspectRequest;
use App\Services\Oday\Management\OdayRecordManagementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;
use Symfony\Component\HttpKernel\Exception\HttpException;

class RecordManagementController extends Controller
{
    public function __construct(private OdayRecordManagementService $management)
    {
    }

    public function inspect(ManagementInspectRequest $request): JsonResponse
    {
        $data = $this->management->inspect(
            auth()->user(),
            $request->input('entity'),
            (string) $request->input('id'),
        );

        return response()->json(['data' => $data]);
    }

    public function act(ManagementActRequest $request): JsonResponse
    {
        try {
            $data = $this->management->act(
                auth()->user(),
                $request->input('entity'),
                (string) $request->input('id'),
                (string) $request->input('action'),
                $request->input('reason'),
                $request->input('expected_updated_at'),
                (bool) $request->boolean('confirm', true),
                $this->idempotencyKey($request),
                $request->ip(),
                $request->userAgent(),
            );
        } catch (ConflictHttpException $exception) {
            return response()->json([
                'message' => $exception->getMessage(),
                'code' => 'conflict',
            ], 409);
        } catch (HttpException $exception) {
            return response()->json([
                'message' => $exception->getMessage(),
            ], $exception->getStatusCode());
        }

        return response()->json(['data' => $data]);
    }

    private function idempotencyKey(Request $request): ?string
    {
        $key = trim((string) $request->header('Idempotency-Key', ''));

        return $key !== '' ? mb_substr($key, 0, 80) : null;
    }

    public function audits(Request $request): JsonResponse
    {
        $user = auth()->user();
        if (! $user->isSuperUser()) {
            abort(403, 'سجل النشاط متاح لصاحب المكتب والمدير فقط');
        }

        $paginator = $this->management->listAudits($user, $request->all());

        return response()->json([
            'data' => collect($paginator->items())->map(
                fn ($audit) => $this->management->presentAudit($audit)
            )->values(),
            'meta' => [
                'pagination' => [
                    'total' => $paginator->total(),
                    'count' => $paginator->count(),
                    'per_page' => $paginator->perPage(),
                    'current_page' => $paginator->currentPage(),
                    'total_pages' => $paginator->lastPage(),
                ],
            ],
        ]);
    }
}
