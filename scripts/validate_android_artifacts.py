"""Verify packaged Android metadata, permissions, web assets and native ELF alignment."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import struct
import subprocess
import xml.etree.ElementTree as ET
import zipfile

ROOT = Path(__file__).resolve().parents[1]
POLICY = json.loads((ROOT / "release/android.json").read_text())
PACKAGE = json.loads((ROOT / "capacitor.config.json").read_text())["appId"]
VERSION = json.loads((ROOT / "package.json").read_text())["version"]
NS = "{http://schemas.android.com/apk/res/android}"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def version_code():
    raw = os.getenv("ANDROID_VERSION_CODE") or str(POLICY["versionCode"])
    require(re.fullmatch(r"[1-9][0-9]{0,9}", raw) and
            POLICY["versionCode"] <= int(raw) <= 2100000000, "Invalid versionCode")
    return str(int(raw))


def run(*args):
    return subprocess.check_output(args, text=True, stderr=subprocess.STDOUT)


def audit_permissions(permissions):
    required = set(POLICY["requiredPermissions"])
    actual = set(permissions)
    allowed = required | set(POLICY["optionalPermissions"])
    require(required <= actual <= allowed,
            f"Permission audit: unexpected={actual - allowed}, missing={required - actual}")
    return sorted(actual)


def metadata(package, name, code, minimum, target):
    expected = (PACKAGE, VERSION, version_code(), str(POLICY["minSdk"]), str(POLICY["targetSdk"]))
    actual = (package, name, code, minimum, target)
    require(actual == expected, f"Metadata mismatch: {actual} != {expected}")
    return dict(zip(("package", "versionName", "versionCode", "minSdk", "targetSdk"), actual))


def bundle_manifest(xml):
    root = ET.fromstring(xml)
    sdk = root.find("uses-sdk")
    app = root.find("application")
    require(sdk is not None and app is not None, "Missing bundle manifest elements")
    info = metadata(root.get("package"), root.get(NS+"versionName"),
                    root.get(NS+"versionCode"), sdk.get(NS+"minSdkVersion"), sdk.get(NS+"targetSdkVersion"))
    require(app.get(NS+"allowBackup") == "false", "Android backup must be disabled")
    for attr in ("fullBackupContent", "dataExtractionRules"):
        require(app.get(NS+attr), f"Missing {attr}")
    require(app.get(NS+"usesCleartextTraffic") == "false", "Cleartext must be disabled")
    info["permissions"] = audit_permissions([e.get(NS+"name") for e in root
                                             if e.tag.startswith("uses-permission")])
    return info


def apk_metadata(badging):
    def match(pattern):
        result = re.search(pattern, badging, re.M)
        require(result, f"Missing APK metadata: {pattern}")
        return result.group(1)
    return metadata(match(r"^package: name='([^']+)'"),
                    match(r"^package: .*versionName='([^']+)'"),
                    match(r"^package: .*versionCode='([^']+)'"),
                    match(r"^(?:minSdkVersion|sdkVersion):\s*'([^']+)'"),
                    match(r"^targetSdkVersion:\s*'([^']+)'"))


def check_elf(data, filename):
    require(data[:4] == b"\x7fELF" and len(data) >= 52, f"Invalid ELF {filename}")
    require(data[4] in (1, 2) and data[5] in (1, 2), f"Unsupported ELF {filename}")
    endian = "<" if data[5] == 1 else ">"
    is64 = data[4] == 2
    header = struct.unpack_from(endian + ("HHIQQQIHHHHHH" if is64 else "HHIIIIIHHHHHH"), data, 16)
    offset, size, count = header[4], header[8], header[9]
    fmt = endian + ("IIQQQQQQ" if is64 else "IIIIIIII")
    require(count > 0 and size >= struct.calcsize(fmt) and offset + size * count <= len(data),
            f"Invalid ELF program headers {filename}")
    loads = 0
    for i in range(count):
        segment = struct.unpack_from(fmt, data, offset + i * size)
        if segment[0] == 1:
            loads += 1
            off, address = (segment[2], segment[3]) if is64 else (segment[1], segment[2])
            require(segment[7] >= 16384 and off % 16384 == address % 16384,
                    f"ELF segment not 16 KiB aligned: {filename}")
    require(loads, f"No ELF LOAD segments {filename}")


def verify_zip(path, prefix):
    with zipfile.ZipFile(path) as archive:
        require(archive.testzip() is None, f"Corrupt ZIP: {path}")
        web_files = [p for p in (ROOT / "web").rglob("*") if p.is_file() and not p.name.startswith(".")]
        for file in web_files:
            member = prefix + "assets/public/" + file.relative_to(ROOT / "web").as_posix()
            require(archive.read(member) == file.read_bytes(), f"Stale packaged web asset: {member}")
        libraries = [entry for entry in archive.infolist() if re.fullmatch(prefix + r"lib/[^/]+/[^/]+\.so", entry.filename)]
        for entry in libraries:
            check_elf(archive.read(entry), entry.filename)
    with path.open("rb") as file:
        digest = hashlib.file_digest(file, "sha256").hexdigest()
    return {"verifiedWebFiles": len(web_files), "nativeLibraries": len(libraries),
            "uncompressedNativeLibraries": sum(e.compress_type == zipfile.ZIP_STORED for e in libraries),
            "sha256": digest}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--bundletool", required=True)
    parser.add_argument("--build-tools", required=True, type=Path)
    parser.add_argument("--apk", required=True, type=Path)
    parser.add_argument("--aab", required=True, type=Path)
    parser.add_argument("--report", required=True, type=Path)
    args = parser.parse_args()
    aapt2 = str(args.build_tools / "aapt2")
    bundletool = ("java", "-jar", args.bundletool)
    run(*bundletool, "validate", f"--bundle={args.aab}")
    bundle = bundle_manifest(run(*bundletool, "dump", "manifest", f"--bundle={args.aab}", "--module=base"))
    apk = apk_metadata(run(aapt2, "dump", "badging", str(args.apk)))
    run("node", str(ROOT / "scripts/audit_android_permissions.js"), aapt2, str(args.apk))
    run(str(args.build_tools / "zipalign"), "-c", "-P", "16", "-v", "4", str(args.apk))
    bundle.update(verify_zip(args.aab, "base/"))
    apk.update(verify_zip(args.apk, ""))
    if bundle["uncompressedNativeLibraries"]:
        config = run(*bundletool, "dump", "config", f"--bundle={args.aab}")
        require("PAGE_ALIGNMENT_16K" in config, "Bundle does not request 16 KiB page alignment")
    report = {"result": "pass", "apk": apk, "aab": bundle}
    args.report.write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
