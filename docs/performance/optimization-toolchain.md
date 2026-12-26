# FastFeed optimization toolchain

The following table reflects the current package manifest and lockfile after dependency PRs #146 and #148 merged on 2026-12-24. On exact final `main` SHA `03c733f271f30a85ab7b65b9b8ab9b3140b2293b`, GitHub Actions verified the production build, Docker delivery smoke test, semantic HTML, output budgets, CSS pipeline benchmark, and governance checks. The exact-head dependency audit also passed on PR #150.

The 2026-12-03 optimized starter-route baseline measured 2,925 raw HTML bytes, 1,468 gzip bytes, and 1,085 Brotli bytes; the separate favicon added 227 raw / 181 gzip / 166 Brotli bytes. Total static output was 3,152 raw / 1,649 gzip / 1,251 Brotli bytes. It emitted no browser JavaScript. A same-compressor baseline with readable CSS Module names was 2,951 / 1,479 / 1,097 bytes, so short names saved 26 raw, 11 gzip and 12 Brotli bytes on that route. These are historical starter-page measurements, not a post-upgrade byte comparison; representative content and image routes still need to be benchmarked.

| Package | Version | Role |
| --- | ---: | --- |
| Astro | 7.5.2 | Static-first framework |
| Vite | 8.4.2 resolved by Astro | Build engine; do not install a second copy |
| @astrojs/sitemap | 3.7.8 | Static sitemap, enabled only with SITE_URL |
| @fullhuman/postcss-purgecss | 9.1.0 | Production unused-selector removal |
| PostCSS | 8.5.35 | PurgeCSS plugin host |
| Lightning CSS | 1.33.0 | CSS minification |
| Terser | 5.51.4 | JS minification with three compression passes |
| mini-css-class-name | 0.16.0 | Production CSS Module class-name shortening; zero runtime dependencies |
| @lhci/cli | 0.18.0 | Local mobile Lighthouse CI, three runs, filesystem reports; dev-only |
| esbuild | 0.28.2 | Patched Vite optional peer; not selected as the minifier |
| puppeteer-core | 26.3.0 | Browser automation for the local Lighthouse toolchain; dev-only |
| Sharp | 0.35.6 resolved | Astro image service native dependency |

## Build stages

1. Astro compiles static pages.
2. PurgeCSS removes unused CSS selectors from scanned source/content.
3. Lightning CSS minifies CSS.
4. Terser minifies any emitted browser JavaScript and drops console/debugger calls.
5. Astro compresses HTML.
6. The output measurement script reports raw, gzip and Brotli sizes.
7. Lighthouse CI audits the production dist on mobile and saves reports locally.
8. CDN or Nginx applies HTTP content encoding and caching.

The full compatibility and security record is in [the dependency matrix](../architecture/compatibility-matrix.md) and [the phdnews porting study](../architecture/phdnews-optimization-port.md).

## Security gate

Astro 6.4.8 and Sharp 0.34.5 were rejected after the full dependency audit reported critical/high advisories. FastFeed now pins Astro 7.5.2 and relies on its patched Sharp 0.35.6 range. esbuild is pinned to 0.28.2 because Vite 8 declares it as an optional peer and npm had previously resolved vulnerable 0.27.x.

Do not use `npm audit fix --force`, ignore high/critical findings, or weaken CI severity thresholds. Any new audit finding must be investigated against the exact lockfile and upstream advisory.
