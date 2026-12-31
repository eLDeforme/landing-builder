"""Collect the Debian 12 amd64 libraries used by Landing Builder, without a system install.

Run with Python 3.11+, curl, gpg, gpgv, tar, ar, readelf and update-mime-database.
The prepared files are under CACHE/runtime. The launcher sets the working directory there.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import gzip
import hashlib
import lzma
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
BINARY = ROOT / 'src-tauri/target/release/landing-builder'
LIB = 'lib/x86_64-linux-gnu'
USRLIB = 'usr/' + LIB
PIXBUF = 'gdk-pixbuf-2.0/2.10.0/loaders'
DEBIAN = 'https://deb.debian.org/'
# Pin the primary archive keys (the signing subkey may change).
# https://ftp-master.debian.org/keys.html
ARCHIVES = [
    ('debian', 'bookworm', 'archive-key-12', 'B8B80B5B623EAB6AD8775C45B7C5D7D6350947F8'),
    ('debian-security', 'bookworm-security', 'archive-key-12-security', '05AB90340C0C5E797F44A8C8254CF3B5AEC0A8F0'),
]
# Packages with runtime data or dlopen modules that an ELF walk alone would miss.
RESOURCES = """
libc6 libc-bin libwebkit2gtk-4.1-0 bubblewrap xdg-dbus-proxy libglib2.0-0 libglib2.0-data
glib-networking dconf-gsettings-backend libgtk-3-0 libgtk-3-common gsettings-desktop-schemas
libgdk-pixbuf-2.0-0 libgdk-pixbuf2.0-common librsvg2-common webp-pixbuf-loader
adwaita-icon-theme hicolor-icon-theme fonts-dejavu-core shared-mime-info xkb-data
libx11-data base-files gcc-12-base libegl-mesa0 libgl1-mesa-dri libglx-mesa0
""".split()


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def fetch(url, path, sha=None, refresh=False):
    if not refresh and path.is_file() and (sha is None or digest(path) == sha):
        return path
    print('Descargando', path.name, flush=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as out:
        tmp = Path(out.name)
    try:
        subprocess.run(['curl', '-fsSL', '--proto', '=https', '--retry', '3', '--max-time', '150',
                        '-o', tmp, url], check=True)
        if sha and digest(tmp) != sha:
            raise RuntimeError('SHA-256 incorrecto para ' + url)
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)
    return path


def indexes(cache, refresh):
    for repo, suite, key, fingerprint in ARCHIVES:
        archive = DEBIAN + repo + '/'
        dist = archive + 'dists/' + suite + '/'
        asc = fetch('https://ftp-master.debian.org/keys/' + key + '.asc', cache / (key + '.asc'))
        keyring = cache / (key + '.gpg')
        keyring.write_bytes(subprocess.check_output(['gpg', '--homedir', cache, '--batch', '--dearmor'],
                                                    input=asc.read_bytes()))
        path = fetch(dist + 'InRelease', cache / (suite + '-InRelease'), refresh=refresh)
        # A release may be signed with multiple keys. Require the expected primary
        # fingerprint, ignoring signatures by other (unavailable) keyrings.
        result = subprocess.run(['gpgv', '--homedir', cache, '--status-fd', '1', '--keyring', keyring, path],
                                capture_output=True, text=True)
        if not any(line.startswith('[GNUPG:] VALIDSIG ') and line.endswith(' ' + fingerprint)
                   for line in result.stdout.splitlines()):
            raise RuntimeError('Firma inválida de Debian ' + suite)
        release = path.read_text()
        if 'Codename: ' + suite + '\n' not in release:
            raise RuntimeError('Índice de Debian incorrecto')
        valid = re.search(r'^Valid-Until: (.*)', release, re.M)
        if valid and parsedate_to_datetime(valid[1]) < datetime.now(timezone.utc):
            raise RuntimeError('El índice ha caducado. Actualiza con --refresh.')
        files = ['main/binary-amd64/Packages.xz']
        if repo == 'debian':
            files.append('main/Contents-amd64.gz')
        for name in files:
            sha = re.search(r'^ ([0-9a-f]{64}) +[0-9]+ ' + re.escape(name) + '$', release, re.M)[1]
            path = cache / (suite + '-' + Path(name).name)
            fetch(dist + name, path, sha)
        yield archive, cache / (suite + '-Packages.xz')


def version_key(version):
    # Compare the epoch, upstream version and Debian revision separately.
    def part(text):
        order = []
        for run in re.findall(r'\d+|[^\d]', text):
            if run.isdigit():
                order.append((0, int(run)))
            else:
                order.append((-1 if run == '~' else ord(run) + (0 if run.isalpha() else 256), 0))
        return order + [(0, 0)]
    epoch, _, body = version.rpartition(':')
    upstream, dash, revision = body.rpartition('-')
    return int(epoch or 0), part(upstream or body), part(revision if dash else '0')


def package_tables(cache, refresh):
    packages, providers = {}, {}
    for url, index in indexes(cache, refresh):
        for record in lzma.open(index, 'rt').read().split('\n\n'):
            if not record:
                continue
            package = dict(re.findall(r'^(Package|Version|Filename|SHA256|Source): (.*)$', record, re.M))
            name = package['Package']
            if name not in packages or version_key(package['Version']) > version_key(packages[name]['Version']):
                packages[name] = package | {'url': url + package['Filename']}
    pat = re.compile(rb'^(?:usr/)?lib/x86_64-linux-gnu/([^/ ]+\.so\.[^/ ]+)\s+(\S+)')
    with gzip.open(cache / 'bookworm-Contents-amd64.gz') as index:
        for row in index:
            match = pat.match(row)
            if match:
                names = [f.split('/')[-1] for f in match[2].decode().split(',')]
                providers[match[1].decode()] = min(names, key=len)
    return packages, providers


def needed(path):
    readelf = subprocess.check_output(['readelf', '-dW', path], env={'LC_ALL': 'C', 'PATH': os.environ['PATH']})
    return set(re.findall(r'\(NEEDED\).*?\[(.+?)\]', readelf.decode()))


def build(cache, binary, refresh):
    deb = cache / 'deb'
    deb.mkdir(exist_ok=True)
    packages, providers = package_tables(cache, refresh)
    installed = set()

    def unpack(name):
        package = packages[name]
        archive = fetch(package['url'], deb / Path(package['Filename']).name, package['SHA256'])
        if name not in installed:
            data = subprocess.check_output(['ar', 'p', archive, 'data.tar.xz'])
            subprocess.run(['tar', '-xJf', '-', '--no-same-owner', '--no-same-permissions',
                            '-C', pool], input=data, check=True)
        return name

    def install(names):
        wanted = sorted(set(names) - installed)
        if wanted:
            print('Preparando', len(wanted), 'paquetes', flush=True)
            with ThreadPoolExecutor(max_workers=8) as executor:
                installed.update(executor.map(unpack, wanted))

    with tempfile.TemporaryDirectory(dir=cache) as tmp:
        pool = Path(tmp) / 'packages'
        pool.mkdir()
        out = Path(tmp) / 'runtime'
        lib = out / 'lib'
        apps = out / 'bin'
        apps.mkdir(parents=True)
        lib.mkdir()
        install(RESOURCES)
        (out / 'libc').mkdir()
        for path in (pool / LIB).glob('*.so.*'):
            if providers.get(path.name) == 'libc6':
                shutil.copy2(path, out / 'libc' / path.name)
        usr = pool / USRLIB
        w = usr / 'webkit2gtk-4.1'
        for path in [*w.glob('WebKit*Process'), pool / 'usr/bin/bwrap', pool / 'usr/bin/xdg-dbus-proxy',
                     usr / 'gdk-pixbuf-2.0/gdk-pixbuf-query-loaders']:
            shutil.copy2(path, apps / path.name)
        shutil.copytree(w / 'injected-bundle', lib / 'injected-bundle')
        shutil.copytree(usr / PIXBUF, lib / PIXBUF)
        gio = lib / 'gio/modules'
        gio.mkdir(parents=True)
        for module in ['libgiognutls.so', 'libdconfsettings.so']:
            shutil.copy2(usr / 'gio/modules' / module, gio / module)
        # Walk DT_NEEDED without running the executable or loading host libraries.
        (lib / 'dri').mkdir()
        shutil.copy2(usr / 'dri/swrast_dri.so', lib / 'dri')
        pending = {'libEGL.so.1', 'libGLESv2.so.2', 'libGL.so.1', 'libEGL_mesa.so.0', 'libGLX_mesa.so.0'}
        for path in [binary, *apps.iterdir(), *lib.rglob('*.so')]:
            pending.update(needed(path))
        seen = {p.name for p in (out / 'libc').iterdir()}
        while pending - seen:
            todo = sorted(pending - seen)
            install(providers[name] for name in todo)
            for name in todo:
                path = next((d / name for d in [usr, pool / LIB] if (d / name).exists()), None)
                if path is None or not path.resolve().is_relative_to(pool):
                    raise RuntimeError('Biblioteca no encontrada ' + name)
                shutil.copy2(path, lib / name)
                seen.add(name)
                pending.update(needed(path))
        data(pool, out, packages, installed)
        destination = cache / 'runtime'
        if destination.exists():
            destination.rename(Path(tmp) / 'previous')
        out.rename(destination)
        print('Bibliotecas y recursos preparados en', destination)


def data(pool, out, packages, installed):
    shared = pool / 'usr/share'
    share = out / 'share'
    usr = pool / USRLIB
    lib = out / 'lib'
    for name in ['glvnd/egl_vendor.d', 'glib-2.0/schemas', 'locale/es', 'X11/xkb', 'icons/Adwaita', 'icons/hicolor',
                 'mime/packages', 'fonts/truetype/dejavu', 'common-licenses']:
        shutil.copytree(shared / name, share / name, symlinks=True)
    shutil.copytree(pool / "usr/lib/locale/C.utf8", share / "locale/C.utf8")
    env = {'LC_ALL': 'C', 'LD_LIBRARY_PATH': str(lib), 'PATH': os.environ['PATH']}
    subprocess.run([usr / 'glib-2.0/glib-compile-schemas', '--strict', share / 'glib-2.0/schemas'],
                   env=env, check=True)
    subprocess.run([usr / 'glib-2.0/gio-querymodules', lib / 'gio/modules'], env=env, check=True)
    cache = subprocess.check_output([out / 'bin/gdk-pixbuf-query-loaders', *sorted((lib / PIXBUF).glob('*.so'))],
                                    env=env)
    (share / 'pixbuf.cache').write_bytes(cache.replace(os.fsencode(out), b'/proc/self/cwd'))
    subprocess.run(['update-mime-database', share / 'mime'], check=True, env=dict(os.environ, XDG_DATA_DIRS=str(share)))
    docs = share / 'doc'
    docs.mkdir()
    with (docs / 'packages.tsv').open('w') as report:
        print('Package', 'Version', 'Source', 'SHA256', 'URL', sep='\t', file=report)
        for name in sorted(installed):
            package = packages[name]
            print(name, package['Version'], package.get('Source', name), package['SHA256'], package['url'],
                  sep='\t', file=report)
            copyright_file = shared / 'doc' / name / 'copyright'
            if not copyright_file.is_file() or not copyright_file.resolve().is_relative_to(pool):
                raise RuntimeError('No se encontró la licencia de ' + name)
            (docs / name).mkdir()
            shutil.copy2(copyright_file, docs / name / 'copyright')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, default=Path('/tmp/lb-deb'))
    parser.add_argument('--binary', type=Path, default=BINARY)
    parser.add_argument('--refresh', action='store_true', help='Actualizar índices firmados de Debian')
    args = parser.parse_args()
    args.cache.mkdir(mode=0o700, parents=True, exist_ok=True)
    stat = args.cache.lstat()
    if stat.st_uid != os.getuid() or stat.st_mode & 0o077 or args.cache.is_symlink():
        parser.error('Usa un directorio de caché privado con permisos 0700.')
    build(args.cache.resolve(), args.binary.resolve(), args.refresh)
