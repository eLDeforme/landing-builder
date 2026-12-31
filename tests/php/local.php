<?php
// Loaded via auto_prepend_file only in the local test PHP process.
namespace PHPMailer\PHPMailer;

if (PHP_SAPI !== 'cli-server') {
    exit;
}
if (($_SERVER['HTTP_X_TEST_HTTPS'] ?? '') === '1') {
    $_SERVER['HTTPS'] = 'on';
}

// Route only the local test account to unprivileged loopback ports. PHP
// still negotiates the TLS session and verifies the test server certificate.
function stream_socket_client($target, &$errno, &$error, $timeout, $flags, $context)
{
    $addresses = [
        '127.0.0.1:587' => '127.0.0.1:' . getenv('TEST_SMTP'),
        'ssl://127.0.0.1:465' => 'ssl://127.0.0.1:' . getenv('TEST_TLS'),
    ];
    if (!isset($addresses[$target])) {
        throw new \RuntimeException('Unexpected SMTP destination');
    }
    return \stream_socket_client($addresses[$target], $errno, $error, $timeout, $flags, $context);
}
