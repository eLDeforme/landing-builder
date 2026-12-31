# Servicio PHP del formulario

## Instalación en Enhance

El generador exporta el contenido de `runtime/public` a la raíz del dominio y el de `runtime/private` a una carpeta hermana llamada `landing_private`. En una instalación ordinaria se verá así en el administrador de archivos.

```text
directorio del sitio/
├── public_html/             ← raíz pública del dominio
│   ├── index.html
│   ├── assets/
│   └── api/
└── landing_private/         ← solo accesible para PHP y el usuario del hosting
    ├── PHPMailer/
    ├── common.php
    ├── contact.php
    ├── mailer.php
    ├── form.json
    ├── installation.json    ← se elimina al finalizar
    ├── config.json          ← se crea al finalizar
    └── recurso.pdf          ← opcional
```

1. Comprueba la raíz asignada al dominio en Enhance. Si tienes una web anterior, guarda una copia antes de desplegar la landing. Extrae el paquete **un nivel por encima** de la raíz pública. Si el dominio tiene otra raíz, coloca en ella solo el contenido de `public_html`. Mantén `landing_private` fuera de la raíz de todos los dominios y subdominios. El administrador de archivos debe dejar a PHP leer y escribir ahí. No concedas permisos de escritura a todo el mundo.
2. Selecciona PHP 8.3 o posterior y activa `filter`, `ctype`, `mbstring`, `openssl` y `session`. El sitio necesita HTTPS. Si hay proxy inverso, el hosting debe comunicar HTTPS a PHP de forma confiable y restaurar la IP original en `REMOTE_ADDR`. El código ignora encabezados de proxy enviados directamente por el cliente.
3. Abre `https://tudominio.cl/api/instalar.php` con la clave que recibiste al exportar. Si Enhance gestiona el correo, consulta los datos SMTP de la cuenta del dominio en el panel. La dirección completa es el usuario y el remitente. El puerto 587 usa STARTTLS y el 465, TLS implícito. El destinatario es una dirección fija elegida por el responsable del sitio.
4. Al pulsar **Enviar prueba y guardar**, el servidor debe aceptar un mensaje de prueba. Solo entonces se guarda `config.json` con permisos de propietario y se bloquea el instalador. Confirma también la recepción en el buzón. La aceptación por el servidor de correo por sí sola no garantiza la entrega.
5. Prueba un contacto normal desde la web y revisa el encabezado de respuesta. Si activaste una descarga, comprueba que el archivo se descargue en el mismo navegador. Si hay una CDN configurada para cachear todo, excluye `/api/*`. Las respuestas PHP incluyen directivas de no almacenamiento para el navegador y LiteSpeed.

Para actualizar, conserva `landing_private/config.json` y omite `installation.json`, `api/instalar.php` y `api/instalar.css`. Reemplaza los demás archivos de la exportación sin borrar el directorio completo. Purga la caché pública al publicar. Elimina manualmente los recursos privados antiguos que ya no necesites.

Si cambias la contraseña del buzón, actualiza la propiedad `password` de `config.json` mediante el administrador de archivos del hosting. El archivo contiene una contraseña en texto legible para PHP. No lo incluyas en un ZIP que vayas a compartir.

## Contrato del generador

- Para una instalación nueva, crea `landing_private/installation.json` con `{"keyHash":"<sha256 hexadecimal de la clave>"}`. La clave original debe ser aleatoria, de al menos 128 bits y permanecer fuera del directorio público.
- En `landing_private/form.json`, guarda `business`, el asunto opcional `subject`, los `fields` del proyecto y un indicador booleano `download`. Si descargas un archivo, incluye `landing_private/recurso.pdf`.
- La forma de cada campo es `{id, type, label, required, options?, placeholder?, maxLength?, condition?}`. Una condición compara `{fieldId, value}` con una entrada que carece a su vez de condición. Para una casilla se compara con `"true"` o `"false"`, y para selección múltiple se comprueba la pertenencia. El valor de los campos ocultos se toma del esquema exportado.
- `GET api/token.php` devuelve `{ok:true, token}`. Usa credenciales de origen propio. Se necesita la cookie de sesión, marcada Secure, HttpOnly y SameSite=Lax. El token dura hasta una hora o hasta el primer intento. Solicita otro al reintentar.
- `POST api/contacto.php` acepta JSON de hasta 128 KiB. En `fields` envía cadenas, booleanos para casillas y listas de cadenas para selección múltiple. Deja el campo trampa `website` vacío. Se admiten `utm_source`, `utm_medium`, `utm_campaign`, `utm_term` y `utm_content` dentro de `utm`.
- En caso de éxito, devuelve `{ok:true}` y opcionalmente `download`, una ruta de descarga de un solo uso válida durante diez minutos en el mismo navegador. Los errores devuelven `{ok:false,error}`. El primer correo válido enviado por el visitante se utiliza como `Reply-To`. El mensaje incluye texto plano y HTML escapado.

```json
{
  "token": "…",
  "website": "",
  "fields": {"id1": "Ana", "id2": "ana@example.org", "id3": true},
  "utm": {"utm_source": "campana"}
}
```

Los envíos tienen un límite de cinco intentos por IP y cincuenta por sitio cada diez minutos. Se guardan marcas de tiempo y huellas HMAC de las IP en la carpeta privada. El siguiente intento purga los registros vencidos. Las sesiones contienen identificadores aleatorios y tiempos de expiración. El código no escribe consultas en disco ni incluye el cuerpo en los registros de errores. Los registros del hosting y el buzón tienen sus propias políticas de retención. La configuración presupone una sola instancia PHP con el mismo sistema de archivos y sesiones compartidas entre procesos.

## Dependencia incluida

Se distribuyen los archivos originales `Exception.php`, `SMTP.php`, `PHPMailer.php` y `LICENSE` de [PHPMailer 7.5.0](https://github.com/PHPMailer/PHPMailer/releases/tag/v7.5.0) bajo LGPL-2.1. Se puede reemplazar la biblioteca en `landing_private/PHPMailer/src` sin recompilar la aplicación PHP. Para actualizar la copia del generador sustituye también `runtime/private/PHPMailer` y vuelve a ejecutar las pruebas.

## Prueba local

Con PHP CLI, Python 3.10 o superior y OpenSSL disponibles, ejecuta desde la raíz del proyecto.

```sh
python3 tests/php/test_runtime.py
```

Si PHP está fuera del PATH, define la variable `PHP` con la ruta del ejecutable. Las pruebas crean certificados y servicios temporales en la dirección de bucle local. El entorno de pruebas simula la señal HTTPS que el servidor web entrega a PHP y conecta PHPMailer mediante TLS real a un servidor SMTP local. Ningún mensaje sale del equipo. Los archivos de `tests/php` se destinan exclusivamente a las pruebas y no se incluyen en la web.

### Comprobar una exportación

Genera un ZIP de **instalación nueva** con el formulario visible. Descomprímelo en una carpeta de prueba que contenga `public_html` y `landing_private`. Usa una exportación de la versión actual del proyecto, sin credenciales de producción.

```sh
python3 tests/php/test_runtime.py --export "/ruta/a/la/carpeta"
```

La prueba compara los archivos PHP con el código del generador, valida los nombres y tipos de campo del HTML frente a `form.json`, ejecuta el instalador y simula una consulta. Si la acción es descargar un PDF, también coteja los bytes del archivo y prueba que el enlace se agote al usarlo. El programa trabaja sobre una copia temporal con credenciales ficticias y deja intacta la exportación.

Para comprobar además la clave generada por el editor, guarda únicamente esa clave en un archivo de texto privado fuera de la web y añade `--key-file "/ruta/a/clave.txt"`. Si omites esa opción, el instalador usa una clave de prueba en la copia temporal.

Esta comprobación cubre el contrato entre la página y PHP. La ejecución del JavaScript en el navegador, las reglas de LiteSpeed y la entrega en el buzón real se verifican por separado.
