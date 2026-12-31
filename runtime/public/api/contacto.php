<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';
require_once $private . '/contact.php';
require_once $private . '/mailer.php';

requireMethod('POST');
$settings = configuration();
$request = contactRequest();
if (!consumeToken('contact', $request['token'] ?? null)) {
    fail(403, 'La sesión venció. Vuelve a enviar el formulario.');
}
if (($request['website'] ?? null) !== '') {
    fail(422, 'No se pudo verificar el formulario.');
}

$form = readData(FORM_FILE);
[$body, $replyTo] = formatContact($form, $request);
if (!empty($form['download']) && !is_readable(PDF_FILE)) {
    fail(503, 'El archivo solicitado no está disponible. Inténtalo más tarde.');
}
limitRequests('contact', $settings['secret'], 5, 50, 600);
$subject = trim($form['subject'] ?? '') ?: 'Nuevo contacto · ' . $form['business'];
$subject = preg_replace('/[\r\n\x00]/', ' ', mb_substr($subject, 0, 200, 'UTF-8'));
if (!sendMessage($settings, $subject, $body, $replyTo)) {
    fail(503, 'No se pudo enviar el mensaje. Inténtalo nuevamente en unos minutos.');
}

$result = [];
if (!empty($form['download'])) {
    $result['download'] = 'api/descargar.php?ticket=' . issueToken('download', 600);
}
respond(200, $result);
