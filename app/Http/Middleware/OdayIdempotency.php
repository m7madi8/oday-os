<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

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
        if (! $user) {
            return response()->json(['message' => 'يجب تسجيل الدخول'], 401);
        }

        // A client explicitly requesting retry safety must never silently receive
        // an unprotected write while a deployment is waiting for its migration.
        if (! DB::getSchemaBuilder()->hasTable('oday_request_idempotency')) {
            return response()->json([
                'message' => 'حماية العمليات غير متاحة مؤقتاً، لم يتم حفظ الطلب.',
                'code' => 'idempotency_unavailable',
            ], 503);
        }

        if (! $request->isJson() || $request->allFiles() !== []) {
            return response()->json(['message' => 'حماية التكرار تتطلب طلب JSON بدون ملفات'], 422);
        }

        $companyId = (int) $user->companyId();
        $userId = (int) $user->id;
        $hash = hash('sha256', json_encode([
            $method, $request->getRequestUri(), $request->getContent(),
            $user->isSuperUser(), $user->permissions(),
        ], JSON_THROW_ON_ERROR));

        $existing = $this->find($companyId, $userId, $key);
        if ($existing) {
            return $this->replayOrConflict($existing, $hash);
        }

        // The reservation, financial DB write and replay record must commit
        // together. Otherwise a process crash can strand a key after the money
        // was posted, or permit a retry of a partially committed operation.
        $connection = DB::connection();
        $level = $connection->transactionLevel();
        $connection->beginTransaction();

        try {
            try {
                $connection->table('oday_request_idempotency')->insert([
                    'company_id' => $companyId,
                    'user_id' => $userId,
                    'idempotency_key' => $key,
                    'request_hash' => $hash,
                    'status' => 'started',
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            } catch (QueryException $exception) {
                $connection->rollBack($level);
                // A concurrent insert waits for the first transaction. Read
                // outside our original snapshot before deciding to replay.
                $existing = $this->find($companyId, $userId, $key);
                if ($existing) {
                    return $this->replayOrConflict($existing, $hash);
                }
                throw $exception;
            }

            $response = $next($request);
            $status = $response->getStatusCode();
            if ($status < 200 || $status >= 300) {
                $connection->rollBack($level);

                return $response;
            }

            $body = $response->getContent();
            if ($body === false) {
                // These keyed routes must return a replayable, non-streaming response.
                throw new \RuntimeException('Idempotent request returned a non-replayable response.');
            }

            $connection->table('oday_request_idempotency')
                ->where('company_id', $companyId)
                ->where('user_id', $userId)
                ->where('idempotency_key', $key)
                ->update([
                    'status' => 'completed',
                    'response_status' => $status,
                    'response_body' => $body,
                    'updated_at' => now(),
                ]);

            $connection->commit();

            return $response;
        } catch (Throwable $exception) {
            if ($connection->transactionLevel() > $level) {
                $connection->rollBack($level);
            }

            throw $exception;
        }
    }

    private function find(int $companyId, int $userId, string $key): ?object
    {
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
                'message' => 'تعذر تأكيد نتيجة العملية السابقة. تحقق من السجل قبل إعادة المحاولة.',
                'code' => 'idempotency_in_progress',
            ], 409);
        }

        return response($existing->response_body, (int) $existing->response_status)
            ->header('Content-Type', 'application/json')
            ->header('Idempotent-Replay', 'true');
    }
}
