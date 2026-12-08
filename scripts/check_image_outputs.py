#!/usr/bin/env python3
"""Fail closed when the production build omits responsive editorial images."""
from __future__ import annotations

import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"


class PictureCollector(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.pictures: list[dict[str, object]] = []
        self.current: dict[str, object] | None = None

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = {key: value for key, value in attrs}
        if tag == "picture":
            self.current = {"formats": set(), "image": None}
        elif self.current is not None and tag == "source":
            source_type = values.get("type")
            if source_type:
                self.current["formats"].add(source_type)
        elif self.current is not None and tag == "img":
            self.current["image"] = values

    def handle_endtag(self, tag: str) -> None:
        if tag == "picture" and self.current is not None:
            self.pictures.append(self.current)
            self.current = None


def inspect(path: Path) -> list[dict[str, object]]:
    parser = PictureCollector()
    parser.feed(path.read_text(encoding="utf-8"))
    parser.close()
    return parser.pictures


def verify(dist: Path = DIST) -> None:
    article = dist / "articles" / "static-first-publishing" / "index.html"
    listing = dist / "articles" / "index.html"
    for path in (article, listing):
        if not path.is_file():
            raise FileNotFoundError(f"Expected generated route is missing: {path.relative_to(dist)}")

    article_pictures = inspect(article)
    listing_pictures = inspect(listing)
    if not article_pictures:
        raise ValueError("Article route has no responsive cover picture")
    if not listing_pictures:
        raise ValueError("Article listing has no responsive cover picture")

    hero = article_pictures[0]
    hero_formats = hero["formats"]
    hero_img = hero["image"] or {}
    if not {"image/avif", "image/webp"}.issubset(hero_formats):
        raise ValueError("Article cover must provide AVIF and WebP source sets")
    if not hero_img.get("width") or not hero_img.get("height"):
        raise ValueError("Article cover must reserve intrinsic dimensions")
    if not hero_img.get("alt"):
        raise ValueError("Article cover must have meaningful alternative text")
    if hero_img.get("loading") == "lazy" or hero_img.get("fetchpriority") != "high":
        raise ValueError("Article LCP cover must be eager and high priority")

    listing_img = (listing_pictures[0]["image"] or {})
    if listing_img.get("loading") != "lazy":
        raise ValueError("Below-the-fold listing covers must be lazy-loaded")
    if not listing_img.get("width") or not listing_img.get("height"):
        raise ValueError("Listing covers must reserve intrinsic dimensions")


def main() -> int:
    try:
        verify()
    except (OSError, ValueError) as error:
        print(f"Responsive image output check failed: {error}", file=sys.stderr)
        return 1
    print("Responsive image output verified: AVIF/WebP, dimensions, alt text, LCP priority and lazy listing.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
