#!/usr/bin/env python3
"""Owner-operated upload-key setup. Never store credentials inside the repository."""
import argparse
import base64
import getpass
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import warnings

# Refuse non-interactive fallback rather than allowing a password to be echoed.
warnings.simplefilter("error", getpass.GetPassWarning)

ROOT = Path(__file__).resolve().parents[1]
REPO = "cavusogluercument/sarmalix"
ALIAS = "sarmalix-upload"
SECRET_NAMES = (
    "ANDROID_KEYSTORE_BASE64",
    "ANDROID_KEYSTORE_PASSWORD",
    "ANDROID_KEY_ALIAS",
    "ANDROID_KEY_PASSWORD",
)
PASSWORD_ENV = "SARMALIX_LOCAL_KEY_PASSWORD"


def require_tool(tool):
    if not shutil.which(tool):
        raise RuntimeError(f"{tool} not found. Install the official tool and add it to PATH.")


def key_path(directory):
    folder = Path(directory).expanduser().resolve()
    if folder == ROOT or ROOT in folder.parents:
        raise ValueError("Choose a private directory outside the Git repository.")
    return folder / "sarmalix-upload.p12"


def read_new_password():
    password = getpass.getpass("New upload keystore password (at least 12 characters): ")
    if len(password) < 12 or "\n" in password or "\r" in password or "\0" in password:
        raise ValueError("Choose at least 12 characters, without newline or NUL.")
    if password != getpass.getpass("Repeat upload keystore password: "):
        raise ValueError("Passwords do not match.")
    return password


def keytool(args, password, **kwargs):
    env = dict(os.environ, **{PASSWORD_ENV: password})
    return subprocess.run(
        ["keytool", "-J-Duser.language=en", "-J-Duser.country=US", *args],
        env=env, check=True, **kwargs
    )


def create_key(path, password):
    """Generate only a new key; cannot overwrite an existing key or directory."""
    folder = path.parent
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    if path.exists() or path.is_symlink() or (folder / "upload-certificate.pem").exists() or (folder / "upload-certificate.pem").is_symlink():
        raise FileExistsError("Key or certificate already exists; refusing to replace it.")
    old_mask = os.umask(0o077)
    try:
        keytool([
            "-genkeypair", "-alias", ALIAS, "-keyalg", "RSA", "-keysize", "3072",
            "-validity", "10000", "-dname", "CN=Sarmalix Upload Key",
            "-storetype", "PKCS12", "-keystore", str(path),
            "-storepass:env", PASSWORD_ENV, "-keypass:env", PASSWORD_ENV, "-noprompt"
        ], password)
        path.chmod(0o600)
        keytool([
            "-exportcert", "-rfc", "-alias", ALIAS, "-keystore", str(path),
            "-storepass:env", PASSWORD_ENV, "-file", str(folder / "upload-certificate.pem")
        ], password)
    finally:
        os.umask(old_mask)


def certificate_fingerprint(path, password):
    result = keytool([
        "-list", "-v", "-alias", ALIAS, "-keystore", str(path), "-storepass:env", PASSWORD_ENV
    ], password, capture_output=True, text=True)
    if "PrivateKeyEntry" not in result.stdout:
        raise ValueError("This alias is not a private-key entry.")
    match = re.search(r"SHA256:\s*([A-Fa-f0-9:]{95})", result.stdout)
    if not match:
        raise ValueError("Could not determine signing certificate SHA-256.")
    return match.group(1)


def existing_secrets():
    command = ["gh", "secret", "list", "--app", "actions", "--repo", REPO, "--json", "name"]
    response = subprocess.run(command, check=True, capture_output=True, text=True)
    return {item["name"] for item in json.loads(response.stdout)}


def configure_secrets(path, password, *, replace=False):
    if path.is_symlink() or not path.is_file():
        raise FileNotFoundError("No existing local upload keystore. Generate it first or restore your backup.")
    fingerprint = certificate_fingerprint(path, password)
    existing = existing_secrets().intersection(SECRET_NAMES)
    if existing and not replace:
        raise ValueError("One or more signing secrets already exist. Refusing to overwrite them. "
                         "Verify the existing upload key and use --replace-existing only if appropriate.")
    print(f"Destination: GitHub Actions secrets for {REPO}")
    print(f"Upload certificate SHA-256: {fingerprint}")
    print("Keep a separate encrypted backup of the local keystore and its password.")
    print("The private key will be encrypted by GitHub CLI before transmission to GitHub Actions.")
    if input(f"Type {REPO} to confirm this key and destination: ").strip() != REPO:
        raise ValueError("Cancelled; no secrets changed.")
    values = {
        "ANDROID_KEYSTORE_BASE64": base64.b64encode(path.read_bytes()).decode("ascii"),
        "ANDROID_KEYSTORE_PASSWORD": password,
        "ANDROID_KEY_ALIAS": ALIAS,
        "ANDROID_KEY_PASSWORD": password,
    }
    for name in SECRET_NAMES:
        subprocess.run(["gh", "secret", "set", name, "--app", "actions", "--repo", REPO],
                       input=values[name], text=True, check=True)
        print(f"Configured {name}")
    if not set(SECRET_NAMES).issubset(existing_secrets()):
        raise RuntimeError("Some signing secrets could not be verified. Preserve the same local key.")
    print("All four signing secret names verified; values were not printed.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["generate", "configure", "fingerprint"])
    parser.add_argument("--directory", default=str(Path.home() / ".sarmalix-signing"))
    parser.add_argument("--replace-existing", action="store_true",
                        help="Explicitly allow updating existing Actions secrets with this same verified local key.")
    args = parser.parse_args()
    require_tool("keytool")
    path = key_path(args.directory)
    if args.command == "generate":
        if args.replace_existing:
            raise ValueError("Replacement is not available for generate.")
        if path.exists() or (path.parent / "upload-certificate.pem").exists():
            raise FileExistsError(f"A key/certificate already exists at {path.parent}; refusing to replace it.")
        print("Use generate only if this is Sarmalix's first Google Play upload.")
        if input("Type FIRST RELEASE to confirm creation of a new upload key: ") != "FIRST RELEASE":
            raise ValueError("Cancelled; no key was created.")
        password = read_new_password()
        create_key(path, password)
        print(f"Encrypted upload keystore: {path}")
        print(f"Public certificate: {path.parent / 'upload-certificate.pem'}")
        print(f"SHA-256 fingerprint: {certificate_fingerprint(path, password)}")
        print("Back up the keystore and password separately in a safe location. Never commit them.")
        print("After backup, run this script with configure to install the same key in GitHub Actions.")
    else:
        if path.is_symlink() or not path.is_file():
            raise FileNotFoundError(f"Keystore not found: {path}")
        password = getpass.getpass("Existing upload keystore password: ")
        if args.command == "fingerprint":
            if args.replace_existing:
                raise ValueError("--replace-existing is only for configure.")
            print(certificate_fingerprint(path, password))
        else:
            require_tool("gh")
            configure_secrets(path, password, replace=args.replace_existing)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, RuntimeError, subprocess.CalledProcessError, getpass.GetPassWarning) as error:
        # Commands never contain passwords or private key bytes.
        sys.exit(f"Setup stopped: {error}")
