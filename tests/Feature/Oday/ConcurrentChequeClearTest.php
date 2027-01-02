<?php

namespace Tests\Feature\Oday;

use PHPUnit\Framework\Attributes\WithoutProcessIsolation;
use App\Models\OdayCheque;
use App\Utils\Traits\MakesHash;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\MockAccountData;
use Tests\TestCase;

#[WithoutProcessIsolation]
class ConcurrentChequeClearTest extends TestCase
{
    use MakesHash;
    use MockAccountData;

    private string $concurrentReference;

    /**
     * Spawned by this test as separate PHP processes (not optional).
     */
    private const WORKER_RELATIVE_PATH = 'deploy/qa/concurrent_cheque_clear_worker.php';

    protected function setUp(): void
    {
        parent::setUp();
        $this->assertConcurrentWorkerAvailable();
        $this->makeTestData();
    }

    private function workerScriptPath(): string
    {
        $override = getenv('ODAY_CONCURRENT_WORKER');
        if (is_string($override) && $override !== '') {
            return $override;
        }

        return base_path(self::WORKER_RELATIVE_PATH);
    }

    private function assertConcurrentWorkerAvailable(): void
    {
        $path = $this->workerScriptPath();
        if (! is_file($path)) {
            $this->fail(
                'Concurrent cheque clear worker is missing at '.$path.'. '.
                'Check out '.self::WORKER_RELATIVE_PATH.' from Git or set ODAY_CONCURRENT_WORKER to a readable PHP script. '.
                'On Windows, security software may block the legacy filename concurrent_clear_worker.php; use concurrent_cheque_clear_worker.php.'
            );
        }
        if (! is_readable($path)) {
            $this->fail('Concurrent cheque clear worker is not readable: '.$path);
        }
    }

    public function test_two_http_workers_do_not_create_two_payments_for_one_cheque(): void
    {
        $dbName = (string) DB::connection()->getDatabaseName();
        $port = (string) DB::connection()->getConfig('port');
        $this->assertNotSame('ninja', $dbName, 'Concurrent clear must not run against the local dev database.');
        $this->assertNotSame('3306', $port, 'Concurrent clear must not run against the local dev MySQL port.');

        $this->concurrentReference = 'CONCURRENT-CLEAR-'.uniqid('', true);
        $cheque = $this->createProcessingCheque();
        $before = (int) DB::table('payments')->where('transaction_reference', $this->concurrentReference)->count();
        $left = tempnam(sys_get_temp_dir(), 'oday-clear-a');
        $right = tempnam(sys_get_temp_dir(), 'oday-clear-b');
        $procs = [
            $this->startWorker($cheque->hashed_id, $left),
            $this->startWorker($cheque->hashed_id, $right),
        ];

        $codes = [];
        foreach ($procs as [$process, $pipes, $file]) {
            $codes[] = $this->finishWorker($process, $pipes, $file);
        }

        $cheque->refresh();
        $payments = (int) DB::table('payments')->where('transaction_reference', $this->concurrentReference)->count();

        $this->assertContains(200, $codes, 'Worker HTTP statuses: '.implode(', ', $codes));
        $this->assertSame($before + 1, $payments, 'Worker HTTP statuses: '.implode(', ', $codes));
        $this->assertNotNull($cheque->payment_id);
        $this->assertSame(OdayCheque::STATUS_CLEARED, $cheque->status);
        foreach ($codes as $code) {
            $this->assertContains($code, [200, 422]);
        }
    }

    private function createProcessingCheque(): OdayCheque
    {
        $created = $this->withHeaders($this->headers())->postJson('/api/v1/cheques', [
            'direction' => 'incoming',
            'cheque_number' => $this->concurrentReference,
            'amount' => '10.10',
            'currency' => 'ILS',
            'client_id' => $this->client->hashed_id,
            'issue_date' => Carbon::today()->toDateString(),
            'due_date' => Carbon::today()->addMonth()->toDateString(),
        ]);
        $created->assertCreated();
        $cheque = OdayCheque::find($this->decodePrimaryKey($created->json('data.id')));
        foreach ([OdayCheque::STATUS_DEPOSITED, OdayCheque::STATUS_PROCESSING] as $status) {
            $this->withHeaders($this->headers())
                ->postJson("/api/v1/cheques/{$cheque->hashed_id}/transition", ['status' => $status])
                ->assertOk();
        }

        return $cheque->fresh();
    }

    /**
     * @return array{0: resource, 1: array<int, resource>, 2: string}
     */
    private function startWorker(string $hash, string $file): array
    {
        $worker = $this->workerScriptPath();
        $command = [
            PHP_BINARY,
            '-d',
            'memory_limit=512M',
            $worker,
            $hash,
            (string) $this->token,
            (string) config('ninja.api_secret'),
            $file,
        ];
        $pipes = [];
        // Windows child processes do not inherit PHPUnit env from $_ENV; pass $_SERVER + explicit QA keys.
        $env = array_filter(
            array_merge(getenv(), $_SERVER),
            static fn ($value) => is_string($value) && $value !== '',
        );
        foreach ([
            'APP_KEY',
            'APP_ENV',
            'DB_CONNECTION',
            'DB_HOST',
            'DB_PORT',
            'DB_DATABASE',
            'DB_USERNAME',
            'DB_PASSWORD',
            'DB_HOST3',
            'DB_PORT3',
            'DB_DATABASE3',
            'DB_USERNAME3',
            'DB_PASSWORD3',
            'ODAY_QA_AUDIT',
        ] as $key) {
            $value = getenv($key);
            if ($value !== false && $value !== '') {
                $env[$key] = $value;
            }
        }
        $env['ODAY_APP_ROOT'] = base_path();
        $env['APP_ENV'] = 'testing';
        $env['APP_URL'] = (string) config('app.url');
        $env['REQUIRE_HTTPS'] = 'false';
        $env['MULTI_DB_ENABLED'] = 'false';
        $env['HASH_SALT'] = (string) config('ninja.hash_salt');
        $process = proc_open($command, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, base_path(), $env);
        $this->assertIsResource($process);

        return [$process, $pipes, $file];
    }

    /**
     * @param  array<int, resource>  $pipes
     */
    private function finishWorker($process, array $pipes, string $file): int
    {
        $stdout = stream_get_contents($pipes[1]);
        $stderr = stream_get_contents($pipes[2]);
        fclose($pipes[1]);
        fclose($pipes[2]);
        $exit = proc_close($process);
        $code = trim((string) @file_get_contents($file));
        @unlink($file);
        $this->assertSame(0, $exit, trim($stdout."\n".$stderr));
        $this->assertNotSame('', $code);

        return (int) $code;
    }

    /**
     * @return array<string, string>
     */
    private function headers(): array
    {
        return [
            'X-API-SECRET' => config('ninja.api_secret'),
            'X-API-TOKEN' => $this->token,
        ];
    }
}
