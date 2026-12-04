# Gatsby 3.x to Astro 7.4.14: Performance, Compression, and Functional Migration

**Status:** implementation decision record; benchmark follow-ups remain open  
**Reference:** `p1458/phdnews` (Gatsby 3.x)  
**Target:** FastFeed on Astro 7.4.14, Vite 8.4.1  
**Baseline revision:** foundation PR #16, head `0409db92bc88a0d0532c53ea571f42221e5e3e97`  
**Scope:** build-time performance, browser payload, image/CSS/HTML optimization, compression, SEO delivery, and the functional capabilities found in the Gatsby reference.

> The Gatsby source is identified as Gatsby 3.x. The exact Gatsby patch version was not captured in the compatibility notes, so this document deliberately does not invent one. The Astro target is pinned exactly to 7.4.14.

## 1. Executive decision

Do not port Gatsby plugins one-for-one. Gatsby's plugin model combines capabilities that Astro already provides natively, capabilities better implemented in Vite/PostCSS or the static host, and optional product features that should only exist when FastFeed needs them.

The selected architecture is:

- Astro 7.4.14 static-first output; no React/Preact runtime by default.
- Vite 8.4.1 for bundling and CSS pipeline integration.
- Astro HTML compression, Lightning CSS CSS minification, and Terser for production JavaScript minification.
- PurgeCSS as a separate production selector-removal stage, guarded by fixtures and safelists.
- Short identifiers only for Vite CSS Modules; never rewrite arbitrary global, Astro-scoped, CMS, or runtime-generated class names.
- Astro's image components backed by the Sharp version already resolved in the dependency graph; do not install a second Sharp copy.
- `@astrojs/sitemap` 3.7.7 only when a real `SITE_URL` is configured.
- Brotli/gzip, immutable asset caching, and HTML revalidation are delivery-layer responsibilities and must be tested over HTTP, not inferred from small local files.
- No paid CDN, hosted analytics, remote font service, or external build service is required.

## 2. Gatsby-to-Astro capability mapping

| Gatsby 3.x capability / plugin family in phdnews | Astro 7.4.14 decision | Status / guardrail |
|---|---|---|
| `gatsby-plugin-purgecss` | `@fullhuman/postcss-purgecss` 9.1.0 through PostCSS 8.5.34 | Adopted for production only. Scan Astro, JS/TS, Markdown and content sources. Protect Astro scope selectors and dynamic/CMS classes with explicit fixtures/safelists. |
| `gatsby-plugin-minify-html` | Astro `compressHTML: true` | Adopted as the sole HTML compression stage. Do not stack another minifier without a representative benchmark. |
| `gatsby-plugin-minify-classnames` / `gatsby-plugin-mini-css-class-name` | `mini-css-class-name` 0.16.0 through Vite CSS Modules | Narrow adoption. Only CSS Module identifiers are shortened. Gatsby's global HTML/CSS/JS class rewriting is not safe to reproduce generically in Astro. |
| Gatsby CSS splitting | Vite/Astro native CSS chunking and `build.inlineStylesheets` | Native behavior; compare `auto` and `never` on multiple routes before changing defaults. |
| Gatsby no-sourcemaps plugin | Astro/Vite `build.sourcemap: false` | Adopted for production output. |
| Gatsby remove-console plugin | Terser 5.51.4 with `drop_console` and `drop_debugger` | Configured for production JS. Current starter emits zero browser JS, so no current JS byte saving is claimed. Preserve server/build diagnostics. |
| Gatsby Sharp + transformer/image plugins | Astro `Image` / `Picture` with Astro's Sharp image service | Selected direction. Sharp 0.35.6 is already resolved transitively; do not add a duplicate direct Sharp dependency unless platform evidence requires it. Responsive format/quality/size decisions remain under #26. |
| Gatsby sitemap | `@astrojs/sitemap` 3.7.7 | Adopted conditionally; enable only with a real canonical `SITE_URL`. Test generated sitemap and canonical URLs. |
| Gatsby robots support | Static `public/robots.txt` or route-specific metadata | No plugin needed for a static policy. Keep robots policy aligned with deployment environment. |
| Gatsby CSP plugin | HTTP response headers at the serving layer; static meta CSP only where appropriate | Do not pretend a build plugin alone enforces a complete policy. Test actual Nginx/container headers and avoid a policy that breaks required assets. |
| Gatsby manifest plugin | Static web app manifest and icons only if installability is a product requirement | Not enabled by default; avoid unused metadata/assets. |
| Gatsby offline/service-worker plugin | No service worker by default | Deliberately excluded. Offline caching introduces update, stale-content, storage, and cache-invalidation complexity; create a separate product requirement before adoption. |
| Gatsby preconnect / DNS-prefetch plugins | Hand-authored resource hints for confirmed critical third-party origins | No automatic blanket hints. Self-host assets where practical; add hints only when a measured critical request needs them. |
| Gatsby font FOUT prevention | Self-hosted WOFF2, explicit `font-display`, preload only the actual critical face | No font plugin. Avoid preloading every weight or loading third-party font CSS. |
| Gatsby Sass support | Native CSS first; add Sass only if authored styles justify it | Not installed. Avoid a compiler and syntax layer without a concrete need. |
| Gatsby Preact integration | Astro islands with no framework by default; add a small island only for real interaction | Not installed. Static HTML is the default and no hydration bundle is emitted by the starter. |
| Gatsby progress indicator | Native browser navigation / minimal CSS only if navigation UX demonstrates a need | Not installed; no progress-bar JavaScript for a static site. |
| Gatsby RSS/feed generation | Build-time feed route or small generator only if publishing requirements call for RSS/Atom | Not yet adopted; covered by content/SEO design in #7. |
| Gatsby WordPress GraphQL source | Build-time GraphQL fetch or Astro Content Layer/content collections after source contract review | Separate decision in #29. Do not ship GraphQL credentials or queries to browsers. |
| Gatsby WordPress SEO/source plugins | Astro frontmatter/content schema plus deterministic metadata/JSON-LD generation | Functional parity belongs to #7 and #29; test actual source fields and canonical output. |
| Gatsby analytics / Clarity integrations | No analytics by default; optional privacy-reviewed, self-hostable or explicitly approved integration | Deliberately excluded from the performance baseline. No third-party analytics request is necessary for the site to work. |

### Why these boundaries matter

PurgeCSS removes selectors; Lightning CSS minifies the remaining CSS. They are separate stages and must not be conflated. Astro already compresses HTML. A second HTML minifier can increase build complexity or corrupt semantics without reducing Brotli bytes. Class shortening is safe only when the build tool owns every reference to the class. The browser should receive static HTML/CSS/images and only the JavaScript required by a real interaction.

## 3. Selected exact dependency set

| Package | Pinned version | Purpose | Runtime shipped to visitor? |
|---|---:|---|---|
| `astro` | 7.4.14 | Static-first framework/build | No framework runtime by default |
| Vite (Astro-managed) | 8.4.1 | Bundling and CSS pipeline | Build-time |
| `@fullhuman/postcss-purgecss` | 9.1.0 | Production unused-selector removal | No |
| `postcss` | 8.5.34 | CSS transform pipeline | No |
| `lightningcss` | 1.33.0 | CSS minification/optimization | No |
| `terser` | 5.51.4 | Production JS minification | No |
| `mini-css-class-name` | 0.16.0 | CSS Module scoped identifier shortening | No |
| `@astrojs/sitemap` | 3.7.7 | Sitemap generation | No |
| `esbuild` | 0.28.2 | Pinned Vite optional peer to avoid vulnerable resolution | No |
| `@lhci/cli` | 0.16.1 | Local CI Lighthouse measurement | No |
| Sharp | 0.35.6 resolved | Astro image processing | No image service code shipped |

Node engine in the foundation package manifest: `>=22.23.4`. Exact versions and the committed npm lockfile are authoritative; do not replace `npm ci` with a mutable install in CI.

## 4. Security and compatibility findings

The first full dependency audit on Astro 6.4.8 found critical Astro advisories, a vulnerable esbuild range, and high advisories in the Sharp/libvips/libheif/librsvg dependency family. The foundation was upgraded to Astro 7.4.14, Vite 8.4.1, Sharp 0.35.6, and esbuild 0.28.2.

A full `npm audit --audit-level=high` passed on the verified foundation lockfile, including the build and Lighthouse tooling. No forced major upgrade, audit suppression, or weakened severity threshold was used. Issue #28 was closed after that remediation.

Compatibility risks still requiring actual platform evidence:

- Native Lightning CSS and Sharp binaries must be verified in the Linux Docker build target, including the selected libc/base image.
- PurgeCSS must be tested against dynamic `class:list`, classes assembled from constants, Markdown/MDX, CSS custom properties/keyframes, and CMS-delivered class names.
- Short class names must remain deterministic across clean builds and must not rewrite global, Astro-scoped, or CMS class references.
- Image output must be checked for browser format support, responsive descriptors, intrinsic dimensions, and visual quality.
- Compression and caching must be verified from HTTP response headers and downloaded response bodies, not only from local compressor output.

## 5. Measured results so far

These measurements describe the tiny starter page, not a representative editorial site.

### Static output bytes

| Artifact | Raw | gzip | Brotli |
|---|---:|---:|---:|
| `index.html` | 2,925 B | 1,468 B | 1,085 B |
| `favicon.svg` | 227 B | 181 B | 166 B |
| Total static output | 3,152 B | 1,649 B | 1,251 B |

### CSS Module identifier experiment

With the same HTML/CSS fixture and Node compression settings:

| Identifier style | Raw | gzip | Brotli |
|---|---:|---:|---:|
| Readable identifiers | 2,951 B | 1,479 B | 1,097 B |
| Short CSS Module identifiers | 2,925 B | 1,468 B | 1,085 B |
| Difference | **26 B saved** | **11 B saved** | **12 B saved** |

This confirms a small positive transfer saving for the fixture. It does not justify global class rewriting. The current starter contains little unused CSS, so meaningful PurgeCSS savings have not yet been established.

### Browser JavaScript

The starter emits **zero browser JavaScript**. Terser is selected for future production JS, but no current JS reduction or JS performance benefit is claimed.

### Lighthouse mobile lab baseline

Three production-build mobile Lighthouse samples reported:

- Median category scores: Performance 100, Accessibility 100, Best Practices 100, SEO 100.
- Median LCP: 604.9 ms.
- Median CLS: 0.
- Median TBT: 0 ms.
- Median FCP: 604.9 ms.
- One cold sample had 252.5 ms TBT and Performance 95; the other two had 0 ms TBT and Performance 100.
- Lighthouse total byte weight reported 2,296 bytes.

The favicon 404 found in an earlier run was fixed. Console errors are now blocking. On foundation head `0409db92bc88a0d0532c53ea571f42221e5e3e97`, both the three-sample mobile and three-sample desktop Lighthouse CI steps completed successfully in PR run [47127454640](https://github.com/mojtaba-arvin/fastfeed/actions/runs/47127454640). The desktop report artifact was retained, but its detailed score/metric extraction and comparison against representative routes remain open in #20. These are lab metrics on one small starter route. TBT is not INP, lab data is not field CrUX, and no real-user Core Web Vitals claim is made.

## 6. Recommended production pipeline

1. **Content/data:** Fetch content at build time. Validate schema and pagination. Never expose CMS credentials or private GraphQL queries to the browser.
2. **Rendering:** Generate semantic static HTML with Astro. Keep framework islands opt-in and limited to real interactions.
3. **CSS:** Author modern CSS; use CSS Modules only for local component scoping. In production, run PurgeCSS with reviewed content sources/safelists, then Lightning CSS. Do not add cssnano or a second minifier unless a controlled comparison proves a net benefit.
4. **HTML:** Use Astro `compressHTML`; do not add `html-minifier-terser` by default.
5. **JavaScript:** Keep client JS at zero where possible. If required, use the configured Terser production stage and measure the actual emitted bundle.
6. **Images:** Use Astro `Image`/`Picture` backed by Sharp; provide width/height, responsive `srcset`/`sizes`, correct alt text, and deliberate LCP priority. Lazy-load below-the-fold images, not the LCP image.
7. **Fonts:** Prefer self-hosted WOFF2, subset only when measured and tested, declare `font-display`, and preload only the critical face.
8. **Static metadata:** Generate canonical, Open Graph, robots, sitemap, RSS (if required), and JSON-LD deterministically from the content schema.
9. **HTTP delivery:** Serve fingerprinted assets with long-lived immutable cache headers; revalidate HTML. Use Brotli where supported and gzip fallback. Set `Vary: Accept-Encoding` correctly and avoid recompressing already compressed formats.
10. **Verification:** Run clean install, full audit, build, representative-route checks, Lighthouse mobile+desktop, byte budgets, Docker smoke tests, and exact-head CI.

## 7. Outstanding work and parallel execution plan

The following work is intentionally split by independent concern. Existing issue branches are already present; use those rather than creating duplicate work.

| Workstream | GitHub issue | Existing branch | Can proceed in parallel with |
|---|---|---|---|
| CSS purge/Lightning CSS/class-name fixture benchmarks | #24 | `test/issue-24-css-optimization-benchmarks` | Images, HTTP compression, HTML benchmarks, CMS source investigation |
| HTML minification and CSS inlining comparison | #25 | `test/issue-25-html-and-classname-benchmarks` | CSS, images, HTTP compression |
| Responsive image/Sharp pipeline | #26 | `perf/issue-26-responsive-image-pipeline` | CSS, HTML, CMS source investigation |
| Brotli/gzip/cache/header end-to-end delivery | #27 | `test/issue-27-http-compression-verification` | CSS, HTML, images |
| Lighthouse lab and field Core Web Vitals | #20 | `docs/issue-20-define-performance-measurement` | Mobile and desktop profiles both execute successfully on the exact foundation head; desktop report analysis, representative routes, and field CrUX/Search Console data remain open |
| Performance budgets and CI enforcement | #6 | `test/issue-6-test-performance-budget-checker` and `perf/issue-6-enforce-performance-budgets` | Can define budget format in parallel; final thresholds depend on representative route baselines |
| Content schema, SEO, accessibility and static routes | #7 | `test/issue-7-test-static-html-audit` / `feat/issue-7-validate-static-seo-accessibility` | CSS, HTML, image and CMS investigation |
| WordPress GraphQL source parity decision | #29 | `feat/issue-29-wordpress-content-ingestion-evaluation` | All performance work; must not block static pipeline work |
| Docker/static serving and native Linux compatibility | #14 | `build/issue-14-add-static-docker-deployment` | Benchmarks can proceed; final integration consumes selected packages |

### Integration order

- **Parallel phase A:** #24, #25, #26, #27, #20, and #29 continue independently from the same foundation baseline.
- **Parallel phase B:** #6 calibrates budgets using the stable representative fixtures produced by A; #7 validates those same routes for SEO/accessibility/content correctness.
- **Integration phase:** #14 validates the chosen package set and headers inside the actual Linux Docker runtime. Resolve native binary failures here rather than guessing from macOS.
- **Release gate:** merge only after the foundation dependency (#16) is integrated, exact-head CI passes, all accepted benchmark changes show a net benefit, and main governance protection (#3) is verified. No force push, bypass, or test weakening.

## 8. Open decisions and explicit non-goals

- **Do not add another HTML minifier** unless #25 demonstrates a repeatable reduction in Brotli/gzip bytes without semantic/accessibility/SEO regressions.
- **Do not add cssnano** unless #24 demonstrates a material net win over Lightning CSS.
- **Do not globally rename CSS classes.** Keep short names limited to CSS Modules.
- **Do not add direct Sharp** while Astro's resolved Sharp service works on all supported deployment targets.
- **Do not add Preact/React, Sass, analytics, a progress bar, service worker, or PWA by default.**
- **Do not add a paid CDN or hosted compression service.** Local Docker serving remains a first-class deployment target.
- **Do not equate Lighthouse TBT with INP** or lab results with CrUX field metrics.
- **Do not call WordPress integration complete** until #29 confirms the actual FastFeed content-source contract.

## 9. Source-of-truth tracking

- Foundation implementation and current dependency set: [PR #16](https://github.com/mojtaba-arvin/fastfeed/pull/16).
- Compatibility matrix and this migration record: [Issue #5](https://github.com/mojtaba-arvin/fastfeed/issues/5).
- Open benchmark/verification work: [#20](https://github.com/mojtaba-arvin/fastfeed/issues/20), [#24](https://github.com/mojtaba-arvin/fastfeed/issues/24), [#25](https://github.com/mojtaba-arvin/fastfeed/issues/25), [#26](https://github.com/mojtaba-arvin/fastfeed/issues/26), [#27](https://github.com/mojtaba-arvin/fastfeed/issues/27), and [#29](https://github.com/mojtaba-arvin/fastfeed/issues/29).
- Main governance enforcement: [Issue #3](https://github.com/mojtaba-arvin/fastfeed/issues/3).

Update this record only when a new exact-head benchmark or compatibility test changes a decision. Keep live task status in GitHub issues/PRs rather than copying transient CI status into this document.
