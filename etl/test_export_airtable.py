"""Regression tests for the upstream export safety boundary; no network or credentials."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / 'etl/export_airtable.py'

class ExportSafetyTests(unittest.TestCase):
    def run_export(self, *args):
        env = dict(os.environ)
        env.pop('AIRTABLE_TOKEN', None)
        return subprocess.run([sys.executable, str(SCRIPT), *args], env=env,
                              capture_output=True, text=True, timeout=5)

    def test_explicit_target_required(self):
        r = self.run_export()
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('--out', r.stderr)

    def test_checkout_paths_rejected(self):
        for path in (ROOT, ROOT / 'json'):
            r = self.run_export('--out', str(path))
            self.assertNotEqual(r.returncode, 0)
            self.assertIn('запрещена', r.stderr)

    def test_symlink_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / 'json').symlink_to(ROOT / 'json', target_is_directory=True)
            r = self.run_export('--out', tmp)
            self.assertNotEqual(r.returncode, 0)
            self.assertIn('не должен ссылаться', r.stderr)

    def test_nonempty_target_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / 'existing').write_text('test')
            r = self.run_export('--out', tmp)
            self.assertNotEqual(r.returncode, 0)
            self.assertIn('новым или пустым', r.stderr)

    def test_empty_external_target_reaches_credential_check(self):
        with tempfile.TemporaryDirectory() as tmp:
            r = self.run_export('--out', tmp)
            self.assertNotEqual(r.returncode, 0)
            self.assertIn('AIRTABLE_TOKEN', r.stderr)
            self.assertEqual(list(Path(tmp).iterdir()), [])

if __name__ == '__main__':
    unittest.main()
