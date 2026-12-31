<?php
declare(strict_types=1);

// Common response policy. It also applies if a deployment is incomplete.
ini_set('display_errors', '0');
ini_set('zend.exception_ignore_args', '1');
header('Cache-Control: private, no-store, no-cache, max-age=0');
header('X-LiteSpeed-Cache-Control: no-cache, no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('X-Frame-Options: DENY');
header('X-Robots-Tag: noindex, nofollow');
header("Content-Security-Policy: default-src 'none'; style-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'");

function respond(int $status, array $data): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => $status < 400] + $data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    exit;
}

function fail(int $status, string $reason): never
{
    respond($status, ['error' => $reason]);
}

set_exception_handler(static function (Throwable $exception): void {
    // Never log raw PHPMailer exceptions, POST bodies, or credentials.
    error_log('Landing: error interno en ' . basename($exception->getFile()) . ' (' . $exception->getLine() . ')');
    fail(500, 'No se pudo completar la operación. Inténtalo más tarde.');
});

function requireMethod(string ...$methods): void
{
    if (!in_array($_SERVER['REQUEST_METHOD'], $methods, true)) {
        header('Allow: ' . implode(', ', $methods));
        fail(405, 'Método no permitido.');
    }
}

if (!in_array(strtolower((string) ($_SERVER['HTTPS'] ?? '')), ['on', '1'], true)) {
    fail(403, 'Se requiere una conexión HTTPS.');
}
if (PHP_VERSION_ID < 80300) {
    fail(503, 'Se necesita PHP 8.3 o superior.');
}

$root = realpath($_SERVER['DOCUMENT_ROOT'] ?? '');
$private = realpath(dirname(__DIR__, 2) . '/landing_private');
if (!$private || !$root || str_starts_with($private . '/', $root . '/') || !is_file($private . '/common.php')) {
    fail(503, 'Revisa la carpeta privada de la instalación.');
}
require_once $private . '/common.php';
