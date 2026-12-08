#!/usr/bin/env python3
"""Fail closed when the production build omits responsive editorial images."""
from __future__ import annotations

import re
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
            self.current = {"formats": set(), "sources": [], "image": None}
        elif self.current is not None and tag == "source":
            source_type = values.get("type")
            if source_type:
                self.current["formats"].add(source_type)
            self.current["sources"].append(values)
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
    hero_sources = hero["sources"]
    hero_img = hero["image"] or {}
    if not {"image/avif", "image/webp"}.issubset(hero_formats):
        raise ValueError("Article cover must provide AVIF and WebP source sets")
    if not hero_img.get("width") or not hero_img.get("height"):
        raise ValueError("Article cover must reserve intrinsic dimensions")
    if not hero_img.get("alt"):
        raise ValueError("Article cover must have meaningful alternative text")
    if hero_img.get("loading") == "lazy" or hero_img.get("fetchpriority") != "high":
        raise ValueError("Article LCP cover must be eager and high priority")
    fallback = str(hero_img.get("src", "")).split("?", 1)[0].lower()
    if not fallback.endswith((".jpg", ".jpeg", ".png")):
        raise ValueError("Article picture must retain a JPEG/PNG img fallback for browsers without AVIF/WebP")
    if not any(re.search(r"\\s\\d+w(?:,|$)", str(source.get("srcset", ""))) for source in hero_sources):
        raise ValueError("Article source sets must contain width-descriptor responsive candidates")
    if not hero_img.get("sizes") and not any(source.get("sizes") for source in hero_sources):
        raise ValueError("Article picture must declare responsive sizes")

    listing_picture = listing_pictures[0]
    listing_img = listing_picture["image"] or {}
    if listing_img.get("loading") != "lazy":
        raise ValueError("Below-the-fold listing covers must be lazy-loaded")
    if not listing_img.get("width") or not listing_img.get("height"):
        raise ValueError("Listing covers must reserve intrinsic dimensions")
    if not listing_img.get("alt"):
        raise ValueError("Listing cover must have meaningful alternative text")
    if not str(listing_img.get("src", "")).split("?", 1)[0].lower().endswith((".jpg", ".jpeg", ".png")):
        raise ValueError("Listing picture must retain a JPEG/PNG fallback")
    if not listing_img.get("sizes") and not any(source.get("sizes") for source in listing_picture["sources"]):
        raise ValueError("Listing picture must declare responsive sizes")


def main() -> int:
    try:
        verify()
    except (OSError, ValueError) as error:
        print(f"Responsive image output check failed: {error}", file=sys.stderr)
        return 1
    print("Responsive image output verified: AVIF/WebP, JPEG/PNG fallback, srcset/sizes, dimensions, alt text, LCP priority and lazy listing.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
