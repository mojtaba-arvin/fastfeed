#!/usr/bin/env python3
"""Validate crawlable metadata and basic semantic requirements in static HTML."""
from __future__ import annotations

import sys
from html.parser import HTMLParser
from pathlib import Path

DIST = Path(__file__).resolve().parents[1] / "dist"
BENCHMARK_ONLY_ROUTES = (
    DIST / "articles/benchmark-long-form/index.html",
    DIST / "articles/benchmark-rtl-accessibility/index.html",
)


class Audit(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.lang = ""
        self.title = 0
        self.title_text = ""
        self.description = 0
        self.h1 = 0
        self.main = 0
        self.executable_scripts = 0
        self.images_without_alt = 0
        self._in_title = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        data = dict(attrs)
        if tag == "html":
            self.lang = data.get("lang") or ""
        elif tag == "title":
            self.title += 1
            self._in_title = True
        elif tag == "meta" and data.get("name", "").lower() == "description":
            if (data.get("content") or "").strip():
                self.description += 1
        elif tag == "h1":
            self.h1 += 1
        elif tag == "main":
            self.main += 1
        elif tag == "script":
            script_type = (data.get("type") or "").lower().split(";", 1)[0].strip()
            if script_type not in {"application/ld+json", "application/json"}:
                self.executable_scripts += 1
        elif tag == "img" and "alt" not in data:
            self.images_without_alt += 1

    def handle_endtag(self, tag: str) -> None:
        if tag == "title":
            self._in_title = False

    def handle_data(self, data: str) -> None:
        if self._in_title:
            self.title_text += data.strip()


def audit(path: Path) -> list[str]:
    parser = Audit()
    parser.feed(path.read_text(encoding="utf-8"))
    errors = []
    if not parser.lang:
        errors.append("missing html lang")
    if parser.title != 1 or not parser.title_text:
        errors.append("expected exactly one non-empty title")
    if parser.description != 1:
        errors.append("expected exactly one non-empty meta description")
    if parser.h1 != 1:
        errors.append(f"expected exactly one h1, found {parser.h1}")
    if parser.main < 1:
        errors.append("missing main landmark")
    if parser.executable_scripts:
        errors.append(f"unexpected executable script elements ({parser.executable_scripts}); justify and budget every client script")
    if parser.images_without_alt:
        errors.append(f"{parser.images_without_alt} images missing alt attributes")
    return errors


def main() -> int:
    leaked = [path for path in BENCHMARK_ONLY_ROUTES if path.exists()]
    if leaked:
        for path in leaked:
            print(f"FAIL {path.relative_to(DIST)}: benchmark-only draft route leaked into production output")
        return 1
    pages = sorted(DIST.rglob("*.html")) if DIST.is_dir() else []
    if not pages:
        print("No generated HTML found; run the production build first.", file=sys.stderr)
        return 2
    failed = False
    for page in pages:
        errors = audit(page)
        if errors:
            failed = True
            for error in errors:
                print(f"FAIL {page.relative_to(DIST)}: {error}")
        else:
            print(f"PASS {page.relative_to(DIST)}")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
