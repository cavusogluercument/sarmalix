"""Owner signing setup tests. No real upload key or GitHub credentials are used."""
import contextlib
import importlib.util
import io
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("setup_upload_key", ROOT / "scripts/setup_upload_key.py")
setup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(setup)


class SigningSetupTests(unittest.TestCase):
    def test_key_directory_must_be_outside_repo(self):
        for folder in (ROOT, ROOT / "secrets"):
            with self.assertRaises(ValueError):
                setup.key_path(folder)

    @unittest.skipUnless(shutil.which("keytool"), "Java keytool is unavailable")
    def test_disposable_key_creation_and_fingerprint(self):
        with tempfile.TemporaryDirectory() as folder:
            key = setup.key_path(folder)
            password = "test-only-disposable-password"
            setup.create_key(key, password)
            self.assertRegex(setup.certificate_fingerprint(key, password), r"^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$")
            self.assertIn("BEGIN CERTIFICATE", (key.parent / "upload-certificate.pem").read_text())
            original = key.read_bytes()
            with self.assertRaises(FileExistsError):
                setup.create_key(key, password)
            self.assertEqual(key.read_bytes(), original)

    def test_existing_signing_secret_is_not_replaced_by_default(self):
        with tempfile.TemporaryDirectory() as folder:
            path = setup.key_path(folder)
            path.write_bytes(b"test-only")
            with patch.object(setup, "certificate_fingerprint", return_value="test"), patch.object(setup, "existing_secrets", return_value={setup.SECRET_NAMES[0]}), patch.object(setup.subprocess, "run") as run:
                with self.assertRaisesRegex(ValueError, "Refusing to overwrite"):
                    setup.configure_secrets(path, "test-only-password")
                run.assert_not_called()

    def test_configuration_uses_stdin_only(self):
        with tempfile.TemporaryDirectory() as folder:
            path = setup.key_path(folder)
            path.write_bytes(b"test-only")
            password = "test-only-password"
            with patch.object(setup, "certificate_fingerprint", return_value="test"), patch.object(setup, "existing_secrets", side_effect=[set(), set(setup.SECRET_NAMES)]), patch("builtins.input", return_value=setup.REPO), patch.object(setup.subprocess, "run") as run, contextlib.redirect_stdout(io.StringIO()) as output:
                setup.configure_secrets(path, password)
                self.assertEqual(run.call_count, 4)
                for call, name in zip(run.call_args_list, setup.SECRET_NAMES):
                    self.assertEqual(call.args[0], ["gh", "secret", "set", name, "--app", "actions", "--repo", setup.REPO])
                    self.assertTrue(call.kwargs["input"])
                    self.assertNotIn(password, call.args[0])
                self.assertNotIn(password, output.getvalue())
                self.assertEqual(run.call_args_list[1].kwargs["input"], password)
                self.assertEqual(run.call_args_list[3].kwargs["input"], password)

    def test_cancellation_writes_no_secrets(self):
        with tempfile.TemporaryDirectory() as folder:
            path = setup.key_path(folder)
            path.write_bytes(b"test-only")
            with patch.object(setup, "certificate_fingerprint", return_value="test"), patch.object(setup, "existing_secrets", return_value=set()), patch("builtins.input", return_value="wrong-repo"), patch.object(setup.subprocess, "run") as run, contextlib.redirect_stdout(io.StringIO()):
                with self.assertRaisesRegex(ValueError, "Cancelled"):
                    setup.configure_secrets(path, "test-only-password")
                run.assert_not_called()


if __name__ == "__main__":
    unittest.main()
