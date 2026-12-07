"""Extract private replay fixtures, cross-checking HAR against stored raw bytes.

Run locally: python scripts/inspect-attachment-captures.py <archive.zip> ...
Only .migration contains documents/metadata; printed evidence excludes identities.
Captured JavaScript, cookies, credentials and request headers are never replayed.
"""
import argparse
import base64
import collections
import hashlib
import io
import json
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
import zipfile


def sha(data):
    return hashlib.sha256(data).hexdigest()


def body(response):
    content = response.get("content", {})
    if "text" not in content:
        return None
    return (base64.b64decode(content["text"], validate=True)
            if content.get("encoding") == "base64"
            else content["text"].encode("utf-8"))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archives", nargs="+", type=Path)
    parser.add_argument("--output", type=Path, default=Path(".migration/reaudit-captures"))
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    records, evidence = [], []
    allowed = {"content-type", "content-disposition", "content-length", "content-encoding", "content-range"}
    for archive in args.archives:
        with zipfile.ZipFile(archive) as z:
            entries = json.loads(z.read("network.har"))["log"]["entries"]
            manifest = [json.loads(line) for line in z.read("site/manifest.jsonl").splitlines()]
            raw_paths = collections.defaultdict(list)
            for item in manifest:
                raw_paths[item.get("sha256")].append(item["file"])
            attachments = collections.defaultdict(list)
            contracts = []
            for i, entry in enumerate(entries):
                request, response = entry["request"], entry["response"]
                path = urlsplit(request["url"]).path
                data_bytes = body(response)
                try:
                    data = json.loads(data_bytes) if data_bytes else None
                except (ValueError, UnicodeError):
                    continue
                if "attachmentFiles" in path and response["status"] == 200:
                    for item in data if isinstance(data, list) else (data or {}).get("attachmentFiles", []):
                        if isinstance(item, dict) and item.get("fileId") is not None:
                            group = attachments[str(item["fileId"])]
                            if item not in group:
                                group.append(item)
                if any(part in path for part in ("readTaskInfo", "/acquaint", "/tasks/exec/review/", "/markAsRead", "/review/complete/", "/review/downloaded/")):
                    safe = {key: data[key] for key in ("downloaded", "isDownloaded", "isRead", "familiarized") if isinstance(data, dict) and isinstance(data.get(key), bool)}
                    contract = {"entry": i, "method": request["method"], "resource": "/".join("{id}" if len(part) > 24 or part.isdigit() else part for part in path.split("/")), "status": response["status"], "flags": safe}
                    if request["method"] in {"POST", "PUT"}:
                        try:
                            payload = json.loads(request.get("postData", {}).get("text", "null"))
                        except ValueError:
                            payload = None
                        contract["emptyCommentDto"] = payload == {"comment": ""}
                    contracts.append(contract)
            files = []
            for i, entry in enumerate(entries):
                request, response = entry["request"], entry["response"]
                url = urlsplit(request["url"])
                if url.path != "/api/file-storage/public/v2/file" or request["method"] != "GET":
                    continue
                captured = body(response)
                assert response["status"] == 200 and captured, (archive.name, i, "missing/full body")
                digest = sha(captured)
                matches = raw_paths[digest]
                assert matches, (archive.name, i, "no raw member")
                # Read the archive member directly: HAR text decoding alone is
                # insufficient evidence of byte preservation for text documents.
                raw = z.read(matches[0])
                assert raw == captured and sha(raw) == digest
                headers = {h["name"].lower(): h["value"] for h in response.get("headers", []) if h["name"].lower() in allowed}
                if headers.get("content-encoding", "identity") == "identity" and "content-length" in headers:
                    assert int(headers["content-length"]) == len(raw)
                file_id = parse_qs(url.query)["fileId"][0]
                assert attachments[file_id], (archive.name, i, "missing attachment metadata")
                key = archive.stem + "-" + str(i)
                relative = key + ".bin"
                (args.output / relative).write_bytes(raw)
                records.append({"key": key, "fileId": file_id, "attachments": attachments[file_id], "headers": headers, "sha256": digest, "size": len(raw), "path": relative})
                fmt = "OTHER"
                if raw.startswith(b"%PDF-"):
                    fmt = "PDF"
                elif raw.startswith(b"Rar!"):
                    fmt = "RAR"
                elif raw.startswith(b"\xff\xd8\xff"):
                    fmt = "JPEG"
                elif headers.get("content-type") == "text/html":
                    fmt = "HTML"
                elif zipfile.is_zipfile(io.BytesIO(raw)):
                    with zipfile.ZipFile(io.BytesIO(raw)) as inner:
                        assert inner.testzip() is None
                        fmt = "BDOC" if "mimetype" in inner.namelist() and b"bdoc" in inner.read("mimetype") else "ZIP"
                files.append({"key": key, "bytes": len(raw), "sha256": digest, "format": fmt, "metadataExtensions": sorted({Path(a.get("name") or a.get("fileName") or "").suffix for a in attachments[file_id]}), "rawEqualsHar": True})
            evidence.append({"archive": archive.name, "sha256": sha(archive.read_bytes()), "entries": len(entries), "files": files, "contracts": contracts})
    (args.output / "index.json").write_text(json.dumps(records, ensure_ascii=False, indent=2), encoding="utf-8")
    (args.output / "evidence.json").write_text(json.dumps(evidence, indent=2), encoding="utf-8")
    # Keep the older single-HTML replay reproducible from the same raw bytes.
    # Its document content stays beside the private capture index, never in tests.
    for record in records:
        if record["headers"].get("content-type", "").split(";", 1)[0].strip().lower() != "text/html":
            continue
        raw = (args.output / record["path"]).read_bytes()
        try:
            text = raw.decode("utf-8")
        except UnicodeDecodeError:
            continue  # The binary index still replays non-UTF-8 documents.
        assert text.encode("utf-8") == raw
        metadata = record["attachments"][0]
        fixture = {"attachments": record["attachments"], "sha256": record["sha256"], "file": {
            "id": record["fileId"], "name": metadata.get("name") or metadata.get("fileName"),
            "body": text, "contentType": record["headers"]["content-type"], "headers": record["headers"],
        }}
        (args.output / "examinedoc-fixture.json").write_text(json.dumps(fixture, ensure_ascii=False), encoding="utf-8")
        break
    print(json.dumps({"files": len(records), "uniqueBodies": len({r["sha256"] for r in records}), "archives": evidence}, indent=2))


if __name__ == "__main__":
    main()
