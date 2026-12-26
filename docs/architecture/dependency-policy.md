# Dependency policy

## Default: dependencies are allowed when they measurably improve the product

FastFeed is intentionally strict about performance, but "more packages" is not itself an optimization. A build-time package may be worth keeping even if it increases dependency count, provided it reduces transfer bytes, CPU, layout work, or operational risk without breaking correctness.

For every candidate, record:
- exact package and version;
- capability and why Astro/browser-native behavior is insufficient or less effective;
- direct and transitive dependency delta;
- Node/Astro/Vite/PostCSS peer compatibility;
- license, maintenance and security status;
- platform requirements, especially native binaries;
- before/after raw, gzip and Brotli output;
- visual/functional regression tests;
- rollback criteria.

## Current selected toolchain

| Capability | Decision | Rationale |
| --- | --- | --- |
| Framework | Astro 7.5.2 | Static HTML, opt-in hydration and a managed Vite pipeline. |
| JS minification | Terser 5.51.4 | Vite 8 supports it; use only for emitted client JS. |
| CSS minification | Lightning CSS 1.33.0 | Vite 8 uses Lightning CSS by default; FastFeed pins the selected version. |
| esbuild optional peer | 0.28.2 | Pin Vite's optional peer to a patched release; do not use it as the default minifier. |
| CSS pruning | PurgeCSS 9.1.0 + PostCSS 8.5.35 | Removes unused selectors before Lightning CSS. Requires dynamic class safelist and regression tests. |
| HTML compression | Astro compressHTML | Native HTML whitespace compression; no duplicate minifier. |
| Images | Astro image service + Sharp 0.35.6 | Sharp is already resolved through Astro's optional dependency. |
| Sitemap | @astrojs/sitemap 3.7.8 | Official integration aligned to Astro 7.5.2; requires SITE_URL. |
| Lab performance audits | @lhci/cli 0.18.0 + puppeteer-core 26.3.0 | Local Lighthouse CI and runner-provided Chrome automation; no external report service. |\n| CSS Module identifiers | mini-css-class-name 0.16.0 | Use only through Vite CSS Modules; it rewrites module mapping and CSS together, never global/CMS classes. |
| CSS framework | Not installed | Native CSS is smaller for the current design surface. |
| UI renderer | Not installed | No interactive island requirement yet. |
| Analytics / tag manager | Excluded by default | Third-party scripts are not allowed in the critical path without a separate decision. |
| Sass | Not installed | Native CSS first; no preprocessor dependency until justified. |
| HTML minifier package | Not installed | Avoid overlapping Astro compression; compare separately first. |
| Global class-name renamer | Not installed | Unsafe with dynamic/CMS class references; measure CSS Modules separately. |

## Pipeline ownership

- HTML whitespace: Astro.
- Unused CSS selectors: PurgeCSS.
- CSS minification: Lightning CSS.
- JavaScript minification: Terser.
- Image transformations: Astro Image/Picture service backed by Sharp.
- HTTP compression: CDN/reverse proxy (Brotli/Gzip).
- Caching: CDN/static host response headers.

No two tools may own the same stage in production without an isolated experiment proving the second pass improves compressed transfer size and preserves behavior.

## Conflict and safety rules

- Do not run cssnano or esbuild CSS minification after Lightning CSS.
- Do not enable Vite's experimental full Lightning CSS transformer while PostCSS PurgeCSS is in use without a dedicated compatibility test.
- PurgeCSS must scan all source/content files and preserve dynamic classes through a reviewed safelist. Every new remote/dynamic class source requires a regression test.
- Preserve Astro scope selectors. The current PurgeCSS configuration safelists selectors containing `data-astro-cid-`.
- Terser `drop_console` also removes error/warn calls. Production behavior must not rely on console output.
- Do not add a direct Sharp version if Astro already resolves the same optional Sharp version; avoid duplicate native libraries.
- Do not enable a sitemap with a fake origin.
- Do not add a second HTML minifier until it passes semantic, accessibility, structured-data and compression comparisons.
- Native dependencies must be built and tested on all deployment architectures. A successful macOS build does not prove Linux Alpine or glibc compatibility.
- Do not add analytics, consent managers, PWA service workers or progress indicators just because phdnews used them. Each needs a product/privacy/performance justification.

## Version and upgrade policy

Use exact direct dependency versions for the optimization toolchain and commit package-lock.json. Use npm ci in CI and Docker. Do not manually pin Astro's transitive Vite version. Upgrade one optimization stage at a time, regenerate the lockfile, inspect npm ls and npm audit, then run all production and visual tests.

Use supported even-numbered Node releases; current project minimum is Node >=22.23.4. Revalidate the Astro support matrix at every major upgrade.

## Security and open-source maintenance

Pin GitHub Actions by full commit SHA, use Node 24-compatible action releases, keep workflow permissions minimal, avoid write credentials in untrusted PR workflows, audit direct/transitive dependencies, document licenses, and publish an SBOM for releases. Vulnerability scanner output is a signal for triage, not proof of exploitability or safety.
