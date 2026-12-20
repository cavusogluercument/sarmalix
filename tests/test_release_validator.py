import importlib.util
import os
from pathlib import Path
import struct
import tempfile
import unittest
from unittest.mock import patch
import zipfile

spec = importlib.util.spec_from_file_location("validator", Path(__file__).resolve().parents[1] / "scripts/validate_android_artifacts.py")
v = importlib.util.module_from_spec(spec)
spec.loader.exec_module(v)


class ReleaseValidatorTest(unittest.TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, {"ANDROID_VERSION_CODE": ""})
        self.env.start()
        self.addCleanup(self.env.stop)

    def manifest(self, extra="", backup="false", code=None):
        permissions = "".join(f'<uses-permission android:name="{p}"/>' for p in v.POLICY["requiredPermissions"])
        return f"""<manifest xmlns:android="http://schemas.android.com/apk/res/android"
                  package="{v.PACKAGE}" android:versionName="{v.VERSION}" android:versionCode="{code or v.version_code()}">
                <uses-sdk android:minSdkVersion="{v.POLICY['minSdk']}" android:targetSdkVersion="{v.POLICY['targetSdk']}"/>
                {permissions}{extra}
                <application android:allowBackup="{backup}" android:fullBackupContent="@xml/rules"
                  android:dataExtractionRules="@xml/rules" android:usesCleartextTraffic="false"/>
                </manifest>"""

    def test_manifest_success(self):
        self.assertEqual(v.bundle_manifest(self.manifest())["versionName"], v.VERSION)

    def test_reject_contacts(self):
        with self.assertRaisesRegex(ValueError, "Permission audit"):
            v.bundle_manifest(self.manifest('<uses-permission android:name="android.permission.READ_CONTACTS"/>'))

    def test_reject_backup_and_wrong_version(self):
        with self.assertRaisesRegex(ValueError, "backup"):
            v.bundle_manifest(self.manifest(backup="true"))
        with self.assertRaisesRegex(ValueError, "Metadata"):
            v.bundle_manifest(self.manifest(code="1"))

    def test_apk_metadata(self):
        badging = f"package: name='{v.PACKAGE}' versionCode='{v.version_code()}' versionName='{v.VERSION}'\nsdkVersion:'24'\ntargetSdkVersion:'36'\n"
        self.assertEqual(v.apk_metadata(badging)["targetSdk"], "36")
        # aapt2 renamed the old sdkVersion label to minSdkVersion.
        modern = badging.replace("sdkVersion:", "minSdkVersion: ")
        self.assertEqual(v.apk_metadata(modern)["minSdk"], "24")
        with self.assertRaises(ValueError):
            v.apk_metadata(modern.replace("'24'", "'23'"))
        with self.assertRaises(ValueError):
            v.apk_metadata(modern.replace("minSdkVersion:", "unknownSdkVersion:"))
        with self.assertRaises(ValueError):
            v.apk_metadata(badging.replace("'36'", "'35'"))

    def test_elf_alignment(self):
        ident = b"\x7fELF" + bytes([2, 1, 1]) + bytes(9)
        header = struct.pack("<HHIQQQIHHHHHH", 3, 183, 1, 0, 64, 0, 0, 64, 56, 1, 0, 0, 0)
        segment = lambda align: struct.pack("<IIQQQQQQ", 1, 5, 0, 0, 0, 0, 0, align)
        v.check_elf(ident + header + segment(16384), "lib.so")
        with self.assertRaisesRegex(ValueError, "16 KiB"):
            v.check_elf(ident + header + segment(4096), "lib.so")

    def test_web_asset_integrity(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "candidate.aab"
            for stale in (False, True):
                with zipfile.ZipFile(path, "w") as archive:
                    for file in (v.ROOT / "web").rglob("*"):
                        if file.is_file() and not file.name.startswith("."):
                            data = b"old" if stale and file.name == "index.html" else file.read_bytes()
                            archive.writestr("base/assets/public/" + file.relative_to(v.ROOT / "web").as_posix(), data)
                if stale:
                    with self.assertRaisesRegex(ValueError, "Stale"):
                        v.verify_zip(path, "base/")
                else:
                    self.assertGreater(v.verify_zip(path, "base/")["verifiedWebFiles"], 0)


if __name__ == "__main__":
    unittest.main()
