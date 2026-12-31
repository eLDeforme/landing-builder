"""End-to-end PHP, PHPMailer, JSON and local SMTP/TLS tests. No messages leave localhost."""
import argparse
import base64
from contextlib import ExitStack
from email import policy
from email.parser import BytesParser
import hashlib
from html.parser import HTMLParser
from http.client import HTTPConnection
from http.cookies import SimpleCookie
import json
import os
from pathlib import Path
import re
import shutil
from socketserver import StreamRequestHandler, ThreadingTCPServer
import socket
import ssl
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import Thread
import time
import unittest
from urllib.parse import urlencode


ROOT = Path(__file__).resolve().parents[2]
PHP = os.environ.get('PHP', 'php')
KEY = 'mock-install-key-123456789'
SETTINGS = dict(host='127.0.0.1', sender='mock@example.org', password='local-pass',
                recipient='test@example.org', port='587', key=KEY)
FORM = {
    "business": "Acme", "subject": "Cotización", "download": True,
    "fields": [
        dict(id='name', label='Nombre', type='text', required=True, maxLength=40),
        dict(id='mail', label='Correo', type='email', required=True),
        dict(id='valid', label='Aceptación', type='checkbox', required=True),
        dict(id='plan', label='Plan', type='select', options=['Pro', 'Free']),
        dict(id='extra', label='Detalle', type='textarea', required=True,
             condition=dict(fieldId='plan', value='Pro')),
        dict(id='options', label='Extras', type='multiselect', options=['A', 'B']),
        dict(id='date', label='Fecha', type='date'),
    ]
}
VALUES = dict(name='Ana <web>', mail='ana@example.org', valid=True,
              plan='Free', options=['B', 'A'], date='2028-02-29')


class LandingForm(HTMLParser):
    """Collect the HTML controls that the browser will use, separate from form.json."""
    def __init__(self):
        super().__init__()
        self.controls = {}
        self.action = None
        self.in_form = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'form':
            self.in_form = 'data-contact' in attrs
            if self.in_form:
                self.action = attrs.get('action')
        if self.in_form and tag in ('input', 'textarea', 'select'):
            kind = attrs.get('type', 'text') if tag == 'input' else tag
            if kind == 'select' and 'multiple' in attrs:
                kind = 'multiselect'
            self.controls[attrs.get('name')] = kind

    def handle_endtag(self, tag):
        if tag == 'form':
            self.in_form = False


def sample_value(field):
    kind = field['type']
    if kind in ('radio', 'select', 'multiselect'):
        option = field['options'][0]
        return [option] if kind == 'multiselect' else option
    if kind == 'hidden':
        return field.get('placeholder', '')
    if kind == 'checkbox':
        return True
    return {
        'email': 'a@b.cl', 'tel': '912345678', 'date': '2028-03-01',
        'time': '09:30', 'number': '1', 'textarea': 'Consulta de prueba', 'text': 'Ana',
    }[kind][:field.get('maxLength', 4000)]


def stage_export(source, folder):
    """Exercise only PHP matching this build. Never run unrelated code from a ZIP."""
    private = source / 'landing_private'
    if (private / 'config.json').exists():
        raise ValueError('Usa la exportación de instalación original, sin credenciales SMTP.')
    for source_dir, target_dir in [('private', 'landing_private'), ('public', 'public_html')]:
        original = ROOT / 'runtime' / source_dir
        for path in original.rglob('*.php'):
            relative = Path(target_dir) / path.relative_to(original)
            data = (source / relative).read_bytes()
            if data.replace(b'\r\n', b'\n') != path.read_bytes().replace(b'\r\n', b'\n'):
                raise ValueError(f'El archivo {relative} no corresponde a esta versión. Exporta nuevamente.')
            (folder / relative).parent.mkdir(parents=True, exist_ok=True)
            (folder / relative).write_bytes(data)
    for asset in ('assets/site.js', 'assets/site.css', 'assets/runtime-widgets.js',
                  'api/instalar.css', '.htaccess'):
        if not (source / 'public_html' / asset).is_file():
            raise FileNotFoundError(f'Falta {asset} en public_html')
    if not (private / 'PHPMailer/LICENSE').is_file():
        raise FileNotFoundError('Falta la licencia de PHPMailer')
    if 'Require all denied' not in (private / '.htaccess').read_text(encoding='utf-8'):
        raise ValueError('Falta la regla de protección de landing_private.')


class SMTP(StreamRequestHandler):
    def handle(self):
        secure = self.server.implicit
        stream = self.request
        if secure:
            stream = self.server.ssl_context.wrap_socket(stream, server_side=True)
        stream.settimeout(5)
        reader = stream.makefile('rb')
        stream.sendall(b'220 localhost ready\r\n')
        while line := reader.readline():
            verb = line.split()[0].upper()
            if verb == b'EHLO':
                stream.sendall(b'250-localhost\r\n250 AUTH PLAIN\r\n' if secure
                               else b'250-localhost\r\n250 STARTTLS\r\n')
            elif verb == b'STARTTLS':
                stream.sendall(b'220 Switch to TLS\r\n')
                reader.close()
                stream = self.server.ssl_context.wrap_socket(stream, server_side=True)
                reader = stream.makefile('rb')
                secure = True
            elif verb == b'AUTH' and secure:
                if len(line.split()) == 2:
                    stream.sendall(b'334 \r\n')
                    auth = reader.readline()
                else:
                    auth = line.split()[2]
                user, password = base64.b64decode(auth).split(b'\0')[-2:]
                if (user, password) == (SETTINGS['sender'].encode(), SETTINGS['password'].encode()):
                    stream.sendall(b'235 Authenticated\r\n')
                else:
                    stream.sendall(b'535 Invalid credentials\r\n')
            elif verb == b'DATA' and secure:
                stream.sendall(b'354 Send message\r\n')
                data = bytearray()
                while part := reader.readline():
                    if part == b'.\r\n':
                        break
                    data += part
                self.server.messages.append(BytesParser(policy=policy.default).parsebytes(data))
                stream.sendall(b'250 Accepted\r\n')
            elif verb == b'QUIT':
                stream.sendall(b'221 Bye\r\n')
                break
            elif verb in (b'RCPT', b'MAIL', b'RSET') and secure:
                stream.sendall(b'250 OK\r\n')
            else:
                stream.sendall(b'500 Unsupported\r\n')
        reader.close()
        stream.close()


class RuntimeTest(unittest.TestCase):
    export_dir = None
    key_file = None

    @classmethod
    def setUpClass(cls):
        cls.stack = ExitStack()
        cls.addClassCleanup(cls.stack.close)
        folder = Path(cls.stack.enter_context(TemporaryDirectory()))
        cls.private = folder / 'landing_private'
        web = folder / 'public_html'
        if cls.export_dir:
            stage_export(cls.export_dir, folder)
        else:
            shutil.copytree(ROOT / 'runtime/private', cls.private)
            shutil.copytree(ROOT / 'runtime/public', web)
        cls.log = folder / 'php.log'
        cert = folder / 'cert.pem'
        key = folder / 'key.pem'
        subprocess.run(['openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-days', '1', '-nodes',
                        '-keyout', key, '-out', cert, '-subj', '/CN=localhost',
                        '-addext', 'subjectAltName=IP:127.0.0.1'], check=True, stderr=subprocess.DEVNULL)
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(cert, key)
        env = os.environ.copy()
        cls.messages = []
        for name in ('TEST_SMTP', 'TEST_TLS'):
            server = cls.stack.enter_context(ThreadingTCPServer(('127.0.0.1', 0), SMTP))
            server.ssl_context = context
            server.messages = cls.messages
            server.implicit = name == 'TEST_TLS'
            env[name] = str(server.server_address[1])
            Thread(target=server.serve_forever, daemon=True).start()
            cls.stack.callback(server.shutdown)
        with socket.socket() as s:
            s.bind(('127.0.0.1', 0))
            cls.port = s.getsockname()[1]
        php = subprocess.Popen([PHP, '-d', 'auto_prepend_file=' + str(ROOT / 'tests/php/local.php'),
                                '-d', 'session.save_path=' + str(folder), '-d', 'openssl.cafile=' + str(cert),
                                '-S', f'127.0.0.1:{cls.port}', '-t', str(web)],
                               env=env, stderr=cls.stack.enter_context(cls.log.open('w')))
        cls.stack.callback(php.wait, timeout=5)
        cls.stack.callback(php.terminate)
        cls.stack.callback(cls.check_log)
        for _ in range(100):
            try:
                socket.create_connection(('127.0.0.1', cls.port), .1).close()
                return
            except OSError:
                time.sleep(.02)
        raise RuntimeError(cls.log.read_text())

    @classmethod
    def check_log(cls):
        errors = [line for line in cls.log.read_text().splitlines()
                  if re.search('Warning:|Deprecated:|Fatal error|error interno|local-pass|ana@example', line)]
        if errors:
            raise AssertionError(errors)

    def setUp(self):
        self.cookies = SimpleCookie()
        self.messages.clear()
        self.install_key = KEY
        (self.private / 'form.json').write_text(json.dumps(FORM))
        (self.private / 'recurso.pdf').write_bytes(b'%PDF-1.7\n%\xff\xfa\xfa\xfb\n')
        for p in self.private.glob('limits-*.json'):
            p.unlink()
        (self.private / 'config.json').unlink(missing_ok=True)
        (self.private / 'installation.json').write_text(json.dumps({'keyHash': hashlib.sha256(KEY.encode()).hexdigest()}))

    def request(self, path, *, status=200, data=None, https=True, form=False):
        client = HTTPConnection('127.0.0.1', self.port, timeout=8)
        headers = {'X-Test-Https': str(int(https)), 'Cookie': self.cookies.output(header='', sep=';').strip()}
        body = None
        if data is not None:
            headers['Content-Type'] = 'application/x-www-form-urlencoded' if form else 'application/json'
            body = urlencode(data) if form else json.dumps(data)
        client.request('GET' if data is None else 'POST', f'/api/{path}', body, headers)
        res = client.getresponse()
        self.assertIn('no-store', res.getheader('Cache-Control', ''))
        self.assertIn('no-cache', res.getheader('X-LiteSpeed-Cache-Control', ''))
        if cookie := res.getheader('Set-Cookie'):
            self.assertIn('secure', cookie.lower())
            self.assertIn('httponly', cookie.lower())
            self.cookies.load(cookie)
        raw = res.read()
        client.close()
        self.assertEqual(res.status, status, f'{path}: {raw[:2000]}')
        if res.getheader('Content-Type', '').startswith('application/pdf'):
            self.assertIn('attachment', res.getheader('Content-Disposition', ''))
            return raw
        body = raw.decode()
        if res.getheader('Content-Type', '').startswith('application/json'):
            result = json.loads(body)
            self.assertEqual(result['ok'], status < 400)
            return result
        return body

    def install(self, **overrides):
        html = self.request('instalar.php')
        token = re.search(r'name="csrf" value="(\w+)"', html)[1]
        params = {**SETTINGS, 'key': self.install_key, 'csrf': token, **overrides}
        body = self.request('instalar.php', data=params, form=True)
        self.assertNotIn(SETTINGS['password'], body)
        if self.install_key in body:
            self.fail('La respuesta de instalación expone la clave.')
        if params['key'] == self.install_key and params['password'] == SETTINGS['password']:
            self.assertIn('está listo', body)
            self.assertEqual(len(self.messages), 1)
            self.assertEqual((self.private / 'config.json').stat().st_mode & 0o777, 0o600)
            self.assertFalse((self.private / 'installation.json').exists())
            self.request('instalar.php', status=404)
        return body

    def payload(self, fields=None):
        return dict(fields=fields or VALUES, token=self.request('token.php')['token'],
                    website='', utm={'utm_source': 'campaña'})

    def test_setup_smtp_and_attachment(self):
        self.request('instalar.php', https=False, status=403)
        self.request('token.php', status=503)
        self.assertIn('no coincide', self.install(key='wrong-key'))
        self.assertIn('no aceptó', self.install(password='invalid'))
        self.assertFalse((self.private / 'config.json').exists())
        self.assertEqual(len(self.messages), 0)
        self.install()
        request = self.payload()
        result = self.request('contacto.php', data=request)
        self.assertEqual(len(self.messages), 2)
        message = self.messages[1]
        self.assertEqual(message['From'], SETTINGS['sender'])
        self.assertEqual(message['To'], SETTINGS['recipient'])
        self.assertEqual(message['Reply-To'], VALUES['mail'])
        self.assertEqual(message['Subject'], FORM['subject'])
        self.assertIn('Ana &lt;web&gt;', message.get_body(('html',)).get_content())
        body = message.get_body(('plain',)).get_content()
        self.assertIn('Extras: B, A', body)
        self.assertIn('utm_source: campaña', body)
        self.assertNotIn('Detalle:', body)
        self.request('contacto.php', data=request, status=403)
        path = result['download'].removeprefix('api/')
        saved, self.cookies = self.cookies, SimpleCookie()
        self.request(path, status=403)
        self.cookies = saved
        self.assertTrue(self.request(path).startswith(b'%PDF-'))
        self.request(path, status=403)

    def test_exported_form(self):
        if not self.export_dir:
            self.skipTest('Usa --export CARPETA para comprobar una exportación de instalación.')
        private = self.export_dir / 'landing_private'
        setup = json.loads((private / 'installation.json').read_bytes())
        self.assertRegex(setup['keyHash'], r'^[a-f0-9]{64}$')
        if self.key_file:
            self.install_key = self.key_file.read_text(encoding='utf-8').strip()
            if hashlib.sha256(self.install_key.encode()).hexdigest() != setup['keyHash']:
                self.fail('La clave proporcionada no corresponde al ZIP.')
            shutil.copyfile(private / 'installation.json', self.private / 'installation.json')
        shutil.copyfile(private / 'form.json', self.private / 'form.json')
        form = json.loads((self.private / 'form.json').read_bytes())
        if form['download']:
            shutil.copyfile(private / 'recurso.pdf', self.private / 'recurso.pdf')
        html = LandingForm()
        html.feed((self.export_dir / 'public_html/index.html').read_text(encoding='utf-8'))
        self.assertEqual(html.action, 'api/contacto.php')
        controls = {field['id']: field['type'] for field in form['fields']}
        self.assertEqual(html.controls, dict(controls, website='text'))
        self.install()
        values = {field['id']: sample_value(field) for field in form['fields']}
        response = self.request('contacto.php', data=self.payload(values))
        self.assertEqual(len(self.messages), 2)
        self.assertEqual(self.messages[1]['To'], SETTINGS['recipient'])
        self.assertEqual('download' in response, form['download'])
        if form['download']:
            path = response['download'].removeprefix('api/')
            self.assertEqual(self.request(path), (private / 'recurso.pdf').read_bytes())
            self.request(path, status=403)

    def test_constraints_and_limits(self):
        self.install(port='465')
        self.request('contacto.php', status=405)
        self.request('contacto.php', data=dict(self.payload(), website='filled'), status=422)
        self.request('contacto.php', data=dict(self.payload(), token='bogus'), status=403)
        for overrides in [dict(name=''), dict(name='a'*41), dict(valid=False), dict(plan='Pro'),
                          dict(mail='invalid'), dict(options=['X']), dict(date='2026-02-29')]:
            self.request('contacto.php', data=self.payload(dict(VALUES, **overrides)), status=422)
        self.assertEqual(len(self.messages), 1)
        for _ in range(5):
            self.request('contacto.php', data=self.payload(dict(VALUES, plan='Pro', extra='A\nB')))
        self.request('contacto.php', data=self.payload(), status=429)
        self.assertEqual(len(self.messages), 6)
        state = (self.private / 'limits-contact.json').read_text()
        self.assertNotIn('127.0.0.1', state)
        self.assertNotIn(VALUES['mail'], state)

    def test_form_without_email_and_smtp_rejection(self):
        self.install()
        form = dict(FORM, download=False, fields=[
            dict(id='tel', type='tel', label='Teléfono', required=False),
            dict(id='consent', type='checkbox', label='Consentimiento'),
            dict(id='hidden', type='hidden', label='Origen', placeholder='sitio'),
        ])
        (self.private / 'form.json').write_text(json.dumps(form))
        for value in [True, False]:
            self.request('contacto.php', data=self.payload(dict(consent=value)), status=422)
        self.assertEqual(len(self.messages), 1)
        values = dict(tel='+56 9 1234 5678', hidden='browser-value')
        self.assertEqual(self.request('contacto.php', data=self.payload(values)), {'ok': True})
        self.assertIsNone(self.messages[1]['Reply-To'])
        self.assertIn('Origen: sitio', self.messages[1].get_body(('plain',)).get_content())
        config = self.private / 'config.json'
        config.write_text(json.dumps(dict(json.loads(config.read_text()), password='invalid')))
        result = self.request('contacto.php', data=self.payload(values), status=503)
        self.assertNotIn('invalid', result['error'])
        self.assertEqual(len(self.messages), 2)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--export', dest='export_dir', type=Path, metavar='CARPETA',
                        help='Directorio de instalación descomprimido con public_html y landing_private')
    parser.add_argument('--key-file', type=Path, metavar='ARCHIVO',
                        help='Opcional. Archivo con la clave de instalación de esa exportación')
    args, remaining = parser.parse_known_args()
    if args.key_file and not args.export_dir:
        parser.error('--key-file requiere --export')
    RuntimeTest.export_dir = args.export_dir
    RuntimeTest.key_file = args.key_file
    unittest.main(argv=[sys.argv[0], *remaining], verbosity=2)
