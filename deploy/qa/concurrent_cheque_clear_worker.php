<?php
/**
 * Child process for ConcurrentChequeClearTest.
 *
 * usage: php concurrent_cheque_clear_worker.php <cheque_hash> <api_token> <api_secret> <status_out_file>
 */

use App\Models\OdayCheque;
use Illuminate\Contracts\Console\Kernel as ConsoleKernel;
use Illuminate\Contracts\Http\Kernel as HttpKernel;
use Illuminate\Http\Request;

$root = getenv('ODAY_APP_ROOT') ?: dirname(__DIR__, 2);
if (! is_dir($root)) {
    fwrite(STDERR, "Invalid ODAY_APP_ROOT: {$root}\n");
    exit(1);
}

chdir($root);

foreach ([
    'APP_KEY', 'APP_ENV', 'DB_CONNECTION', 'DB_HOST', 'DB_PORT', 'DB_DATABASE', 'DB_USERNAME', 'DB_PASSWORD',
    'DB_HOST3', 'DB_PORT3', 'DB_DATABASE3', 'DB_USERNAME3', 'DB_PASSWORD3', 'ODAY_QA_AUDIT',
] as $key) {
    $value = getenv($key);
    if ($value !== false) {
        putenv("{$key}={$value}");
        $_ENV[$key] = $value;
        $_SERVER[$key] = $value;
    }
}

require $root.'/vendor/autoload.php';
$app = require $root.'/bootstrap/app.php';
$app->make(ConsoleKernel::class)->bootstrap();

$hash = $argv[1] ?? '';
$token = $argv[2] ?? '';
$secret = $argv[3] ?? '';
$outFile = $argv[4] ?? '';

if ($hash === '' || $token === '' || $outFile === '') {
    fwrite(STDERR, "usage: concurrent_cheque_clear_worker.php <hash> <token> <secret> <out>\n");
    exit(1);
}

$payload = json_encode(['status' => OdayCheque::STATUS_CLEARED], JSON_THROW_ON_ERROR);

$request = Request::create(
    rtrim((string) config('app.url'), '/')."/api/v1/cheques/{$hash}/transition",
    'POST',
    [],
    [],
    [],
    [
        'HTTP_X_API_TOKEN' => $token,
        'HTTP_X_API_SECRET' => $secret,
        'HTTP_ACCEPT' => 'application/json',
        'CONTENT_TYPE' => 'application/json',
    ],
    $payload,
);

/** @var HttpKernel $kernel */
$kernel = $app->make(HttpKernel::class);
$response = $kernel->handle($request);
$kernel->terminate($request, $response);

file_put_contents($outFile, (string) $response->getStatusCode());
if (! in_array($response->getStatusCode(), [200, 422], true)) {
    // Only synthetic QA; report status, never token or response content.
    fwrite(STDERR, "Cheque worker HTTP ".$response->getStatusCode()."\n");
    if (isset($response->exception)) {
        fwrite(STDERR, get_class($response->exception)." at ".basename($response->exception->getFile()).":".$response->exception->getLine()."\n");
    }
    exit(1);
}

exit(0);