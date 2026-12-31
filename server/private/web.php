<?php
declare(strict_types=1);
// Rutas y páginas. Sin sesión solo se sirven el acceso, los enlaces de contraseña y sus estilos.
require __DIR__ . '/nucleo.php';

const GALLETA = '__Secure-landing-builder';

set_exception_handler(static function (Throwable $e): void {
    // Sin mensaje: podría contener datos personales o rutas.
    error_log('Landing Builder: ' . $e::class . ' en ' . basename($e->getFile()) . ':' . $e->getLine());
    http_response_code(500);
    exit('No se pudo completar la operación. Inténtalo más tarde.');
});
header('Cache-Control: private, no-store');
header('X-LiteSpeed-Cache-Control: no-cache');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: SAMEORIGIN');
header('X-Robots-Tag: noindex, nofollow');
// Los enlaces de contraseña llevan un código en la dirección: no debe salir hacia otros sitios.
header('Referrer-Policy: same-origin');

if (!in_array(strtolower((string) ($_SERVER['HTTPS'] ?? '')), ['on', '1'], true)) {
    http_response_code(403);
    exit('Se requiere HTTPS.');
}

$base = parse_url(direccion(), PHP_URL_PATH);
$ruta = rawurldecode((string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
if (!str_starts_with($ruta, $base)) {
    ir('');
}
$ruta = substr($ruta, strlen($base));
$envio = $_SERVER['REQUEST_METHOD'] === 'POST';

function e(string $texto): string
{
    return htmlspecialchars($texto, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}
function dato(string $nombre): string
{
    return is_string($_POST[$nombre] ?? null) ? $_POST[$nombre] : '';
}
function ir(string $ruta): never
{
    header('Location: ' . direccion($ruta), true, 303);
    exit;
}

function archivo(string $archivo, bool $publico = false): never
{
    $tipos = ['html' => 'text/html; charset=utf-8', 'js' => 'text/javascript', 'css' => 'text/css',
        'webp' => 'image/webp', 'svg' => 'image/svg+xml', 'woff2' => 'font/woff2'];
    header('Content-Type: ' . ($tipos[pathinfo($archivo, PATHINFO_EXTENSION)] ?? 'application/octet-stream'));
    // Los recursos del editor llevan su huella en el nombre, así que nunca quedan desactualizados.
    header('Cache-Control: private, max-age=' . ($publico ? HORA : 7 * 24 * HORA));
    header('Content-Length: ' . filesize($archivo));
    readfile($archivo);
    exit;
}

function pagina(string $titulo, string $contenido, bool $ancha = false): never
{
    header("Content-Security-Policy: default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self'; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
    header('Content-Type: text/html; charset=utf-8');
    echo '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
        '<title>', e($titulo), ' · Landing Builder</title><link rel="icon" href="brand.svg"><link rel="stylesheet" href="cuenta.css">',
        '<script src="cuenta.js" defer></script></head><body><main', $ancha ? ' class="ancha"' : '', '>',
        '<div class="marca"><img src="brand.svg" alt="" width="34" height="34">Landing Builder</div><h1>', e($titulo), '</h1>', $contenido, '</main></body></html>';
    exit;
}
function aviso(?string $texto, string $clase = 'error'): string
{
    return $texto ? '<p class="' . $clase . '" role="' . ($clase === 'error' ? 'alert' : 'status') . '">' . e($texto) . '</p>' : '';
}
function campo(string $etiqueta, string $nombre, string $tipo, string $auto = 'off', string $valor = ''): string
{
    $extra = $tipo === 'password' && $auto === 'new-password' ? ' minlength="' . MIN_CLAVE . '"' : '';
    return "<label>$etiqueta<input name=\"$nombre\" type=\"$tipo\" autocomplete=\"$auto\" value=\"" . e($valor) . "\"$extra required></label>";
}

/** Rechaza formularios enviados desde otro sitio, también antes de iniciar sesión. */
if ($envio) {
    $propio = parse_url(direccion(), PHP_URL_SCHEME) . '://' . parse_url(direccion(), PHP_URL_HOST);
    if (($_SERVER['HTTP_ORIGIN'] ?? '') !== $propio) {
        http_response_code(403);
        pagina('No se pudo continuar', '<p>Vuelve a abrir la página e inténtalo de nuevo.</p><a class="boton" href="./">Volver</a>');
    }
}

// ---------------------------------------------------------------- Sesión
function galleta(string $valor, int $vence): void
{
    setcookie(GALLETA, $valor, ['expires' => $vence, 'path' => parse_url(direccion(), PHP_URL_PATH),
        'secure' => true, 'httponly' => true, 'samesite' => 'Lax']);
}
function sesion(): ?array
{
    $codigo = $_COOKIE[GALLETA] ?? null;
    if (!is_string($codigo) || !preg_match('/^[a-f0-9]{64}$/D', $codigo)) {
        return null;
    }
    $s = consulta('SELECT u.*, s.huella, s.csrf, s.vence, s.larga FROM sesiones s JOIN usuarios u ON u.id = s.usuario
        WHERE s.huella = ? AND s.vence > ? AND u.activo = 1', hash('sha256', $codigo), time())->fetch();
    if (!$s) {
        return null;
    }
    // Se renueva mientras se usa, pero no en cada archivo.
    $duracion = $s['larga'] ? 30 * 24 * HORA : 12 * HORA;
    if ($s['vence'] - time() < $duracion * 0.8) {
        consulta('UPDATE sesiones SET vence = ? WHERE huella = ?', time() + $duracion, $s['huella']);
        if ($s['larga']) {
            galleta($codigo, time() + $duracion);
        }
    }
    return $s;
}
function entrar(int $usuario, bool $larga): void
{
    $codigo = bin2hex(random_bytes(32));
    $vence = time() + ($larga ? 30 * 24 * HORA : 12 * HORA);
    consulta('DELETE FROM sesiones WHERE vence < ?', time());
    consulta('INSERT INTO sesiones VALUES (?, ?, ?, ?, ?)', hash('sha256', $codigo), bin2hex(random_bytes(32)), $vence, (int) $larga, $usuario);
    galleta($codigo, $larga ? $vence : 0);
}

// ---------------------------------------------------------------- Rutas públicas
$ip = $_SERVER['REMOTE_ADDR'] ?? '';
if (in_array($ruta, ['cuenta.css', 'cuenta.js', 'brand.svg', 'dm.woff2'], true)) {
    archivo(__DIR__ . '/estaticos/' . $ruta, true);
}
db(); // Falla aquí si falta SQLite, así la publicación lo detecta y se revierte.
$yo = sesion();

if ($ruta === 'entrar') {
    if ($yo) {
        ir('');
    }
    $error = null;
    if ($envio) {
        $correo = trim(dato('correo'));
        $u = porCorreo($correo);
        if (!permitido("entrar-ip $ip", 30, 900) || !permitido("entrar $ip " . mb_strtolower($correo), 6, 900)) {
            http_response_code(429);
            $error = 'Demasiados intentos. Espera 15 minutos.';
        } else {
            // Siempre se verifica una contraseña: así la demora no revela qué correos existen.
            static $falsa = '$argon2id$v=19$m=65536,t=4,p=1$c29tZXNhbHRzb21lc2FsdA$Zm9yemFyLXVuLWNhbGN1bG8tY29tcGxldG8tMzItYnl0ZXM';
            $correcta = password_verify(dato('clave'), $u['clave'] ?? $falsa);
            if ($correcta && $u && $u['clave'] && $u['activo']) {
                entrar($u['id'], dato('recordar') === '1');
                ir('');
            }
            http_response_code(401);
            $error = 'El correo o la contraseña no coinciden.';
        }
    }
    pagina('Entrar', aviso($error) . '<form method="post">' . campo('Correo', 'correo', 'email', 'username', dato('correo'))
        . campo('Contraseña', 'clave', 'password', 'current-password')
        . '<label class="casilla"><input type="checkbox" name="recordar" value="1"> Mantener sesión iniciada</label>'
        . '<button>Entrar</button></form>' . (correo() ? '<p class="pie"><a href="olvide">Olvidé mi contraseña</a></p>'
            : '<p class="pie">¿Olvidaste tu contraseña? Pide un enlace nuevo al administrador.</p>'));
}

if ($ruta === 'clave') {
    header('Referrer-Policy: same-origin');
    $codigo = $envio ? dato('c') : (is_string($_GET['c'] ?? null) ? $_GET['c'] : '');
    $u = permitido("clave $ip", 40, 900) ? usuarioDeEnlace($codigo) : null;
    if ($u) {
        $error = $envio ? errorClave(dato('clave'), dato('repetida')) : null;
        if ($envio && !$error && usarEnlace($codigo, dato('clave'))) {
            entrar($u['id'], false);
            ir('');
        }
        if (!$envio || $error) {
            pagina('Crea tu contraseña', '<p>Hola, ' . e($u['nombre']) . '. Tu correo de acceso es <b>' . e($u['correo']) . '</b>.</p>' . aviso($error)
                . '<form method="post" action="clave"><input type="hidden" name="c" value="' . e($codigo) . '">'
                . campo('Contraseña nueva', 'clave', 'password', 'new-password') . campo('Repítela', 'repetida', 'password', 'new-password')
                . '<small>Al menos ' . MIN_CLAVE . ' caracteres.</small><button>Guardar y entrar</button></form>');
        }
    }
    http_response_code(410);
    pagina('El enlace ya no sirve', '<p>Se usó, venció o fue reemplazado por otro. Pide uno nuevo.</p><a class="boton" href="entrar">Ir al acceso</a>');
}

if ($ruta === 'olvide' && correo()) {
    if ($envio) {
        $u = porCorreo(dato('correo'));
        $enviar = permitido("olvide-ip $ip", 10, HORA) && permitido('olvide ' . mb_strtolower(trim(dato('correo'))), 3, HORA) && $u && $u['activo'];
        // Se responde antes de enviar: ni el texto ni la demora revelan si la cuenta existe.
        ob_start();
        register_shutdown_function(static function () use ($enviar, $u): void {
            while (ob_get_level()) {
                ob_end_flush();
            }
            flush();
            foreach (['litespeed_finish_request', 'fastcgi_finish_request'] as $terminar) {
                if (function_exists($terminar)) {
                    $terminar();
                    break;
                }
            }
            if ($enviar) {
                enviarEnlace($u);
            }
        });
        pagina('Revisa tu correo', '<p>Si la cuenta existe, recibirás un enlace para crear una contraseña nueva. Mira también en correo no deseado.</p><a class="boton" href="entrar">Volver</a>');
    }
    pagina('Olvidé mi contraseña', '<form method="post">' . campo('Correo', 'correo', 'email', 'username') . '<button>Enviar enlace</button></form><p class="pie"><a href="entrar">Volver</a></p>');
}

// ---------------------------------------------------------------- Desde aquí se necesita sesión
if (!$yo) {
    // A un recurso se le responde 401 para que el editor pueda avisar que la sesión venció.
    if (str_contains($ruta, '.') || str_starts_with($ruta, 'assets/')) {
        http_response_code(401);
        exit('La sesión venció.');
    }
    ir('entrar');
}
if ($envio && !hash_equals($yo['csrf'], dato('csrf'))) {
    http_response_code(403);
    pagina('No se pudo continuar', '<p>La página estuvo abierta demasiado tiempo. Vuelve a cargarla.</p><a class="boton" href="cuenta">Volver</a>');
}
$csrf = '<input type="hidden" name="csrf" value="' . $yo['csrf'] . '">';

// Complemento opcional y privado del servidor: no está en este repositorio y publicar.sh no lo modifica.
// Atiende sus propias rutas y define $premium cuando la persona puede usarlo.
$premium = false;
$complemento = __DIR__ . '/premium/rutas.php';
if (is_file($complemento)) {
    require $complemento;
}

if ($ruta === '' || $ruta === 'index.html') {
    // El editor recibe el nombre para mostrar el botón de la cuenta.
    $html = file_get_contents(__DIR__ . '/editor/index.html');
    header('Content-Type: text/html; charset=utf-8');
    exit(str_replace('</head>', '<meta name="lb-cuenta" content="' . e($yo['nombre']) . '">'
        . ($premium ? '<meta name="lb-premium" content="1">' : '') . '</head>', $html));
}
if ($ruta === 'salir' && $envio) {
    consulta('DELETE FROM sesiones WHERE huella = ?', $yo['huella']);
    galleta('', 1);
    ir('entrar');
}

if ($ruta === 'cuenta') {
    $error = null;
    if ($envio) {
        if (!permitido('cambio ' . $yo['id'], 10, 900)) {
            $error = 'Demasiados intentos. Espera 15 minutos.';
        } elseif (!password_verify(dato('actual'), (string) $yo['clave'])) {
            $error = 'La contraseña actual no coincide.';
        } else {
            $error = errorClave(dato('clave'), dato('repetida'));
        }
        if (!$error) {
            cambiarClave($yo['id'], dato('clave'));
            entrar($yo['id'], (bool) $yo['larga']);
            ir('cuenta?listo=1');
        }
    }
    pagina('Mi cuenta', '<p>' . e($yo['nombre']) . ' · ' . e($yo['correo']) . '</p><nav><a class="boton" href="./">Volver al editor</a>'
        . ($yo['admin'] ? '<a class="boton claro" href="usuarios">Usuarios</a><a class="boton claro" href="correo">Correo</a>' : '')
        . "<form method=\"post\" action=\"salir\">$csrf<button class=\"claro\">Cerrar sesión</button></form></nav>"
        . '<p class="nota">Cerrar sesión no borra tus proyectos de este navegador. En un equipo compartido usa antes «Borrar todos mis proyectos».</p>'
        . '<h2>Cambiar contraseña</h2>' . aviso($error) . aviso(isset($_GET['listo']) && !$envio ? 'Contraseña cambiada.' : null, 'bien')
        . "<form method=\"post\">$csrf" . campo('Contraseña actual', 'actual', 'password', 'current-password')
        . campo('Contraseña nueva', 'clave', 'password', 'new-password') . campo('Repítela', 'repetida', 'password', 'new-password')
        . '<button>Cambiar contraseña</button></form>');
}

// ---------------------------------------------------------------- Administración
if (in_array($ruta, ['usuarios', 'correo'], true) && !$yo['admin']) {
    http_response_code(403);
    pagina('Sin permiso', '<p>Esta página es solo para el administrador.</p><a class="boton" href="./">Volver al editor</a>');
}

if ($ruta === 'usuarios') {
    $error = $bien = $enlace = null;
    if ($envio) {
        $u = usuario((int) dato('id'));
        $accion = dato('accion');
        if ($accion === 'crear') {
            $id = crearUsuario(dato('nombre'), dato('correo'), dato('admin') === '1');
            is_string($id) ? $error = $id : [$enlace, $bien, $u] = [crearEnlace($id), 'Usuario creado. Envíale este enlace:', usuario($id)];
        } elseif (!$u) {
            $error = 'Ese usuario ya no existe.';
        } elseif ($accion === 'enlace' && $u['activo']) {
            [$enlace, $bien] = [crearEnlace($u['id']), 'Enlace nuevo para ' . $u['nombre'] . ':'];
        } elseif ($accion === 'enviar' && $u['activo']) {
            enviarEnlace($u) ? $bien = 'Enlace enviado a ' . $u['correo'] . '.' : $error = 'No se pudo enviar. Revisa la configuración de correo o copia el enlace.';
        } elseif ($u['id'] === $yo['id']) {
            // Evita quedarse sin ningún administrador.
            $error = 'No puedes desactivar ni eliminar tu propia cuenta.';
        } elseif ($accion === 'estado') {
            consulta('UPDATE usuarios SET activo = 1 - activo WHERE id = ?', $u['id']);
            consulta('DELETE FROM sesiones WHERE usuario = ?', $u['id']);
            consulta('DELETE FROM enlaces WHERE usuario = ?', $u['id']);
            $bien = $u['nombre'] . ($u['activo'] ? ' ya no puede entrar.' : ' puede entrar otra vez.');
        } elseif ($accion === 'eliminar') {
            consulta('DELETE FROM usuarios WHERE id = ?', $u['id']);
            $bien = 'Se eliminó a ' . $u['nombre'] . '.';
        }
    }
    $boton = static fn (int $id, string $accion, string $texto, string $extra = '') => "<form method=\"post\"$extra>$csrf<input type=\"hidden\" name=\"id\" value=\"$id\"><button class=\"claro\" name=\"accion\" value=\"$accion\">$texto</button></form>";
    $filas = '';
    foreach (consulta('SELECT * FROM usuarios ORDER BY nombre COLLATE NOCASE') as $u) {
        $estado = !$u['activo'] ? 'Desactivado' : ($u['clave'] ? 'Activo' : 'Sin contraseña');
        $filas .= '<li><div><b>' . e($u['nombre']) . '</b>' . ($u['admin'] ? ' <span class="chip">Administrador</span>' : '') . '<br>' . e($u['correo']) . " · $estado</div><div class=\"acciones\">"
            . ($u['activo'] ? $boton($u['id'], 'enlace', 'Generar enlace') . (correo() ? $boton($u['id'], 'enviar', 'Enviar por correo') : '') : '')
            . ($u['id'] === $yo['id'] ? '' : $boton($u['id'], 'estado', $u['activo'] ? 'Desactivar' : 'Activar')
                . $boton($u['id'], 'eliminar', 'Eliminar', ' data-confirmar="¿Eliminar a ' . e($u['nombre']) . '?"')) . '</div></li>';
    }
    pagina('Usuarios', '<nav><a class="boton" href="./">Volver al editor</a><a class="boton claro" href="cuenta">Mi cuenta</a><a class="boton claro" href="correo">Correo</a>'
        . (is_file($complemento) ? '<a class="boton claro" href="accesos-premium">Accesos premium</a>' : '') . '</nav>'
        . aviso($error) . aviso($bien, 'bien') . ($enlace ? '<div class="enlace"><input id="enlace" readonly aria-label="Enlace para crear contraseña" value="' . e($enlace) . '"><button data-copiar="enlace">Copiar</button></div><small>Sirve una sola vez y vence en 24 horas.</small>' : '')
        . "<ul>$filas</ul><h2>Crear usuario</h2><form method=\"post\" class=\"crear\">$csrf<input type=\"hidden\" name=\"accion\" value=\"crear\">"
        . campo('Nombre', 'nombre', 'text', 'off', $error ? dato('nombre') : '') . campo('Correo', 'correo', 'email', 'off', $error ? dato('correo') : '')
        . '<label class="casilla"><input type="checkbox" name="admin" value="1"> Puede administrar usuarios</label><button>Crear y generar enlace</button></form>', true);
}

if ($ruta === 'correo') {
    $error = null;
    $actual = correo() ?? ['host' => '', 'port' => 587, 'sender' => ''];
    if ($envio) {
        $nuevo = ['host' => trim(dato('host')), 'port' => (int) dato('port'), 'sender' => trim(dato('sender')),
            'password' => dato('clave') !== '' ? dato('clave') : ($actual['password'] ?? '')];
        $mismoBuzon = $nuevo['host'] === $actual['host'] && $nuevo['sender'] === $actual['sender'];
        if (!filter_var($nuevo['host'], FILTER_VALIDATE_DOMAIN, FILTER_FLAG_HOSTNAME) || !in_array($nuevo['port'], [465, 587], true)
            || !filter_var($nuevo['sender'], FILTER_VALIDATE_EMAIL)) {
            $error = 'Revisa el servidor, el puerto y el correo.';
        } elseif ($nuevo['password'] === '' || (dato('clave') === '' && !$mismoBuzon)) {
            // La contraseña guardada nunca se envía a un servidor distinto.
            $error = 'Escribe la contraseña de este buzón.';
        } else {
            require_once __DIR__ . '/mailer.php';
            if (sendMessage(['recipient' => $yo['correo']] + $nuevo, 'Prueba de correo de Landing Builder', 'El envío de enlaces por correo quedó activado.')) {
                guardarJson('correo.json', $nuevo);
                ir('correo?listo=1');
            }
            $error = 'El servidor no aceptó el mensaje de prueba. Revisa los datos.';
        }
        $actual = $nuevo;
    }
    pagina('Correo', '<nav><a class="boton" href="./">Volver al editor</a><a class="boton claro" href="usuarios">Usuarios</a></nav>'
        . '<p>Conecta un buzón para enviar los enlaces por correo y activar «Olvidé mi contraseña». Se enviará una prueba a ' . e($yo['correo']) . '.</p>'
        . aviso($error) . aviso(isset($_GET['listo']) && !$envio ? 'Correo activado. Revisa si llegó la prueba.' : null, 'bien')
        . "<form method=\"post\">$csrf" . campo('Servidor SMTP', 'host', 'text', 'off', $actual['host'])
        . '<label>Puerto<select name="port"><option value="587">587 · STARTTLS</option><option value="465"' . ((int) $actual['port'] === 465 ? ' selected' : '') . '>465 · TLS</option></select></label>'
        . campo('Correo del buzón', 'sender', 'email', 'off', $actual['sender'])
        . '<label>Contraseña del buzón<input name="clave" type="password" autocomplete="new-password"' . (correo() ? ' placeholder="Sin cambios"' : ' required') . '></label>'
        . '<button>Probar y guardar</button></form>');
}

// ---------------------------------------------------------------- Archivos del editor
// La biblioteca de fuentes está aparte porque cambia poco: publicar el editor no la vuelve a subir.
$raiz = realpath(__DIR__ . (str_starts_with($ruta, 'fuentes/') ? '' : '/editor'));
$destino = str_starts_with($ruta, 'fuentes/') && !preg_match('~^fuentes/[a-z0-9-]+\.woff2$~D', $ruta) ? false : realpath($raiz . '/' . $ruta);
if ($destino && str_starts_with($destino, $raiz . '/') && is_file($destino)) {
    archivo($destino);
}
http_response_code(404);
pagina('No encontrada', '<a class="boton" href="' . e($base) . '">Volver al editor</a>');
