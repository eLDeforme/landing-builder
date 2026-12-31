<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

requireMethod('GET');
if (!consumeToken('download', $_GET['ticket'] ?? null) ||
    empty(readData(FORM_FILE)['download']) || !is_file(PDF_FILE)) {
    fail(403, 'El enlace de descarga no es válido o ya venció.');
}

header('Content-Type: application/pdf');
header('Content-Disposition: attachment; filename="recurso.pdf"');
header('Content-Length: ' . filesize(PDF_FILE));
readfile(PDF_FILE);
