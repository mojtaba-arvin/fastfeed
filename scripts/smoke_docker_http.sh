#!/usr/bin/env bash
set -euo pipefail

base_url="${1:-http://127.0.0.1:8080}"
tmpdir="$(mktemp -d)"
trap 'rm -rf "$tmpdir"' EXIT

for attempt in $(seq 1 20); do
  if curl --fail --silent "$base_url/" >/dev/null; then
    break
  fi
  sleep 1
done

curl --fail --silent --show-error \
  -H 'Accept-Encoding: identity' \
  --dump-header "$tmpdir/html.identity.headers" \
  --output "$tmpdir/html.identity" "$base_url/"

grep -qi '^X-Content-Type-Options: nosniff' "$tmpdir/html.identity.headers"
grep -qi '^Referrer-Policy: strict-origin-when-cross-origin' "$tmpdir/html.identity.headers"
grep -qi '^X-Frame-Options: DENY' "$tmpdir/html.identity.headers"
grep -qi '^Cache-Control: public, max-age=0, must-revalidate' "$tmpdir/html.identity.headers"

html_etag="$(grep -i '^ETag:' "$tmpdir/html.identity.headers" | head -n1 | cut -d: -f2- | sed 's/^[[:space:]]*//' | tr -d '\r')"
test -n "$html_etag"
html_revalidation_status="$(curl --silent --show-error --output /dev/null --write-out '%{http_code}' \
  -H 'Accept-Encoding: identity' -H "If-None-Match: $html_etag" "$base_url/")"
test "$html_revalidation_status" = "304"

curl --fail --silent --show-error --raw \
  -H 'Accept-Encoding: gzip' \
  --dump-header "$tmpdir/html.gzip.headers" \
  --output "$tmpdir/html.gzip" "$base_url/"

grep -qi '^Content-Encoding: gzip' "$tmpdir/html.gzip.headers"
grep -qi '^Vary:.*Accept-Encoding' "$tmpdir/html.gzip.headers"
identity_bytes="$(wc -c < "$tmpdir/html.identity" | tr -d ' ')"
gzip_bytes="$(wc -c < "$tmpdir/html.gzip" | tr -d ' ')"
test "$gzip_bytes" -lt "$identity_bytes"

asset_path="$(grep -oE 'href="/_astro/[^"]+\.css"' "$tmpdir/html.identity" | head -n1 | cut -d'"' -f2)"
test -n "$asset_path"

curl --fail --silent --show-error \
  -H 'Accept-Encoding: identity' \
  --dump-header "$tmpdir/asset.headers" \
  --output "$tmpdir/asset.css" "$base_url$asset_path"

grep -qi '^Cache-Control: public, max-age=31536000, immutable' "$tmpdir/asset.headers"
asset_etag="$(grep -i '^ETag:' "$tmpdir/asset.headers" | head -n1 | cut -d: -f2- | sed 's/^[[:space:]]*//' | tr -d '\r')"
test -n "$asset_etag"
asset_revalidation_status="$(curl --silent --show-error --output /dev/null --write-out '%{http_code}' \
  -H 'Accept-Encoding: identity' -H "If-None-Match: $asset_etag" "$base_url$asset_path")"
test "$asset_revalidation_status" = "304"

curl --fail --silent --show-error --raw \
  -H 'Accept-Encoding: gzip' \
  --dump-header "$tmpdir/already-compressed.headers" \
  --output "$tmpdir/already-compressed.png" "$base_url/already-compressed-fixture.png"

grep -qi '^Content-Type: image/png' "$tmpdir/already-compressed.headers"
if grep -qi '^Content-Encoding:' "$tmpdir/already-compressed.headers"; then
  echo "Already-compressed image fixture must not be recompressed." >&2
  exit 1
fi

curl --silent --show-error --raw \
  -H 'Accept-Encoding: br' \
  --dump-header "$tmpdir/html.br.headers" \
  --output "$tmpdir/html.br" "$base_url/"
if grep -qi '^Content-Encoding: br' "$tmpdir/html.br.headers"; then
  echo "Brotli is enabled in this image; edge Brotli checks can use the same response contract."
else
  echo "Brotli is intentionally delegated to the production edge; Docker image gzip fallback verified."
fi

printf 'request,sample,seconds,bytes\n'
for encoding in identity gzip; do
  for sample in 1 2 3 4 5; do
    curl --silent --show-error --raw \
      -H "Accept-Encoding: $encoding" \
      --output /dev/null \
      --write-out "$encoding,$sample,%{time_total},%{size_download}\n" \
      "$base_url/"
  done
done

printf 'HTTP delivery contract passed: gzip %s/%s bytes; HTML and fingerprinted CSS returned 304 on matching ETags.\n' \
  "$gzip_bytes" "$identity_bytes"
