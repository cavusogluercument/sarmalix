"""Regression tests for legacy and current Android signing verifier output."""
import hashlib
import importlib.util
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location(
    "verify_signing_certificates", ROOT / "scripts/verify_signing_certificates.py"
)
certs = importlib.util.module_from_spec(spec)
spec.loader.exec_module(certs)

DER = b"fixture-certificate-bytes-not-a-live-key"
DIGEST = hashlib.sha256(DER).hexdigest()
COLON_DIGEST = ":".join(DIGEST[i:i+2].upper() for i in range(0, 64, 2))
AAB = f"Signer #1:\nCertificate fingerprints:\n\t SHA256: {COLON_DIGEST}\n"
LEGACY = f"Verifies\nNumber of signers: 1\nSigner #1 certificate SHA-256 digest: {DIGEST}\n"
CURRENT = f"Verifies\nNumber of signers: 1\nV3.0 Signer: certificate SHA-256 digest: {DIGEST}\n"


class SigningCertificateTests(unittest.TestCase):
    def test_legacy_sdk(self):
        self.assertEqual(certs.compare_certificates(LEGACY, AAB, DER), DIGEST)

    def test_current_sdk_and_public_key_digest_ignored(self):
        report = CURRENT + f"V3.0 Signer: public key SHA-256 digest: {'0' * 64}\n"
        self.assertEqual(certs.compare_certificates(report, AAB, DER), DIGEST)

    def test_same_certificate_repeated_across_schemes(self):
        report = CURRENT + f"V2 Signer: certificate SHA-256 digest: {DIGEST.upper()}\n"
        self.assertEqual(certs.compare_certificates(report, AAB, DER), DIGEST)

    def test_multiple_signers_rejected(self):
        with self.assertRaisesRegex(ValueError, "exactly one signer"):
            certs.compare_certificates(LEGACY.replace("signers: 1", "signers: 2"), AAB, DER)

    def test_missing_signer_count_rejected(self):
        with self.assertRaisesRegex(ValueError, "exactly one signer"):
            certs.compare_certificates(CURRENT.replace("Number of signers: 1\n", ""), AAB, DER)

    def test_multiple_distinct_certificate_digests_rejected(self):
        with self.assertRaisesRegex(ValueError, "multiple distinct"):
            certs.compare_certificates(CURRENT + f"V2 Signer: certificate SHA-256 digest: {'0' * 64}\n", AAB, DER)

    def test_public_key_digest_is_not_a_certificate(self):
        with self.assertRaisesRegex(ValueError, "no certificate"):
            certs.compare_certificates(CURRENT.replace("certificate", "public key"), AAB, DER)

    def test_bad_format_rejected(self):
        with self.assertRaisesRegex(ValueError, "invalid SHA-256"):
            certs.compare_certificates(CURRENT.replace(DIGEST, "0000"), AAB, DER)

    def test_aab_mismatch_rejected(self):
        with self.assertRaisesRegex(ValueError, "mismatch"):
            certs.compare_certificates(CURRENT, AAB.replace(COLON_DIGEST, "0" * 64), DER)

    def test_wrong_intended_upload_key_rejected(self):
        with self.assertRaisesRegex(ValueError, "mismatch"):
            certs.compare_certificates(LEGACY, AAB, b"different certificate")

    def test_empty_intended_key_rejected(self):
        with self.assertRaisesRegex(ValueError, "Missing expected"):
            certs.compare_certificates(LEGACY, AAB, b"")


if __name__ == "__main__":
    unittest.main()
