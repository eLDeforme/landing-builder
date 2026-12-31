"""Run the PHP suite and an end-to-end browser test on a freshly exported site.

Run npm run portable first. Uses Node, Playwright Chromium and the prerequisites
of test_runtime.py. Temporary mail servers and HTTP requests stay on loopback.
"""
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from zipfile import ZipFile

from test_runtime import ROOT, SETTINGS, RuntimeTest


def chromium(folder, *args, settings=None):
    subprocess.run(
        ['node', str(Path(__file__).with_suffix('.mjs')), str(folder), *args],
        cwd=ROOT, check=True, timeout=60,
        input=json.dumps(settings) if settings else None, text=True,
    )


class BrowserTest(RuntimeTest):
    @classmethod
    def setUpClass(cls):
        if not (ROOT / 'entrega/Landing-Builder.html').is_file():
            raise FileNotFoundError('Ejecuta npm run portable antes de esta prueba.')
        work = tempfile.TemporaryDirectory()
        cls.addClassCleanup(work.cleanup)
        cls.work = Path(work.name)
        cls.export_dir = cls.work / 'site'
        cls.key_file = cls.work / 'key.txt'
        chromium(cls.work)
        with ZipFile(cls.work / 'site.zip') as package:
            package.extractall(cls.export_dir)
        # Also verifies that the exported PHP matches the sources before running it.
        super().setUpClass()

    def test_browser(self):
        # Replace the synthetic fixtures from RuntimeTest.setUp with the editor's files.
        for name in ('installation.json', 'form.json', 'recurso.pdf'):
            shutil.copyfile(self.export_dir / 'landing_private' / name, self.private / name)
        public = self.export_dir / 'public_html'
        web = self.private.parent / 'public_html'
        shutil.copytree(public / 'assets', web / 'assets')
        for name in ('index.html', 'api/instalar.css'):
            shutil.copyfile(public / name, web / name)

        settings = dict(SETTINGS, key=self.key_file.read_text(encoding='utf-8').strip())
        chromium(self.work, str(self.port), settings=settings)
        self.assertEqual(len(self.messages), 2)
        installation, contact = self.messages
        self.assertEqual(installation['To'], SETTINGS['recipient'])
        self.assertEqual(contact['To'], SETTINGS['recipient'])
        self.assertEqual(contact['Reply-To'], 'ana@example.org')
        plain = contact.get_body(('plain',)).get_content()
        for line in ('Nombre: Ana', 'Prueba hidden: Formulario web', 'Prueba number: 10',
                     'Prueba multiselect: Opción "A" & mar, Sin preferencia', 'utm_source: prueba'):
            self.assertIn(line, plain)
        self.assertIn('&amp; mar', contact.get_body(('html',)).get_content())


if __name__ == '__main__':
    unittest.main(defaultTest='BrowserTest', verbosity=2)
