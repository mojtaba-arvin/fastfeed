#!/usr/bin/env python3
"""Verify the production Nginx image's HTTP compression and cache contract."""
from __future__ import annotations

import gzip
import http.client
import re
import sys
from urllib.parse import urlsplit


def request(base: str, path: str, headers: dict[str, str] | None = None):
    parsed = urlsplit(base)
    connection = http.client.HTTPConnection(parsed.hostname, parsed.port, timeout=8)
    connection.request("GET", path, headers=headers or {})
    response = connection.getresponse()
    status = response.status
    response_headers = response.getheaders()
    body = response.read()
    connection.close()
    return status, response_headers, body


def values(headers: list[tuple[str, str]], name: str) -> list[str]:
    return [value for key, value in headers if key.lower() == name.lower()]


def require(condition: bool, message: str) -> None:
    if not condition:
        raise SystemExit(f"delivery-header verification failed: {message}")


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("usage: verify_delivery_headers.py http://127.0.0.1:PORT")
    base = sys.argv[1].rstrip("/")

    status, compressed_headers, compressed_body = request(
        base, "/", {"Accept-Encoding": "gzip"}
    )
    require(status == 200, f"HTML status was {status}, expected 200")
    require(values(compressed_headers, "Content-Encoding") == ["gzip"],
            "HTML did not negotiate gzip")
    vary = ",".join(values(compressed_headers, "Vary")).lower()
    require("accept-encoding" in vary, "compressed HTML omitted Vary: Accept-Encoding")
    cache_values = values(compressed_headers, "Cache-Control")
    require(len(cache_values) == 1, f"HTML emitted duplicate Cache-Control headers: {cache_values}")
    require("max-age=0" in cache_values[0] and "must-revalidate" in cache_values[0],
            f"HTML cache policy is not revalidation-safe: {cache_values}")
    etags = values(compressed_headers, "ETag")
    require(len(etags) == 1 and etags[0], "HTML omitted a single ETag")
    html = gzip.decompress(compressed_body)

    identity_status, _, identity_body = request(base, "/")
    require(identity_status == 200, f"identity HTML status was {identity_status}")
    require(identity_body == html, "gzip HTML did not decompress to the identity response")
    require(len(compressed_body) < len(identity_body), "gzip did not reduce HTML transfer bytes")

    not_modified, _, _ = request(
        base, "/", {"Accept-Encoding": "gzip", "If-None-Match": etags[0]}
    )
    require(not_modified == 304, f"ETag revalidation returned {not_modified}, expected 304")

    html_text = html.decode("utf-8")
    css_matches = re.findall(r"""(?:href|src)=["'](/_astro/[^"']+\.css(?:\?[^"']*)?)["']""", html_text)
    require(bool(css_matches), "built HTML did not reference a fingerprinted CSS asset")
    css_path = urlsplit(css_matches[0]).path
    require(bool(re.search(r"\.[A-Za-z0-9_-]{6,}\.css$", css_path)),
            f"CSS asset path is not content-fingerprinted: {css_path}")
    css_status, css_headers, _ = request(base, css_path, {"Accept-Encoding": "gzip"})
    require(css_status == 200, f"CSS asset status was {css_status}")
    css_cache = values(css_headers, "Cache-Control")
    require(len(css_cache) == 1 and "immutable" in css_cache[0] and "max-age=31536000" in css_cache[0],
            f"fingerprinted CSS did not receive one-year immutable caching: {css_cache}")
    require(len(values(css_headers, "ETag")) == 1, "fingerprinted CSS omitted ETag")

    for extension in ("webp", "avif", "woff2"):
        asset_status, asset_headers, _ = request(
            base, f"/_astro/opaque.{extension}", {"Accept-Encoding": "gzip"}
        )
        require(asset_status == 200, f"{extension} fixture status was {asset_status}")
        require(not values(asset_headers, "Content-Encoding"),
                f"already-compressed {extension} fixture was recompressed")

    print("HTTP delivery verification passed: gzip, Vary, ETag/304, immutable assets, no double compression")


if __name__ == "__main__":
    main()
