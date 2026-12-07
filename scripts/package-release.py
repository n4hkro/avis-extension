"""Package only production builds; verify every member and preserve old releases."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import zipfile


def sha(data):
    return hashlib.sha256(data).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--capture-index", type=Path)
    parser.add_argument("--archive", type=Path, action="append", default=[])
    args = parser.parse_args()
    root = Path(__file__).resolve().parent.parent
    release = root / "releases"
    version = json.loads((root / "package.json").read_text(encoding="utf-8"))["version"]
    checksums = release / "SHA256SUMS.txt"
    old = checksums.read_text(encoding="utf-8")
    existing = []
    for line in old.splitlines():
        if not line.strip():
            continue
        checksum, name = line.split(maxsplit=1)
        assert sha((release / name).read_bytes()) == checksum, "Existing release changed: " + name
        existing.append(name)
    private = set()
    for path in args.archive:
        with zipfile.ZipFile(path) as z:
            private.update(re.findall(rb"eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+", z.read("network.har")))
    if args.capture_index:
        for capture in json.loads(args.capture_index.read_text(encoding="utf-8")):
            body = (args.capture_index.parent / capture["path"]).read_bytes()
            assert sha(body) == capture["sha256"]
            private.add(body)
            for attachment in capture["attachments"]:
                for key in ("fileId", "name", "fileName", "fileHash"):
                    value = attachment.get(key)
                    if isinstance(value, str) and len(value) > 8:
                        private.add(value.encode("utf-8"))
    packages = []
    for target in ("chrome-mv3", "firefox-mv2"):
        build = root / ".output" / target
        files = {p.relative_to(build).as_posix(): p.read_bytes() for p in sorted(build.rglob("*")) if p.is_file()}
        manifest = json.loads(files["manifest.json"])
        assert manifest["version"] == version
        assert manifest["manifest_version"] == (3 if target.startswith("chrome") else 2)
        assert not manifest.get("host_permissions")
        assert set(manifest["permissions"]) == {"activeTab", "scripting", "storage", "downloads"}
        for name, data in files.items():
            assert name == "manifest.json" or Path(name).suffix in {".js", ".css", ".html"}, "Unexpected build member: " + name
            assert not any(needle in data for needle in private), "Private capture content detected in build"
            assert not re.search(rb"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----", data)
        name = f"avis-assistant-{version}-{target}.zip"
        package = release / name
        if not package.exists():
            with zipfile.ZipFile(package, "x", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
                for member, data in files.items():
                    info = zipfile.ZipInfo(member, date_time=(2026, 12, 7, 0, 0, 0))
                    info.compress_type = zipfile.ZIP_DEFLATED
                    info.external_attr = 0o100644 << 16
                    z.writestr(info, data, compresslevel=9)
        with zipfile.ZipFile(package) as z:
            assert z.testzip() is None
            assert sorted(z.namelist()) == sorted(files)
            for member, data in files.items():
                assert z.read(member) == data, "Package differs from build: " + member
        packages.append({"file": name, "sha256": sha(package.read_bytes()), "bytes": package.stat().st_size, "members": {member: sha(data) for member, data in files.items()}})
    additions = [f"{p['sha256']}  {p['file']}\n" for p in packages if p["file"] not in existing]
    checksums.write_text(old.rstrip() + "\n" + "".join(additions), encoding="utf-8")
    report = {"version": version, "unchangedPreviousPackages": len(existing), "packagesMatchBuild": True, "productionPermissionsVerified": True, "privateCaptureNeedlesChecked": len(private), "packages": packages}
    (root / "test-results" / f"reaudit-{version}-packages.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
