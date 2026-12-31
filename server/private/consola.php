<?php
declare(strict_types=1);
// Uso por SSH: php consola.php preparar <dirección>  |  php consola.php admin <correo> <nombre>
if (PHP_SAPI !== 'cli') {
    exit;
}
require __DIR__ . '/nucleo.php';
umask(0077);
[$orden, $a, $b] = array_slice($argv, 1) + ['', '', ''];
if ($orden === 'preparar' && str_starts_with($a, 'https://')) {
    is_dir(DATOS) || mkdir(DATOS, 0700);
    guardarJson('ajustes.json', ['base' => $a]);
    db();
    echo consulta('SELECT COUNT(*) FROM usuarios WHERE admin = 1')->fetchColumn(), PHP_EOL;
} elseif ($orden === 'admin') {
    // También sirve para recuperar el acceso si el administrador pierde su contraseña.
    $id = porCorreo($a)['id'] ?? crearUsuario($b ?: 'Administrador', $a, true);
    if (is_string($id)) {
        fwrite(STDERR, $id . PHP_EOL);
        exit(1);
    }
    consulta('UPDATE usuarios SET admin = 1, activo = 1 WHERE id = ?', $id);
    echo crearEnlace($id), PHP_EOL;
} else {
    fwrite(STDERR, "Orden no reconocida.\n");
    exit(1);
}
