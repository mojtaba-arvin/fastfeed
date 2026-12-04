# Docker deployment

FastFeed can be built and served without installing Node.js or npm on the host.

## Build and run

```sh
docker build -t fastfeed:local .
docker run --rm --name fastfeed -p 8080:80 fastfeed:local
```

Open `http://localhost:8080`.

## Runtime design

- Node and Astro exist only in the build stage.
- The runtime image contains Nginx and generated static files, not Node modules.
- Gzip is enabled at the HTTP delivery layer.
- Fingerprinted Astro assets under `/_astro/` receive immutable long-lived caching.
- HTML is revalidated rather than cached immutably.
- Basic security response headers are configured.
- The container exposes only port 80.

## Reproducibility status

The Astro foundation is now merged into `main` and provides the committed `package.json` and `package-lock.json` required by this image. The Docker build uses `npm ci` from that lockfile; it must fail rather than fall back to a mutable install if the manifest or lockfile is missing. The exact-head Docker CI must build the image and smoke-test its HTTP response and security headers before this deployment slice is accepted.

## Production deployment

Terminate TLS at a trusted reverse proxy or CDN. Enable Brotli where supported at the edge, retain gzip as a fallback, and verify actual `Content-Encoding`, cache headers, and Core Web Vitals from the deployed origin. Do not add a server-side Astro adapter for this static site unless a real dynamic-rendering requirement is accepted through an architecture decision.
