<?php
declare(strict_types=1);
// Datos y reglas de las cuentas. No genera HTML: lo usan la web (web.php) y la consola (consola.php).

const DATOS = __DIR__ . '/datos';
const HORA = 3600;
const MIN_CLAVE = 10;

function ajustes(): array
{
    static $ajustes = null;
    return $ajustes ??= json_decode(file_get_contents(DATOS . '/ajustes.json'), true, 8, JSON_THROW_ON_ERROR);
}

/** Dirección pública fija. No se toma de la petición: un encabezado falso alteraría los enlaces. */
function direccion(string $ruta = ''): string
{
    return rtrim(ajustes()['base'], '/') . '/' . $ruta;
}

function guardarJson(string $archivo, array $datos): void
{
    $temporal = tempnam(DATOS, 'tmp-');
    chmod($temporal, 0600);
    file_put_contents($temporal, json_encode($datos, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
    rename($temporal, DATOS . '/' . $archivo);
}

function correo(): ?array
{
    $archivo = DATOS . '/correo.json';
    return is_file($archivo) ? json_decode(file_get_contents($archivo), true, 8, JSON_THROW_ON_ERROR) : null;
}

function db(): PDO
{
    static $db = null;
    if ($db) {
        return $db;
    }
    $db = new PDO('sqlite:' . DATOS . '/cuentas.sqlite', null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $db->exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
    // De las sesiones y los enlaces solo se guarda la huella: leer la base no permite usarlos.
    $db->exec('
        CREATE TABLE IF NOT EXISTS usuarios (
            id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, correo TEXT NOT NULL UNIQUE COLLATE NOCASE,
            clave TEXT, admin INTEGER NOT NULL DEFAULT 0, activo INTEGER NOT NULL DEFAULT 1, creado INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS enlaces (
            huella TEXT PRIMARY KEY, vence INTEGER NOT NULL,
            usuario INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE);
        CREATE TABLE IF NOT EXISTS sesiones (
            huella TEXT PRIMARY KEY, csrf TEXT NOT NULL, vence INTEGER NOT NULL, larga INTEGER NOT NULL,
            usuario INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE);
        CREATE TABLE IF NOT EXISTS intentos (tipo TEXT NOT NULL, hora INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS intentos_tipo ON intentos (tipo, hora);
    ');
    return $db;
}

function consulta(string $sql, mixed ...$valores): PDOStatement
{
    $consulta = db()->prepare($sql);
    $consulta->execute($valores);
    return $consulta;
}

function usuario(int $id): ?array
{
    return consulta('SELECT * FROM usuarios WHERE id = ?', $id)->fetch() ?: null;
}

function porCorreo(string $correo): ?array
{
    return consulta('SELECT * FROM usuarios WHERE correo = ?', trim($correo))->fetch() ?: null;
}

/** Devuelve el identificador nuevo o un texto con el error. */
function crearUsuario(string $nombre, string $correo, bool $admin): int|string
{
    $nombre = trim($nombre);
    $correo = trim($correo);
    if ($nombre === '' || mb_strlen($nombre) > 80 || preg_match('/[\x00-\x1F\x7F]/', $nombre)) {
        return 'Escribe un nombre de hasta 80 caracteres.';
    }
    if (!filter_var($correo, FILTER_VALIDATE_EMAIL)) {
        return 'Revisa el correo.';
    }
    if (porCorreo($correo)) {
        return 'Ya existe un usuario con ese correo.';
    }
    consulta('INSERT INTO usuarios (nombre, correo, admin, creado) VALUES (?, ?, ?, ?)', $nombre, $correo, (int) $admin, time());
    return (int) db()->lastInsertId();
}

/** Enlace de un solo uso, válido 24 horas. Crear uno nuevo anula los anteriores de ese usuario. */
function crearEnlace(int $usuario): string
{
    $codigo = bin2hex(random_bytes(32));
    db()->beginTransaction();
    consulta('DELETE FROM enlaces WHERE usuario = ? OR vence < ?', $usuario, time());
    consulta('INSERT INTO enlaces VALUES (?, ?, ?)', hash('sha256', $codigo), time() + 24 * HORA, $usuario);
    db()->commit();
    return direccion('clave?c=' . $codigo);
}

/** Consultarlo no lo gasta: WhatsApp y los antivirus abren los enlaces antes que la persona. */
function usuarioDeEnlace(string $codigo): ?array
{
    return consulta('SELECT u.* FROM enlaces e JOIN usuarios u ON u.id = e.usuario
        WHERE e.huella = ? AND e.vence > ? AND u.activo = 1', hash('sha256', $codigo), time())->fetch() ?: null;
}

function errorClave(string $clave, string $repetida): ?string
{
    return match (true) {
        mb_strlen($clave) < MIN_CLAVE => 'Usa al menos ' . MIN_CLAVE . ' caracteres.',
        strlen($clave) > 500 => 'La contraseña es demasiado larga.',
        $clave !== $repetida => 'Las contraseñas no coinciden.',
        default => null,
    };
}

function cifrar(string $clave): string
{
    return password_hash($clave, defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_DEFAULT);
}

/** Cambiar la contraseña cierra todas las sesiones y anula los enlaces pendientes. */
function cambiarClave(int $usuario, string $clave): void
{
    $cifrada = cifrar($clave);
    db()->beginTransaction();
    consulta('UPDATE usuarios SET clave = ? WHERE id = ?', $cifrada, $usuario);
    consulta('DELETE FROM sesiones WHERE usuario = ?', $usuario);
    consulta('DELETE FROM enlaces WHERE usuario = ?', $usuario);
    db()->commit();
}

/** Gasta el enlace y cambia la contraseña. Falso si otra petición lo usó antes. */
function usarEnlace(string $codigo, string $clave): bool
{
    $usuario = usuarioDeEnlace($codigo);
    if (!$usuario || !consulta('DELETE FROM enlaces WHERE huella = ?', hash('sha256', $codigo))->rowCount()) {
        return false;
    }
    cambiarClave($usuario['id'], $clave);
    return true;
}

/** Cuenta el intento y responde si aún está dentro del límite. */
function permitido(string $tipo, int $maximo, int $segundos): bool
{
    $tipo = hash('sha256', $tipo);
    consulta('DELETE FROM intentos WHERE hora < ?', time() - 24 * HORA);
    $hechos = consulta('SELECT COUNT(*) FROM intentos WHERE tipo = ? AND hora > ?', $tipo, time() - $segundos)->fetchColumn();
    if ($hechos >= $maximo) {
        return false;
    }
    consulta('INSERT INTO intentos VALUES (?, ?)', $tipo, time());
    return true;
}

function enviarEnlace(array $usuario): bool
{
    $correo = correo();
    if (!$correo) {
        return false;
    }
    require_once __DIR__ . '/mailer.php';
    $texto = "Hola, {$usuario['nombre']}:\n\nAbre este enlace para crear tu contraseña de Landing Builder:\n\n"
        . crearEnlace($usuario['id'])
        . "\n\nSirve una sola vez y vence en 24 horas. Si no lo pediste, ignora este mensaje.";
    return sendMessage(['recipient' => $usuario['correo']] + $correo, 'Crea tu contraseña de Landing Builder', $texto);
}
