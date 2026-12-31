<?php
declare(strict_types=1);

const CONFIG_FILE = __DIR__ . '/config.json';
const SETUP_FILE = __DIR__ . '/installation.json';
const FORM_FILE = __DIR__ . '/form.json';
const PDF_FILE = __DIR__ . '/recurso.pdf';

function readData(string $file): array
{
    return json_decode(file_get_contents($file), true, 32, JSON_THROW_ON_ERROR);
}

function configuration(): array
{
    if (!is_file(CONFIG_FILE)) {
        fail(503, 'El formulario todavía no está disponible.');
    }
    return readData(CONFIG_FILE);
}

/** Only random values and expiration times enter the PHP session. */
function startSession(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    session_cache_limiter('');
    session_name('__Host-landing');
    if (!session_start([
        'use_only_cookies' => 1,
        'use_strict_mode' => 1,
        'cookie_secure' => 1,
        'cookie_httponly' => 1,
        'cookie_samesite' => 'Lax',
        'cookie_path' => '/',
        'cookie_domain' => '',
        'cookie_lifetime' => 0,
        'gc_maxlifetime' => 3600,
    ])) {
        fail(503, 'No se pudo abrir una sesión segura.');
    }
}

function issueToken(string $purpose, int $ttl = 3600): string
{
    startSession();
    $token = bin2hex(random_bytes(32));
    $tokens = array_filter($_SESSION[$purpose] ?? [], static fn (int $until) => $until > time());
    $tokens[hash('sha256', $token)] = time() + $ttl;
    $_SESSION[$purpose] = array_slice($tokens, -12, null, true);
    session_write_close();
    return $token;
}

function consumeToken(string $purpose, mixed $token): bool
{
    if (!is_string($token) || !preg_match('/^[a-f0-9]{64}$/D', $token)) {
        return false;
    }
    startSession();
    $key = hash('sha256', $token);
    $until = $_SESSION[$purpose][$key] ?? 0;
    unset($_SESSION[$purpose][$key]);
    session_write_close();
    return $until > time();
}

/**
 * One locked file per operation. A sliding window keeps it bounded and drops
 * expired counters on the next request. No raw IPs or submitted fields.
 */
function limitRequests(string $action, string $secret, int $perIp, int $global, int $seconds): void
{
    $file = fopen(__DIR__ . "/limits-$action.json", 'c+');
    if (!$file || !flock($file, LOCK_EX)) {
        fail(503, 'El formulario está temporalmente ocupado.');
    }
    try {
        $now = time();
        $ipKey = hash_hmac('sha256', $_SERVER['REMOTE_ADDR'] ?? 'unknown', $secret);
        $entries = json_decode(stream_get_contents($file) ?: '[]', true, 3, JSON_THROW_ON_ERROR);
        $recent = array_values(array_filter($entries, static fn (array $entry) => $entry[0] > $now - $seconds));
        $fromThisIp = array_filter($recent, static fn (array $entry) => $entry[1] === $ipKey);
        if (count($recent) >= $global || count($fromThisIp) >= $perIp) {
            header('Retry-After: ' . $seconds);
            fail(429, 'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.');
        }
        $recent[] = [$now, $ipKey];
        $json = json_encode($recent, JSON_THROW_ON_ERROR);
        if (!rewind($file) || !ftruncate($file, 0) || fwrite($file, $json) !== strlen($json) || !fflush($file)) {
            fail(503, 'El formulario está temporalmente ocupado.');
        }
    } finally {
        fclose($file);
    }
}
