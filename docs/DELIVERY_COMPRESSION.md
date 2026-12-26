# HTTP delivery and compression

## Default self-hosted delivery

The production image uses the repository's Nginx configuration. Self-hosted deployments get gzip negotiation, `Vary: Accept-Encoding`, ETags, HTML revalidation, and one-year immutable caching for fingerprinted `/_astro/` assets. The immutable asset policy is emitted once; do not combine the explicit `Cache-Control` header with an `expires` directive that adds a second cache header.

Already-compressed formats such as AVIF, WebP and WOFF2 are not included in the gzip MIME list. Nginx must not recompress them. No CDN, paid edge provider, or workstation Node installation is required for the local Docker deployment.

## Brotli and gzip comparison

`npm run measure:assets` reports raw, gzip and Brotli sizes for the built static assets. The standard self-hosted Nginx image intentionally uses gzip because the official Alpine image does not bundle the third-party Brotli module. An operator-controlled edge that already supports Brotli may negotiate `br` and retain gzip as fallback; this repository does not require or provision a paid CDN.

For an Nginx edge compiled with `ngx_brotli`, the optional directives are:

```nginx
brotli on;
brotli_comp_level 5;
brotli_types text/css application/javascript application/json application/xml image/svg+xml;
```

Only enable these directives when the edge binary includes the module. Do not copy them into the default self-hosted Nginx configuration.

## Verify the real HTTP response

Run the same Docker-based check used by CI:

```sh
npm run test:delivery
```

The check builds and starts the production image, then verifies:

- gzip negotiation, decompression parity, and reduced HTML transfer size;
- `Vary: Accept-Encoding`;
- ETag conditional revalidation with a `304` response;
- one-year immutable caching and ETags for fingerprinted CSS;
- no gzip recompression of AVIF, WebP, or WOFF2 fixtures.

The command requires Docker, curl, and Python 3, but installs no packages on the workstation. The site and its runtime dependencies are built inside the Docker image.

## Operator-selected Brotli edge smoke check

The Docker check above validates the origin contract; it does not prove that a separately deployed edge serves Brotli. After an operator has selected an edge that is documented to support Brotli, set the exact public base URL and a compressible, fingerprinted CSS or JavaScript path from that deployment. Do not use the local Docker origin as a substitute for the edge.

```sh
set -eu
: "${EDGE_URL:?Set EDGE_URL to the operator-selected HTTPS edge base URL}"
: "${EDGE_ASSET_PATH:?Set EDGE_ASSET_PATH to a fingerprinted CSS or JavaScript path}"
case "$EDGE_URL" in https://*) ;; *) echo "EDGE_URL must use HTTPS" >&2; exit 1 ;; esac
case "$EDGE_ASSET_PATH" in /*) ;; *) echo "EDGE_ASSET_PATH must start with /" >&2; exit 1 ;; esac
br_headers="$(mktemp)"
gzip_headers="$(mktemp)"
trap 'rm -f "$br_headers" "$gzip_headers"' EXIT

curl --fail --silent --show-error --dump-header "$br_headers" --output /dev/null \
  -H 'Accept-Encoding: br' "$EDGE_URL$EDGE_ASSET_PATH"
grep -Eiq '^Content-Encoding:[[:space:]]*br([[:space:]]|$)' "$br_headers"
grep -Eiq '^Vary:.*Accept-Encoding' "$br_headers"

curl --fail --silent --show-error --dump-header "$gzip_headers" --output /dev/null \
  -H 'Accept-Encoding: gzip' "$EDGE_URL$EDGE_ASSET_PATH"
grep -Eiq '^Content-Encoding:[[:space:]]*gzip([[:space:]]|$)' "$gzip_headers"
grep -Eiq '^Vary:.*Accept-Encoding' "$gzip_headers"

etag="$(sed -n 's/^[Ee][Tt][Aa][Gg]:[[:space:]]*//p' "$br_headers" | sed -n '1p' | tr -d '\r')"
test -n "$etag"
status="$(curl --silent --show-error --output /dev/null --write-out '%{http_code}' \
  -H 'Accept-Encoding: br' -H "If-None-Match: $etag" "$EDGE_URL$EDGE_ASSET_PATH")"
test "$status" = 304
printf '%s\n' 'Brotli, gzip fallback, Vary, and conditional revalidation checks passed.'
```

Run the Brotli and gzip requests sequentially against the same URL to expose a cache that incorrectly reuses one encoding for the other. The `Vary: Accept-Encoding` assertion and the observed `Content-Encoding` on both responses are required; a cache purge or a provider-specific cache-key rule may also be necessary. Repeat after any edge configuration or cache-policy change.

For an explicitly prioritized operator audit, record the edge URL (without credentials or query secrets), provider/module and deployed configuration revision, asset path, UTC test time, response headers, and exact FastFeed commit in its tracking record. Treat missing `br`, missing gzip fallback, missing `Vary`, absent ETag/304, or a cache-encoding mismatch as a failed check. No edge endpoint or provider is assumed by this runbook.

This is optional post-completion operator acceptance, not a software-completion or release gate. The repository-owned origin contract and Docker smoke test are covered by Issue #27; this procedure does not claim that any production edge has passed. Do not keep an active engineering Issue solely for an unselected external edge. Create a new tracking item only when an operator explicitly prioritizes an audit and supplies the real endpoint and deployed configuration.
