<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

class OdayIdempotency
{
    public function handle(Request $request, Closure $next): Response
    {
        $key = trim((string) $request->header('Idempotency-Key', ''));
        $method = strtoupper($request->method());
        if ($key === '' || ! in_array($method, ['POST', 'PUT', 'PATCH'], true)) {
            return $next($request);
        }
        if (str_contains($request->path(), 'oday/management/')) {
            return $next($request);
        }
        if (strlen($key) > 80 || ! preg_match('/^[A-Za-z0-9._:-]+$/', $key)) {
            return response()->json(['message' => 'مفتاح التكرار غير صالح'], 422);
        }

        $user = $request->user();
        if (! $user || ! DB::getSchemaBuilder()->hasTable('oday_request_idempotency')) {
            return $next($request);
        }

        $companyId = (int) $user->companyId();
        $userId = (int) $user->id;
        $hash = hash('sha256', $method.'|'.$request->path().'|'.$request->getContent());

        $existing = $this->find($companyId, $userId, $key);
        if ($existing) {
            return $this->replayOrConflict($existing, $hash);
        }

        try {
            DB::table('oday_request_idempotency')->insert([
                'company_id' => $companyId,
                'user_id' => $userId,
                'idempotency_key' => $key,
                'request_hash' => $hash,
                'status' => 'started',
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        } catch (QueryException) {
            $existing = $this->find($companyId, $userId, $key);

            return $existing ? $this->replayOrConflict($existing, $hash) : response()->json(['message' => 'تعذر تأكيد العملية'], 409);
        }

        $response = $next($request);
        $status = $response->getStatusCode();
        if ($status >= 200 && $status < 300) {
            DB::table('oday_request_idempotency')
                ->where('company_id', $companyId)
                ->where('user_id', $userId)
                ->where('idempotency_key', $key)
                ->update([
                    'status' => 'completed',
                    'response_status' => $status,
                    'response_body' => $response->getContent(),
                    'updated_at' => now(),
                ]);
        } else {
            DB::table('oday_request_idempotency')
                ->where('company_id', $companyId)
                ->where('user_id', $userId)
                ->where('idempotency_key', $key)
                ->where('status', 'started')
                ->delete();
        }

        return $response;
    }

    private function find(int $companyId, int $userId, string $key): ?object
    {
        if (! DB::getSchemaBuilder()->hasTable('oday_request_idempotency')) {
            return null;
        }

        return DB::table('oday_request_idempotency')
            ->where('company_id', $companyId)
            ->where('user_id', $userId)
            ->where('idempotency_key', $key)
            ->first();
    }

    private function replayOrConflict(object $existing, string $hash): Response
    {
        if ((string) $existing->request_hash !== $hash) {
            return response()->json([
                'message' => 'مفتاح التكرار مستخدم لعملية مختلفة',
                'code' => 'idempotency_conflict',
            ], 409);
        }
        if ((string) $existing->status !== 'completed' || $existing->response_body === null) {
            return response()->json([
                'message' => 'العملية قيد التنفيذ. أعد المحاولة بعد لحظات.',
                'code' => 'idempotency_in_progress',
            ], 409);
        }

        return response($existing->response_body, (int) $existing->response_status)
            ->header('Content-Type', 'application/json')
            ->header('Idempotent-Replay', 'true');
    }
}
