"""Build the offline Windows x64 distribution from the native ZIP, using Linux and LLVM."""
import hashlib
from pathlib import Path
import subprocess
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[2]
VERSION = '159.0.4402.55'
URL = ('https://msedge.sf.dl.delivery.mp.microsoft.com/filestreamingservice/files/'
       f'23187849-6448-4ddb-a795-f73e2e5381e5/Microsoft.WebView2.FixedVersionRuntime.{VERSION}.x64.cab')
SHA256 = '959cd7b6a485455e48c4434c8a91d41d35d2f46412ab4c9a75def82320be3fe4'
OUT = ROOT / 'entrega'
README = """Landing Builder para Windows x64

Extrae el ZIP completo en una carpeta local con permiso de escritura.
Abre Landing Builder.exe desde la carpeta principal. El motor WebView2 se incluye en WebView2.
En Windows 10, usa una unidad NTFS. El lanzador prepara los permisos de lectura del motor.
Los borradores se guardan en Datos. Cierra el programa antes de mover la carpeta.
Para trasladar un proyecto a otro equipo, guarda una copia .landing desde el editor.
Para publicar tu página, usa Exportar ZIP dentro del editor.

Motor incluido: Microsoft Edge WebView2 Fixed Version VERSION (x64).
https://developer.microsoft.com/microsoft-edge/webview2/
"""


def package(work, engine):
    launcher = work / 'Launcher.exe'
    llvm_lib = '/usr/lib/wine/x86_64-windows'
    subprocess.run(['clang', '--target=x86_64-w64-windows-gnu', '-O1', '-ffreestanding',
                    '-fno-stack-protector', '-isystem', '/usr/include/wine/windows', '-isystem',
                    '/usr/include/wine/msvcrt', '-c', ROOT / 'scripts/windows/portable.c',
                    '-o', work / 'start.obj'], check=True)
    (work / 'icon.rc').write_text('1 ICON "src-tauri/icons/icon.ico"\n')
    subprocess.run(['llvm-rc', '/fo', work / 'icon.res', work / 'icon.rc'], cwd=ROOT, check=True)
    subprocess.run(['lld-link', '/subsystem:windows', '/entry:launch', '/nodefaultlib', '/machine:x64',
                    '/out:' + str(launcher), work / 'start.obj', work / 'icon.res',
                    *[f'{llvm_lib}/lib{name}.a' for name in ('kernel32', 'user32', 'ntdll')]], check=True)
    folder = 'Landing Builder/'
    with tempfile.NamedTemporaryFile(dir=OUT, suffix='.tmp', delete=False) as f:
        dest = Path(f.name)
    try:
        with ZipFile(dest, 'w', ZIP_DEFLATED, compresslevel=4) as zipout:
            zipout.write(launcher, folder + 'Landing Builder.exe')
            with ZipFile(OUT / 'Landing-Builder-Windows-x64.zip') as native:
                for name in native.namelist():
                    if name == 'LEEME.txt':
                        continue
                    target = {'Landing Builder.exe': 'App/Editor.exe',
                              'WebView2Loader.dll': 'App/WebView2Loader.dll'}.get(name, name)
                    zipout.writestr(folder + target, native.read(name))
            zipout.writestr(folder + 'LEEME.txt', README.replace('VERSION', VERSION).replace('\n','\r\n'))
            for file in sorted(engine.rglob('*')):
                if file.is_file():
                    zipout.write(file, folder + 'WebView2/' + file.relative_to(engine).as_posix())
        with ZipFile(dest) as archive:
            if archive.testzip() or folder + 'WebView2/msedgewebview2.exe' not in archive.namelist():
                raise ValueError('ZIP incompleto')
        dest.chmod(0o644)
        dest.replace(OUT / 'Landing-Builder-Windows-x64-Portable.zip')
    finally:
        dest.unlink(missing_ok=True)


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cab', type=Path, help='Usar una copia local del CAB oficial')
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        cab = args.cab or work / 'engine.cab'
        if not args.cab:
            subprocess.run(['curl','-fLsS','--retry','2',URL,'-o',cab], check=True)
        with cab.open('rb') as f:
            if hashlib.file_digest(f,'sha256').hexdigest() != SHA256:
                raise ValueError('El CAB no coincide con la versión fijada')
        subprocess.run(['cabextract','-q','-d',work,cab], check=True)
        package(work, work / f'Microsoft.WebView2.FixedVersionRuntime.{VERSION}.x64')
