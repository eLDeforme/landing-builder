<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';
requireMethod('GET', 'POST');

if (is_file(CONFIG_FILE) || !is_file(SETUP_FILE)) {
    fail(404, 'Página no disponible.');
}
if (!is_writable($private) || !is_file(FORM_FILE)) {
    fail(503, 'Verifica los permisos y el esquema de la carpeta privada.');
}
foreach (['filter', 'ctype', 'mbstring', 'session', 'openssl'] as $extension) {
    if (!extension_loaded($extension)) {
        fail(503, "Activa la extensión PHP $extension en el hosting.");
    }
}

function posted(string $name): string
{
    return is_string($_POST[$name] ?? null) ? $_POST[$name] : '';
}

function escape(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** Serializes setup to prevent two browser tabs installing different credentials. */
function install(string $private): ?string
{
    if (!consumeToken('setup', posted('csrf'))) {
        return 'La sesión venció. Comprueba que tu navegador permita cookies y vuelve a intentarlo.';
    }
    $setup = readData(SETUP_FILE);
    limitRequests('setup', $setup['keyHash'], 10, 100, 600);
    if (!hash_equals($setup['keyHash'], hash('sha256', trim(posted('key'))))) {
        return 'La clave de instalación no coincide. Utiliza la clave que recibiste al exportar.';
    }
    $host = trim(posted('host'));
    $sender = trim(posted('sender'));
    $recipient = trim(posted('recipient'));
    $password = posted('password');
    if (!filter_var($host, FILTER_VALIDATE_DOMAIN, FILTER_FLAG_HOSTNAME) ||
        !in_array(posted('port'), ['465', '587'], true)) {
        return 'Revisa el nombre del servidor SMTP y el puerto.';
    }
    if (!filter_var($sender, FILTER_VALIDATE_EMAIL) || !filter_var($recipient, FILTER_VALIDATE_EMAIL) ||
        $password === '' || strlen($password) > 1024 || preg_match('/[\r\n\x00]/', $password)) {
        return 'Revisa el correo de origen, la contraseña y el destinatario.';
    }

    $lock = fopen(SETUP_FILE, 'r');
    if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) {
        return 'Hay otra instalación en curso. Vuelve a intentarlo más tarde.';
    }
    try {
        clearstatcache();
        if (is_file(CONFIG_FILE) || !is_file(SETUP_FILE)) {
            fail(404, 'Página no disponible.');
        }
        $settings = [
            'host' => $host, 'port' => (int) posted('port'),
            'sender' => $sender, 'password' => $password, 'recipient' => $recipient,
            'secret' => bin2hex(random_bytes(32)),
        ];
        require_once $private . '/mailer.php';
        if (!sendMessage($settings, 'Prueba del formulario de contacto',
                'El formulario está conectado al servidor de correo. Este mensaje confirma la prueba de envío.')) {
            return 'El servidor no aceptó el correo de prueba. Verifica el host, el puerto, el certificado y los datos de la cuenta.';
        }
        // Atomic publication. Never overwrite a live configuration.
        $temp = tempnam($private, 'smtp-');
        if (!$temp || dirname($temp) !== $private || !chmod($temp, 0600)) {
            return 'No se pudo crear la configuración. Revisa los permisos de la carpeta privada.';
        }
        $json = json_encode($settings, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT);
        if (file_put_contents($temp, $json) !== strlen($json) || !rename($temp, CONFIG_FILE)) {
            unlink($temp);
            return 'No se pudo guardar la configuración en la carpeta privada.';
        }
        unlink(SETUP_FILE);
        return null;
    } finally {
        fclose($lock);
    }
}

$submitted = $_SERVER['REQUEST_METHOD'] === 'POST';
$error = $submitted ? install($private) : null;
$done = $submitted && $error === null;
$csrf = $done ? '' : issueToken('setup', 1800);
header('Content-Type: text/html; charset=utf-8');
?>
<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Conexión de correo</title>
  <link rel="stylesheet" href="instalar.css">
</head>
<body>
<main>
  <span class="tag">Configuración inicial</span>
  <?php if ($done): ?>
    <h1>El formulario está listo</h1>
    <p>El servidor SMTP aceptó el mensaje de prueba. Revisa la bandeja del destinatario y la carpeta de correo no deseado.</p>
    <p>La configuración quedó guardada en la carpeta privada. Este instalador ya está bloqueado.</p>
    <a href="../">Ver la página</a>
  <?php else: ?>
    <h1>Conecta tu correo</h1>
    <p>Usa los datos de correo saliente de tu proveedor. Al finalizar, el formulario enviará las solicitudes únicamente al destinatario que indiques.</p>
    <?php if ($error): ?><p class="error" role="alert"><?= escape($error) ?></p><?php endif ?>
    <form action="instalar.php" method="post" autocomplete="off">
      <input type="hidden" name="csrf" value="<?= $csrf ?>">
      <label>Clave única de instalación
        <input name="key" type="password" autocomplete="off" required>
      </label>
      <div class="pair">
        <label>Servidor SMTP
          <input name="host" placeholder="mail.ejemplo.cl" autocapitalize="none" spellcheck="false" value="<?= escape(posted('host')) ?>" required>
        </label>
        <label>Puerto y cifrado
          <select name="port">
            <option value="587">587 · STARTTLS</option>
            <option value="465" <?= posted('port') === '465' ? 'selected' : '' ?>>465 · TLS</option>
          </select>
        </label>
      </div>
      <label>Cuenta del dominio
        <input name="sender" type="email" placeholder="web@ejemplo.cl" value="<?= escape(posted('sender')) ?>" required>
      </label>
      <label>Contraseña SMTP
        <input name="password" type="password" autocomplete="off" required>
      </label>
      <label>Destinatario de las consultas
        <input name="recipient" type="email" placeholder="ventas@ejemplo.cl" value="<?= escape(posted('recipient')) ?>" required>
      </label>
      <button>Enviar prueba y guardar</button>
    </form>
    <small>Se enviará un correo de prueba al destinatario. Si el servidor lo acepta, el instalador se bloqueará.</small>
  <?php endif ?>
</main>
</body>
</html>
