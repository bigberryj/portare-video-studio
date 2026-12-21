#!/usr/bin/env python3
"""Build the installable runtime ZIP from an explicit allowlist.

Usage: python3 tools/package.py [output.zip]
Only runtime files ship. Tests, development dependencies, QA media, private
session material, evidence and Git metadata are never packaged.
"""
from __future__ import annotations

import hashlib
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SLUG = "portare-video-studio"
RUNTIME = [
    "portare-video-studio.php",
    "includes/config.php",
    "includes/plugin.php",
    "assets/player.js",
    "assets/player.css",
    "assets/admin.js",
    "assets/admin.css",
    "README.md",
    "LICENSE",
]
FORBIDDEN_PARTS = {".git", "node_modules", "tests", "docs", "tools", "evidence"}


def main() -> int:
    missing = [name for name in RUNTIME if not (ROOT / name).is_file()]
    if missing:
        print("Missing runtime files: " + ", ".join(missing))
        return 1

    out = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / "dist" / f"{SLUG}.zip"
    out.parent.mkdir(parents=True, exist_ok=True)

    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as archive:
        for name in RUNTIME:
            source = ROOT / name
            if FORBIDDEN_PARTS & set(source.parts):
                print(f"Refusing to package {name}")
                return 1
            archive.write(source, f"{SLUG}/{name}")

    with zipfile.ZipFile(out) as archive:
        names = archive.namelist()
        bad = [n for n in names if set(Path(n).parts) & FORBIDDEN_PARTS]
        if bad or archive.testzip() is not None:
            print("Package verification failed: " + ", ".join(bad))
            return 1

    digest = hashlib.sha256(out.read_bytes()).hexdigest()
    print(f"{out}")
    print(f"files={len(names)} bytes={out.stat().st_size} sha256={digest}")
    for name in names:
        print("  " + name)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
