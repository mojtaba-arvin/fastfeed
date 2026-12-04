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
