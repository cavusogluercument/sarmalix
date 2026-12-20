#!/usr/bin/env python3
"""Compare verified APK/AAB signing certificates against the intended upload key."""
import argparse
import hashlib
from pathlib import Path
import re

APK_DIGEST = re.compile(
    r"^\s*(?:Signer #\d+|V\d+(?:\.\d+)* Signer(?: #\d+)?:) "
    r"certificate SHA-256 digest:\s*(\S+)\s*$",
    re.MULTILINE,
)
AAB_DIGEST = re.compile(r"^\s*SHA256:\s*(\S+)\s*$", re.MULTILINE)
HEX = re.compile(r"[0-9a-fA-F]{64}")
COLON_HEX = re.compile(r"(?:[0-9a-fA-F]{2}:){31}[0-9a-fA-F]{2}")


def single_digest(values, label):
    if not values:
        raise ValueError(f"{label}: no certificate SHA-256 digest found")
    digests = set()
    for value in values:
        if not HEX.fullmatch(value) and not COLON_HEX.fullmatch(value):
            raise ValueError(f"{label}: invalid SHA-256 digest")
        digests.add(value.replace(":", "").lower())
    if len(digests) != 1:
        raise ValueError(f"{label}: multiple distinct certificates found")
    return digests.pop()


def compare_certificates(apk_report, aab_report, expected_der):
    counts = re.findall(r"^\s*Number of signers:\s*(\d+)\s*$", apk_report, re.MULTILINE)
    if counts != ["1"]:
        raise ValueError("APK: expected exactly one signer")
    apk = single_digest(APK_DIGEST.findall(apk_report), "APK")
    aab = single_digest(AAB_DIGEST.findall(aab_report), "AAB")
    if not expected_der:
        raise ValueError("Missing expected signing certificate")
    expected = hashlib.sha256(expected_der).hexdigest()
    if not apk == aab == expected:
        raise ValueError("APK, AAB and upload key certificate SHA-256 mismatch")
    return expected


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk_report", type=Path)
    parser.add_argument("aab_report", type=Path)
    parser.add_argument("expected_der", type=Path)
    args = parser.parse_args()
    try:
        digest = compare_certificates(
            args.apk_report.read_text(encoding="utf-8"),
            args.aab_report.read_text(encoding="utf-8"),
            args.expected_der.read_bytes(),
        )
    except (OSError, ValueError) as error:
        parser.exit(1, f"Signing validation failed: {error}\n")
    print(f"APK, AAB and intended upload certificate SHA-256: {digest}")


if __name__ == "__main__":
    main()
