<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

requireMethod('GET');
configuration();
respond(200, ['token' => issueToken('contact')]);
