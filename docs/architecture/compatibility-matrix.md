# Dependency and compatibility matrix

**Research snapshot:** 2026-12-26. Revalidate upstream documentation and package metadata before each upgrade. Astro foundation package manifest pins Astro 7.5.2; its managed Vite dependency resolves to 8.4.2. Sharp resolves to 0.35.6 on Node >=22.23.4.

| Layer | Selected baseline | Compatibility / evidence | Status |
| --- | --- | --- | --- |
| Runtime | Node.js >=22.23.4 | Satisfies Astro 7.5.2 and PurgeCSS 9.1.0 Node engine requirements. | Selected |
| Framework | Astro 7.5.2 pinned and locked | Exact resolved version is in package-lock; Vite is managed by Astro. | Selected |
| Bundler | Vite 8.4.2 resolved by Astro 7.5.2 | Astro-managed; do not install/pin a second Vite. | Selected |
| Language | TypeScript strictest preset | Astro strictest config; no browser runtime cost. | Selected |
| Package manager | npm | Lockfile is committed; CI uses npm ci. | Selected |
| HTML whitespace compression | Astro compressHTML | Native transform; no second HTML minifier installed. | Selected |
| CSS unused-selector removal | @fullhuman/postcss-purgecss 9.1.0 | PostCSS 8 plugin, Node >=22.12; dev-only. Dynamic classes and Astro scope selectors are protected/tested. | Production build and exact-head CI verified |
| CSS Module class names | mini-css-class-name 0.16.0 | Zero-dependency MIT generator used through Vite css.modules.generateScopedName in production; limited to .module.css imports. Small upstream adoption means keep the integration isolated and covered by deterministic tests. | Regression tests and exact-head output checks verified |
| CSS minification | lightningcss 1.33.0 | Vite 8 uses Lightning CSS by default; FastFeed explicitly pins 1.33.0. Native package binaries require Linux/Docker verification. MPL-2.0. | Installed/configured; exact-head CI verified |
| JS minification | terser 5.51.4 | Vite 8 supports minify=terser; configured for 3 compression passes, console/debugger removal. BSD-2-Clause. | Installed/configured; no JS bundle currently to measure |
| esbuild | 0.28.2 | Dev optional peer | Pinned above Vite 8's optional peer range to avoid npm resolving the vulnerable 0.27.x/0.28.0 versions. Not selected as the production minifier. MIT. | Installed |
| PostCSS | 8.5.35 | Explicit dev peer, same version already resolved in Astro/Vite graph. | Installed |
| Lab performance audits | @lhci/cli 0.18.0 | Dev-only Lighthouse CI; Node >=22.19, three mobile + three desktop samples, local Chrome and filesystem reports; no external report service. Its transitive tree emits deprecation warnings for inflight, rimraf 3 and glob 7; full npm audit passes, but monitor upstream maintenance. | Installed/configured; exact-head CI verified |
| Image service | Astro Image/Picture + Sharp 0.35.6 | Sharp is already resolved as Astro's optional dependency; do not duplicate it. | Synthetic raster fixtures and output checks verified; licensed editorial-photo review is optional when content is supplied. |
| Sitemap | @astrojs/sitemap 3.7.8 | Version from Astro 7.5.2 release tag; official integration. Enabled only with real SITE_URL. | Installed; canonical origin pending |
| UI islands | None | Add official @astrojs/preact only for a proven interactive requirement. | Deferred |
| Analytics | None | CrUX/Search Console field data first; no third-party JS by default. | Excluded |
| Browser testing | puppeteer-core 26.3.0 | Dev-only browser automation using the runner-provided Chrome binary. | Installed/configured; exact-head CI verified |
| Performance audit | Lighthouse CI | Dev-only; collect repeated production-build samples before blocking score gates. | Configured; exact-head CI verified |
| Delivery compression | Brotli/Gzip at CDN or server | Separate from build minification; verify actual Content-Encoding and cache headers. | Docker gzip configured; Brotli/CDN verification pending |
| Deployment | Static host/CDN | No server adapter required for current static output. | Selected |

## phdnews optimization capability mapping

The full 23-plugin inventory and Astro equivalents are documented in [phdnews optimization port](phdnews-optimization-port.md). Key decisions:

- Gatsby PurgeCSS -> PostCSS PurgeCSS.
- Gatsby minify HTML -> Astro compressHTML.
- Gatsby remove console -> Terser drop_console/drop_debugger.
- Gatsby no sourcemaps -> build.sourcemap=false.
- Gatsby split CSS -> Vite CSS code splitting.
- Gatsby Sharp/image plugins -> Astro image service using already-resolved Sharp.
- Gatsby sitemap + advanced sitemap -> one official @astrojs/sitemap integration.
- Gatsby preconnect/DNS and font FOUT plugins -> native markup/CSS, only when measured.
- Gatsby class-name plugins -> no global rename; CSS Modules shortening remains a separate experiment.

## Compatibility and conflict notes

- Astro integrations use the Astro integration API. Prefer official integrations and check the package version against the exact Astro release line.
- Do not install a second Vite version.
- PostCSS PurgeCSS is the selector-removal stage; Lightning CSS is the final CSS minifier. Keep Vite's experimental full Lightning CSS transformer disabled while PostCSS is in use.
- Vite 8 defaults to Lightning CSS for CSS minification; FastFeed pins the same version explicitly. Do not also run cssnano or a second CSS minifier.
- Vite 8 defaults to Oxc JS minification; FastFeed selects Terser 5.51.4 to prioritize compressed output size and pins esbuild 0.28.2 only to satisfy the optional peer safely. It is build-only and does not add visitor JavaScript. No JS bytes are saved on a page that emits no JS.
- PurgeCSS cannot reliably infer arbitrary runtime/CMS-generated classes. Maintain a safelist and regression fixtures; never merge a purge change based only on smaller CSS.
- Sharp has native platform binaries. Verify both the CI Linux image and Docker build image; do not assume macOS success proves Linux compatibility.
- @astrojs/sitemap must receive the real canonical origin. It is disabled until SITE_URL is set.
- Compression at the HTTP delivery layer (Brotli/Gzip) is separate from build-time minification.
- Do not stack HTML minifiers. Astro compressHTML is the selected baseline; html-minifier-terser is only a comparison candidate pending maintenance and semantic-safety review.

## Primary sources

- [Astro 7.5.2 package manifest](https://github.com/withastro/astro/blob/astro@7.5.2/packages/astro/package.json)
- [Astro 7.5.2 sitemap integration manifest](https://github.com/withastro/astro/blob/astro@7.5.2/packages/integrations/sitemap/package.json)
- [Astro 7 image optimization](https://docs.astro.build/en/guides/images/)
- [Astro 7 configuration reference](https://docs.astro.build/en/reference/configuration-reference/)
- [Vite 8 build options](https://v8.vite.dev/config/build-options)
- [Vite 8 shared options](https://v8.vite.dev/config/shared-options)
- [PurgeCSS PostCSS plugin](https://www.purgecss.com/plugins/postcss)
- [PurgeCSS requirements](https://www.purgecss.com/getting-started)
- [Lightning CSS](https://lightningcss.dev/)
- [Terser](https://terser.org/)
- [Astro sitemap](https://docs.astro.build/en/guides/integrations-guide/sitemap/)

## Validation still required

The package lock proves resolution, not behavior. Exact-head CI for PRs #124–#128 passed governance, production build, Docker smoke, CSS pipeline benchmark, semantic HTML, output budgets, commit-message policy, and npm dependency audit. Continue requiring those checks on every future dependency PR. Review transitive licenses and advisories on each dependency update.
