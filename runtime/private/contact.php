<?php
declare(strict_types=1);

const MAX_BODY = 131072;

function contactRequest(): array
{
    $mime = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
    if ($mime !== 'application/json') {
        fail(415, 'Se esperaba un formulario JSON.');
    }
    $json = file_get_contents('php://input', false, null, 0, MAX_BODY + 1);
    if ($json === false || strlen($json) > MAX_BODY) {
        fail(413, 'El formulario supera el tamaño permitido.');
    }
    try {
        $request = json_decode($json, true, 8, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        fail(400, 'No se pudo leer el formulario.');
    }
    if (!is_array($request) || !is_array($request['fields'] ?? null) ||
        array_diff(array_keys($request), ['token', 'website', 'fields', 'utm'])) {
        fail(400, 'La solicitud no es válida.');
    }
    return $request;
}

function isVisible(array $field, array $schema, array $values): bool
{
    $condition = $field['condition'] ?? null;
    if (!$condition) {
        return true;
    }
    $source = $condition['fieldId'];
    if (!isset($schema[$source]) || isset($schema[$source]['condition'])) {
        fail(503, 'Hay una regla inválida en la configuración del formulario.');
    }
    $value = $values[$source] ?? '';
    if ($schema[$source]['type'] === 'checkbox') {
        $value = in_array($value, [true, 'true', 'on'], true);
    }
    if (is_array($value)) {
        return in_array($condition['value'], $value, true);
    }
    if (is_bool($value)) {
        $value = $value ? 'true' : 'false';
    }
    return $condition['value'] === $value;
}

function invalidField(array $field): never
{
    fail(422, 'Revisa el campo «' . $field['label'] . '».');
}

function validateValue(array $field, mixed $value): string
{
    $type = $field['type'];
    $required = $field['required'] ?? false;
    if ($type === 'checkbox') {
        $checked = in_array($value, [true, 'true', 'on'], true);
        if (!$checked && ($required || !in_array($value, [null, false, '', 'false'], true))) {
            invalidField($field);
        }
        return $checked ? 'Sí' : 'No';
    }
    if ($type === 'multiselect') {
        $value ??= [];
        if (!is_array($value) || !array_is_list($value) || ($required && !$value)) {
            invalidField($field);
        }
        foreach ($value as $choice) {
            if (!is_string($choice) || !in_array($choice, $field['options'] ?? [], true)) {
                invalidField($field);
            }
        }
        return implode(', ', array_unique($value));
    }
    $value ??= '';
    if (!is_string($value) || preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', $value) ||
        ($type !== 'textarea' && preg_match('/[\r\n]/', $value))) {
        invalidField($field);
    }
    if (!in_array($type, ['select', 'radio'], true)) {
        $value = trim($value);
    }
    if ($value === '' && !$required) {
        return '';
    }
    $defaultLimit = $type === 'textarea' ? 5000 : 500;
    $limit = in_array($type, ['select', 'radio', 'hidden'], true)
        ? 4000
        : min(20000, ($field['maxLength'] ?? 0) ?: $defaultLimit);
    if ($value === '' || mb_strlen($value, 'UTF-8') > $limit ||
        mb_strlen($value, 'UTF-8') < ($field['minLength'] ?? 0)) {
        invalidField($field);
    }
    $valid = match ($type) {
        'text', 'textarea', 'hidden' => true,
        'email' => filter_var($value, FILTER_VALIDATE_EMAIL) !== false,
        'tel' => preg_match('/^\+?[\d ().-]{5,32}$/D', $value) && preg_match('/\d/', $value),
        'number' => is_numeric($value) && is_finite((float) $value),
        'date' => preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $value, $parts) &&
            checkdate((int) $parts[2], (int) $parts[3], (int) $parts[1]),
        'time' => preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/D', $value),
        'select', 'radio' => in_array($value, $field['options'] ?? [], true),
        default => false,
    };
    if (!$valid) {
        invalidField($field);
    }
    return $value;
}

/** Returns only the body and Reply-To, never SMTP routing information. */
function formatContact(array $form, array $request): array
{
    $schema = array_column($form['fields'], null, 'id');
    $values = $request['fields'];
    if (array_diff_key($values, $schema)) {
        fail(422, 'El formulario cambió. Recarga la página.');
    }
    foreach ($schema as $id => $field) {
        // Hidden defaults apply both to display conditions and to the email.
        if ($field['type'] === 'hidden' && isset($field['placeholder'])) {
            $values[$id] = $field['placeholder'];
        }
    }
    $lines = ['Nuevo contacto · ' . $form['business'], gmdate('d/m/Y H:i') . ' UTC', ''];
    $reply = null;
    $hasContent = false;
    foreach ($schema as $id => $field) {
        if (!isVisible($field, $schema, $values)) {
            continue;
        }
        $value = validateValue($field, $values[$id] ?? null);
        if ($value === '') {
            continue;
        }
        if ($field['type'] === 'email') {
            $reply ??= $value;
        }
        // A hidden default or a consent checkbox alone isn't a contact.
        $hasContent = $hasContent || !in_array($field['type'], ['hidden', 'checkbox'], true);
        $lines[] = $field['label'] . ': ' . preg_replace('/\R/u', "\n    ", $value);
    }
    if (!$hasContent) {
        fail(422, 'Completa al menos un campo además de las casillas.');
    }
    foreach (['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'] as $key) {
        $tag = $request['utm'][$key] ?? null;
        if (is_string($tag) && trim($tag) !== '' && !preg_match('/[\x00-\x1F\x7F]/', $tag)) {
            $lines[] = $key . ': ' . mb_substr(trim($tag), 0, 200, 'UTF-8');
        }
    }
    return [implode("\n", $lines), $reply];
}
