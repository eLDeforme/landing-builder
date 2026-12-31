<?php
declare(strict_types=1);
// Única puerta de entrada. La carpeta privada queda junto a la raíz web, nunca dentro de ella.
ini_set('display_errors', '0');
require dirname(__DIR__, 2) . '/landing_builder_private/web.php';
