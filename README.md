# Landing Builder

Crea páginas de captación en español y expórtalas para Enhance con PHP y LiteSpeed. El editor funciona en tu computador. El sitio publicado envía las consultas al buzón que configures por SMTP y funciona sin base de datos.

## Abrir el editor

| Versión | Cómo abrirla |
| --- | --- |
| [Navegador](entrega/Landing-Builder.html) | Abre el HTML con doble clic. Funciona sin servidor local y se probó con Chromium. |
| Linux x64 portátil (`Landing-Builder-Linux-x64.AppImage`) | Abre el AppImage con doble clic desde una carpeta de tu equipo. Incluye GTK, WebKitGTK y el renderizado por software. Funciona sin instalación y sin conexión. |
| Windows x64 portátil (`Landing-Builder-Windows-x64-Portable.zip`) | Extrae el ZIP completo y abre `Landing Builder.exe` en la carpeta principal. Incluye WebView2 y guarda los borradores en `Datos`. Probado en Windows 11: abre, guarda y recupera proyectos. No tiene firma digital, por lo que Windows puede mostrar un aviso al abrirlo. [Guía de Windows](docs/windows.md). |

Los dos paquetes portátiles no están en el repositorio por su tamaño. Se generan en `entrega/` siguiendo las guías de [Linux](docs/escritorio.md) y [Windows](docs/windows.md).

En Linux necesitas una sesión gráfica, una ubicación que permita ejecutar archivos y unos 500 MiB temporales para abrir el AppImage. Si el gestor de archivos lo pide después de descargarlo, activa **Permitir ejecutar como programa** en sus propiedades. Puedes mover o renombrar el AppImage. Para llevar tus proyectos a otro equipo, guarda una copia `.landing`.

## Publicar el editor como aplicación web

El editor también puede alojarse como sitio estático. No necesita PHP ni base de datos para editar proyectos; esos requisitos corresponden únicamente a las landing con formulario que exportes.

```sh
npm ci
npm run fuentes
npm run build
```

El contenido de `dist/` funciona por sí solo en cualquier carpeta con HTTPS, sin control de acceso. Para probarlo localmente, ejecuta `npm run preview`.

### Con usuarios, en tu servidor

Crea `.env.publicar` en la raíz del proyecto. Git lo ignora, así que tus datos no se suben.

```sh
LB_SERVIDOR=usuario@servidor
LB_URL=https://tu-dominio.cl/landing-builder/
LB_CLAVE=$HOME/.ssh/tu_clave
```

```sh
scripts/publicar.sh            # compila y publica; la primera vez crea el administrador
scripts/publicar.sh --volver   # restaura la versión publicada antes
scripts/publicar.sh --acceso   # enlace para recuperar la cuenta de administrador
```

Necesita PHP 8.3 o posterior con `pdo_sqlite`, `mbstring` y `openssl`. En `public_html/landing-builder` quedan solo la puerta de entrada y sus reglas. El editor, las cuentas (SQLite) y los datos del buzón están en `landing_builder_private`, fuera de la raíz web. Publicar de nuevo conserva esas cuentas. Si la página de acceso no responde, el script restaura la versión anterior.

El administrador entra en **Cuenta → Usuarios** para crear, desactivar o eliminar personas y generar enlaces de contraseña de un solo uso, válidos 24 horas. En **Cuenta → Correo** se conecta un buzón para enviarlos y activar «Olvidé mi contraseña».

Antes de publicar, el script guarda en `landing_builder_respaldos` una copia del editor, las cuentas y el correo. Conserva las cinco últimas.

GitHub también puede publicar los cambios que entran a `main`, con aprobación previa: [`publicar.yml`](.github/workflows/publicar.yml) usa el entorno `produccion` y sus secretos `LB_CLAVE_SSH`, `LB_HOST_CONOCIDO`, `LB_SERVIDOR` y `LB_URL`.

`tests/cuentas/probar.sh` prueba la publicación y el sistema completo en Docker, sin tocar el servidor.

Los proyectos se guardan en el almacenamiento del navegador de cada dispositivo. Para trasladarlos o conservar una copia, usa **Guardar copia .landing** y luego **Mis proyectos → Abrir .landing**. Esta versión no sincroniza proyectos entre usuarios o dispositivos.

## Crear la primera página

1. Al abrir el editor por primera vez verás **Refugio Austral**. Haz clic en el nombre del proyecto y elige **Nuevo**. Escribe el nombre del negocio, elige una de las cinco plantillas y selecciona **Estructura básica para mi negocio**. También puedes duplicar el ejemplo.
2. Completa **Negocio** y **Diseño**. En **Secciones**, abre cada fila para editarla, arrastra el asa para moverla y usa el ojo para ocultarla. En **Recursos** puedes copiar fotos, secciones y estilos desde otro proyecto local.
   Las imágenes admiten SVG, JPG, PNG y WebP. Las fotos se convierten a WebP; los SVG se conservan como vectores y se limpian de scripts y recursos externos (máximo 2 MB). En los ajustes de cada sección, **Imagen de fondo** permite cubrirla o repetir el dibujo como patrón, con tamaño y opacidad. En las plantillas panorámicas, el fondo de la portada es su **Fotografía**. Convierte los textos del SVG en trazados. La imagen al compartir en redes debe ser una foto.
3. En **Formulario**, configura los campos obligatorios o condicionales y elige qué ocurrirá tras el envío. Puedes mostrar un agradecimiento, ofrecer un PDF, redirigir a una URL HTTPS o abrir la opción de continuar por WhatsApp. El PDF admite hasta 10 MB y se descarga una vez durante los diez minutos siguientes al envío.
4. Para ofrecer chat, configura **WhatsApp** con el código de país. En **SEO** puedes definir la URL pública, la descripción y las campañas. La vista previa simula los envíos y enlaces externos.
5. Revisa la página en escritorio, tablet y móvil. Guarda una copia editable con **Ctrl + S**. Para recuperarla en otro equipo usa **Mis proyectos → Abrir .landing**. El guardado automático depende del perfil del navegador o de la aplicación y puede perderse al borrar sus datos.

## Diseño

**Global** se aplica a toda la página: colores, títulos, textos, botones, espacios, ancho y efectos. En títulos y textos puedes cambiar fuente, tamaño, espacio entre letras y espacio entre líneas.

**Por sección** abre cada sección y reemplaza el diseño global solo en ella. La flecha circular de cada control devuelve el valor global. Con **Diseño** abierto, el doble clic sobre la vista previa abre la sección.

## Fuentes

En **Diseño** eliges una fuente para los títulos y otra para los textos, entre 1.958 familias de Google Fonts distribuidas por [Fontsource](https://fontsource.org) con licencia SIL Open Font License. El buscador filtra por tipo de letra, estilo y negrita, ordena por uso o nombre y guarda favoritas en el navegador. El editor no se conecta a Google. Cada página exportada lleva solo las fuentes que usa, con su licencia.

```sh
npm run fuentes                      # descarga la biblioteca a fuentes/ (unos 64 MB) y verifica cada archivo
npm run fuentes -- --recomendadas    # solo las 60 recomendadas
npm run fuentes -- --actualizar      # renueva el catálogo y las versiones fijadas
npm run fuentes -- --filtros         # renueva solo los estilos y el orden por uso
```

`npm run build` copia la biblioteca a `dist/fuentes/` si está descargada. `scripts/publicar.sh` la sube aparte, solo cuando cambia. El HTML portátil y las aplicaciones de escritorio incluyen las 60 recomendadas.

## Publicar en Enhance

1. Reemplaza los textos de ejemplo, verifica los enlaces y revisa el aviso de privacidad. Usa **Exportar ZIP → Instalación nueva → Descargar ZIP**. Guarda la clave que aparece al terminar en un lugar privado. La clave se entrega por separado.
2. Haz una copia del sitio anterior. Extrae el ZIP que generó el editor **un nivel por encima de la raíz pública del dominio**. Sigue las instrucciones de `INSTALACION.txt`. Solo el contenido de `public_html` debe estar en la raíz web. Mantén `landing_private` fuera del acceso público de todos los dominios.
3. Activa HTTPS y PHP 8.3 o posterior. Abre `https://tu-dominio.cl/api/instalar.php` y escribe la clave, los datos SMTP del buzón del dominio y el correo destinatario. El instalador envía una prueba y se bloquea cuando el servidor la acepta. Comprueba la recepción y prueba el formulario desde la página publicada.
4. En publicaciones posteriores elige **Actualización de una landing instalada**. Combina los directorios conservando `landing_private/config.json`. Purga la caché de LiteSpeed y excluye `/api/` de la caché.

Si ocultas el formulario, el editor genera una web estática sin los archivos de correo. Si reemplazas un sitio que antes usaba el formulario, retira también su API anterior. Consulta la [guía de instalación y correo](runtime/README.md) para los requisitos de PHP, permisos y comprobaciones.

## Desarrollo y pruebas

Usa Node.js 22.12 o posterior compatible con Vite y npm. Para compilar las aplicaciones de escritorio consulta la [guía de Tauri](docs/escritorio.md).

```sh
npm ci
npm run dev
```

Desde la raíz del proyecto puedes compilar y verificar ambas ediciones del editor.

```sh
npm run build
npm run format:check
npx playwright install chromium --only-shell
npm test
npm run test:portable
```

`npm run portable` genera el HTML autónomo en `entrega/`. El comando `npm run test:portable` lo vuelve a generar antes de probarlo.

Con el HTML recién generado, Python 3.10 o posterior, OpenSSL y PHP CLI 8.3 o posterior, ejecuta la prueba completa desde el editor hasta la descarga de un PDF. Si PHP está fuera del PATH, define la variable `PHP` con la ruta del ejecutable.

```sh
python3 -B tests/php/browser.py
```

La prueba exporta un sitio temporal, instala el correo y envía el formulario con los doce tipos de campo desde Chromium. Utiliza servidores de prueba locales y credenciales ficticias. El buzón y la configuración de LiteSpeed del dominio se verifican al publicar.

## Aportes

Los aportes son bienvenidos: abre un *issue* para informar un problema o proponer una idea, o envía un *pull request*. Lee antes la [guía de aportes](CONTRIBUTING.md).

## Licencia

Puedes usar, modificar y compartir Landing Builder con fines personales y no comerciales, según la [PolyForm Noncommercial License 1.0.0](LICENSE.md). La licencia también permite el uso a organizaciones sin fines de lucro, educativas y públicas. El uso comercial no está permitido.

Los componentes de terceros conservan sus propias licencias, entre ellos [PHPMailer](runtime/private/PHPMailer/LICENSE) (LGPL-2.1).
