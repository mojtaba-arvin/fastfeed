#!/usr/bin/env python3
"""Check deterministic transfer budgets in a built static site."""
from __future__ import annotations

import gzip
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
LIMITS = {
    "html_gzip_bytes": 50 * 1024,
    "css_gzip_bytes": 20 * 1024,
    "image_assets_bytes": 2 * 1024 * 1024,
    "first_party_js_bytes": 0,
    "font_bytes": 100 * 1024,
}


def gzip_size(data: bytes) -> int:
    return len(gzip.compress(data, compresslevel=9, mtime=0))


def collect() -> dict[str, int]:
    if not DIST.is_dir():
        raise FileNotFoundError("dist/ is missing; run the production build first")
    html = list(DIST.rglob("*.html"))
    css = list(DIST.rglob("*.css"))
    js = [path for path in DIST.rglob("*") if path.is_file() and path.suffix.lower() in {".js", ".mjs"}]
    images = [
        path for path in DIST.rglob("*")
        if path.is_file() and path.suffix.lower() in {".avif", ".webp", ".png", ".jpg", ".jpeg", ".gif"}
    ]
    fonts = [
        path for path in DIST.rglob("*")
        if path.is_file() and path.suffix.lower() in {".woff", ".woff2", ".ttf", ".otf"}
    ]
    inline_css = []
    inline_js = []
    for page in html:
        source = page.read_text(encoding="utf-8")
        inline_css.extend(re.findall(r"<style(?:\s[^>]*)?>(.*?)</style>", source, flags=re.I | re.S))
        inline_js.extend(re.findall(r"<script(?![^>]*\bsrc\s*=)[^>]*>(.*?)</script>", source, flags=re.I | re.S))
    css_bytes = sum(gzip_size(path.read_bytes()) for path in css)
    css_bytes += sum(gzip_size(block.encode("utf-8")) for block in inline_css)
    return {
        "html_gzip_bytes": sum(gzip_size(path.read_bytes()) for path in html),
        "css_gzip_bytes": css_bytes,
        "image_assets_bytes": sum(path.stat().st_size for path in images),
        "first_party_js_bytes": sum(path.stat().st_size for path in js) + sum(len(block.encode("utf-8")) for block in inline_js),
        "font_bytes": sum(path.stat().st_size for path in fonts),
    }


def main() -> int:
    try:
        actual = collect()
    except OSError as exc:
        print(f"Performance budget check failed: {exc}", file=sys.stderr)
        return 2
    failed = False
    for name, limit in LIMITS.items():
        value = actual[name]
        status = "PASS" if value <= limit else "FAIL"
        print(f"{status} {name}: {value} / {limit} bytes")
        failed |= value > limit
    if failed:
        print("One or more deterministic performance budgets were exceeded.", file=sys.stderr)
        return 1
    print("All deterministic production-output budgets passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
