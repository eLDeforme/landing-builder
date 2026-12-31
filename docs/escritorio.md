# Landing Builder en escritorio

La aplicación de escritorio usa Tauri 2 y empaqueta el mismo editor de la versión web. Una vez compilada, funciona localmente sin iniciar Vite ni instalar PHP en el computador. El correo SMTP corre en el hosting.

## Preparar el entorno de desarrollo

Utiliza una versión LTS de Node.js compatible con Vite (22.12 o posterior), npm y Rust estable. La primera compilación descarga las dependencias. Consulta los [requisitos de Tauri para cada sistema](https://v2.tauri.app/start/prerequisites/).

- En Linux se necesitan un compilador de C, pkg-config, GTK 3, WebKitGTK 4.1 y librsvg.
- En Windows se necesitan las herramientas de C++ de Visual Studio, Windows SDK, Rust con destino MSVC y Microsoft Edge WebView2.

Desde la raíz del proyecto ejecuta los siguientes comandos para trabajar con el editor en una ventana nativa.

```sh
npm ci
npm run tauri -- dev
```

El modo de desarrollo inicia Vite en `127.0.0.1:5173`. Cierra cualquier servidor de desarrollo que ya use ese puerto.

## Generar la aplicación

| Destino | Comando desde el sistema indicado | Archivo resultante |
| --- | --- | --- |
| Linux, ejecutable local | `npm run tauri -- build --no-bundle` | `src-tauri/target/release/landing-builder` |
| Linux x64, AppImage portátil | Sigue los pasos de empaquetado de abajo | `entrega/Landing-Builder-Linux-x64.AppImage` |
| Linux, Debian o Ubuntu | `npm run tauri -- build --bundles deb` | `src-tauri/target/release/bundle/deb/*.deb` |
| Windows, instalador NSIS | `npm run tauri -- build --bundles nsis` | `src-tauri/target/release/bundle/nsis/*-setup.exe` |

La compilación Tauri actualiza la interfaz. Si defines `CARGO_TARGET_DIR`, esa carpeta sustituye a `src-tauri/target`. El ejecutable local de Linux necesita las bibliotecas compatibles de la distribución en la que se compiló. Para Windows, sigue las [indicaciones de Tauri sobre distribución](https://v2.tauri.app/distribute/windows-installer/). El instalador podrá descargar WebView2 si el equipo carece de él.

## Empaquetar la entrega portátil de Linux x64

Desde la raíz del proyecto, compila el editor nativo y prepara sus dependencias para redistribución. La preparación usa Python 3.11 o posterior, curl, GnuPG, binutils, tar, xz y update-mime-database. Descarga los paquetes desde los índices firmados de Debian 12 y verifica sus sumas. El empaquetador obtiene la versión fijada de uruntime y verifica su SHA-256. Solo el equipo de compilación necesita estas herramientas.

```sh
npm run tauri -- build --no-bundle
python3 scripts/linux/runtime.py --refresh
python3 scripts/linux/package.py
```

Si usas un directorio de salida personalizado, pasa `--binary /ruta/al/landing-builder` a ambos scripts. El AppImage incluye el motor web, sus procesos auxiliares y el controlador gráfico por software. Se extrae temporalmente al abrirlo, también en equipos sin FUSE. Para distribuir actualizaciones del motor o sus bibliotecas, repite el empaquetado y entrega el nuevo AppImage.

## Proyectos y copias

El navegador y la aplicación de escritorio tienen almacenes locales independientes. Para trasladar un proyecto entre ambos guarda una copia `.landing` y ábrela en el otro editor. Para publicar utiliza el ZIP de exportación.

En escritorio, el diálogo del sistema propone el nombre del archivo. Conserva la extensión al cambiar el nombre. Si cancelas, el editor no escribe el archivo. La aplicación tiene permiso de escritura sobre las rutas seleccionadas mediante este diálogo, sin acceso general a las carpetas del usuario.

## Comprobación manual de una compilación

1. Abre el ejecutable con Vite cerrado. Verifica que se vea la portada y que la vista previa responda a cambios de diseño.
2. Arrastra una sección y mueve un campo de formulario. Comprueba el orden en la vista previa.
3. Guarda un proyecto, ciérralo y abre la copia `.landing`.
4. Cancela una exportación y vuelve a exportar el ZIP. Comprueba el contenido del paquete desde el explorador de archivos.
