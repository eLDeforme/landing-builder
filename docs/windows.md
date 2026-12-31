# Landing Builder en Windows x64

## Abrir el editor

1. Genera el paquete portátil (ver [Regenerar el paquete portátil](#regenerar-el-paquete-portátil)), cópialo al equipo con Windows y usa **Extraer todo**. Elige una carpeta local donde puedas escribir.
2. Abre **Landing Builder.exe** en la carpeta principal. El lanzador encuentra el motor incluido en `WebView2` y el editor en `App`, aunque cambies el nombre o la ubicación de la carpeta principal.
3. Los borradores de esta edición se guardan en `Datos`. Cierra la aplicación antes de mover la carpeta. Para trasladar un proyecto a otro equipo, guarda una copia con **Ctrl + S** y ábrela desde **Mis proyectos → Abrir .landing**. También puedes importar así un proyecto de la edición anterior.
4. Para publicar en Enhance, usa **Exportar ZIP** dentro del editor.

El paquete incluye WebView2 Fixed Version 159.0.4402.55 para Windows x64. En Windows 10 usa una unidad NTFS local. El lanzador concede a los procesos de WebView2 los permisos de lectura y ejecución en esa carpeta. Microsoft documenta estos permisos y la restricción de las rutas de red en su [guía de distribución de WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution#the-fixed-version-runtime-distribution-mode). La aplicación está sin firmar, por lo que SmartScreen puede mostrar un aviso al abrirla.

### Estado de las pruebas

El 16 de diciembre de 2026 se probó el portable en un equipo con Windows 11. La interfaz se mantuvo abierta más de un minuto, el proyecto se guardó con **Ctrl + S** y la copia `.landing` se volvió a abrir. Falta comprobar **Exportar ZIP** y probar el portable en Windows 10, donde el lanzador ajusta además los permisos de la carpeta `WebView2`.

En Wine, WebView2 se cierra antes de 30 segundos y la ventana queda en blanco. Ese cierre no se reprodujo en Windows, así que Wine no sirve para validar este paquete.

## Regenerar el paquete portátil

En Linux, ejecuta `python3 scripts/windows/package.py` con Python 3.11 o posterior, curl, cabextract, LLVM y las cabeceras y bibliotecas de importación de Wine x64. El script usa el ejecutable y las licencias del paquete base `entrega/Landing-Builder-Windows-x64.zip`, verifica el CAB por SHA-256 y escribe el ZIP portátil. Para actualizar el motor incluido, actualiza la versión, la URL y el hash del CAB oficial en el script y vuelve a empaquetar.

## Crear el instalador en Windows

Instala los [requisitos para Tauri en Windows](https://v2.tauri.app/start/prerequisites/). Se necesitan las herramientas de C++ para escritorio de Visual Studio, el SDK de Windows, Rust estable MSVC y WebView2. Usa Node.js 22.12 o una versión LTS más reciente.

En PowerShell, abre la carpeta que contiene `package.json` y ejecuta estos comandos.

```powershell
rustup toolchain install stable-x86_64-pc-windows-msvc
$env:RUSTUP_TOOLCHAIN = "stable-x86_64-pc-windows-msvc"
npm.cmd ci
npm.cmd run tauri -- build --bundles nsis
```

El instalador en español quedará en `src-tauri\target\release\bundle\nsis\`. Para generar solo el ejecutable, utiliza `npm.cmd run tauri -- build --no-bundle` y busca `src-tauri\target\release\landing-builder.exe`.

## Comprobación en el equipo de destino

Abre la app con el servidor de desarrollo apagado, cambia un texto y guarda el proyecto. Reinicia el editor y abre la copia guardada. Exporta un ZIP para Enhance y comprueba que los archivos del sitio y las instrucciones estén incluidos.
