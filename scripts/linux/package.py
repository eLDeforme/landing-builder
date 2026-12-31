"""Assemble a relocatable Linux x64 AppImage from a prepared Debian runtime."""
import argparse
import hashlib
from pathlib import Path
import shutil
import subprocess
import tempfile
from urllib.request import urlopen

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
RELEASE = 'https://github.com/VHSgunzo/uruntime/releases/download/v0.8.5/uruntime-appimage-squashfs-x86_64'
LICENSE = 'https://raw.githubusercontent.com/VHSgunzo/uruntime/v0.8.5/LICENSE'


def verified(path, url, checksum):
    data = path.read_bytes() if path.is_file() else urlopen(url, timeout=120).read()
    if hashlib.sha256(data).hexdigest() != checksum:
        raise ValueError(f'Checksum incorrecto para {url}')
    return data


def prepare(app, binary):
    shutil.copy2(binary, app / 'bin/landing-builder')
    shutil.copy2(HERE / 'fonts.conf', app / 'share/landing-fonts.conf')
    shutil.copy2(HERE / 'AppRun', app / 'AppRun')
    (app / 'AppRun').chmod(0o755)
    # Production WebKit uses compile-time paths. Preserve their exact byte lengths.
    wk = app / 'lib/libwebkit2gtk-4.1.so.0'
    data = wk.read_bytes()
    for old, new in [
        ('/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1', '/proc/self/cwd/lib/x86_64/webkit2gtk-4.1'),
        ('/usr/bin/xdg-dbus-proxy', './helper/xdg-dbus-proxy'),
        ('/usr/bin/bwrap', './helper/bwrap'),
    ]:
        if len(old) != len(new) or old.encode() not in data:
            raise RuntimeError(f'Ruta de WebKit no reconocida: {old}')
        data = data.replace(old.encode(), new.encode())
    wk.write_bytes(data)
    for helper in (app / 'bin').iterdir():
        if helper.name.startswith('WebKit') or helper.name in ('xdg-dbus-proxy', 'bwrap'):
            folder = 'lib/x86_64/webkit2gtk-4.1' if helper.name.startswith('WebKit') else 'helper'
            dest = app / folder / helper.name
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(HERE / 'helper.sh', dest)
            dest.chmod(0o755)
    shutil.copy2(ROOT / 'src-tauri/icons/128x128.png', app / 'landing-builder.png')
    (app / '.DirIcon').symlink_to('landing-builder.png')
    (app / 'landing-builder.desktop').write_text(
        '[Desktop Entry]\nType=Application\nName=Landing Builder\nExec=AppRun\nIcon=landing-builder\nCategories=Development;\n'
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, default=Path('/tmp/lb-package'))
    parser.add_argument('--runtime', type=Path, default=Path('/tmp/lb-deb/runtime'))
    parser.add_argument('--binary', type=Path, default=ROOT / 'src-tauri/target/release/landing-builder')
    parser.add_argument('--output', type=Path, default=ROOT / 'entrega/Landing-Builder-Linux-x64.AppImage')
    args = parser.parse_args()
    args.cache.mkdir(mode=0o700, exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory(dir=args.cache) as tmp:
        work = Path(tmp)
        app = work / 'AppDir'
        shutil.copytree(args.runtime, app, symlinks=True)
        prepare(app, args.binary)
        tool = work / 'uruntime'
        tool.write_bytes(verified(args.cache / 'uruntime', RELEASE, '1a91044063c2735208e347ff19a35e5a2d1650e4a2f2a7b63fbd4a4218bd6ece'))
        tool.chmod(0o755)
        (app / 'share/doc/uruntime-LICENSE').write_bytes(verified(args.cache / 'LICENSE', LICENSE, 'c4b670b0607ef626e670733093c9e4304b3bacc5076742de826d45f83e12e9d3'))
        payload = work / 'payload'
        subprocess.run([tool, '--appimage-mksquashfs', app, payload, '-noappend', '-all-root', '-comp', 'zstd', '-b', '1M', '-processors', '4'], check=True)
        with tempfile.NamedTemporaryFile(dir=args.output.parent, delete=False) as dest:
            staged = Path(dest.name)
            try:
                dest.write(tool.read_bytes().replace(b'URUNTIME_EXTRACT=3', b'URUNTIME_EXTRACT=1'))
                with payload.open('rb') as source:
                    shutil.copyfileobj(source, dest)
                dest.flush()
                staged.chmod(0o755)
                staged.replace(args.output)
            finally:
                staged.unlink(missing_ok=True)
    print(args.output)


if __name__ == '__main__':
    main()
