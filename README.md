# FastFeed

FastFeed is an open-source, static-first publishing site built with Astro. It turns validated Markdown articles into accessible, search-friendly HTML at build time, with performance treated as a product requirement rather than a post-deployment optimization.

## Product scope

The current implementation provides:

- **Static article publishing:** Markdown articles are validated against a typed content schema, including title, description, publication date, author, tags, and optional cover-image metadata.
- **Draft isolation:** draft articles are excluded from normal production routes and the public article listing.
- **Accessible, crawlable pages:** semantic HTML, ordinary navigation links, canonical/Open Graph metadata, and Article structured data are generated without a client-side application framework.
- **Responsive images:** article covers are generated in modern formats with responsive widths and explicit alternative text.
- **Performance verification:** build-time and CI checks cover output budgets, CSS/HTML behavior, Lighthouse lab runs, image output, dependency integrity, and a CycloneDX SBOM.

FastFeed is currently a static publishing site and delivery foundation. It does not provide a runtime CMS, database-backed authoring service, user accounts, analytics runtime, or a WordPress integration.

## Self-hosted production delivery

The supported local production path is a multi-stage Docker image: Astro builds the static site in the build stage, and Nginx serves the generated files in the runtime image. A separate application server, database, paid CDN, or workstation Node.js installation is not required to run that image.

The default Nginx origin provides gzip negotiation, `Vary: Accept-Encoding`, ETags and conditional revalidation, one-year immutable caching for fingerprinted assets, and HTML revalidation. The default image is intentionally gzip-only.

Brotli is optional at an operator-selected edge that already has a compatible Brotli implementation. FastFeed does not install a third-party Nginx module, provision an edge provider, or claim live Brotli acceptance without a real configured endpoint. See the [HTTP delivery and compression contract](docs/DELIVERY_COMPRESSION.md) for the exact behavior and verification procedure.

## Development

Requirements: Node.js `22.23.4` or newer and npm. Docker is required for the container-based HTTP delivery test.

```sh
npm ci
npm test
npm run build
npm run measure:assets
npm run test:delivery
```

- `npm test` runs the optimization, benchmark, article-visibility, and asset-measurement regression tests.
- `npm run build` generates the static production site and reproducible image fixtures.
- `npm run measure:assets` reports raw, gzip, and Brotli sizes for built assets; this is a build measurement, not proof of edge delivery.
- `npm run test:delivery` builds and exercises the production Docker/Nginx image, including gzip, cache, ETag/304, and already-compressed asset behavior.

Install the local commit-message hook with `python3 scripts/install_git_hooks.py`. Run governance tests with `python3 -m unittest discover -s tests -v`.

## Repository policies

- [Branch naming policy](docs/governance/branch-naming.md)
- [Commit message policy](docs/governance/commit-messages.md)
- [Contributor guide](CONTRIBUTING.md)
- [HTTP delivery and compression contract](docs/DELIVERY_COMPRESSION.md)
