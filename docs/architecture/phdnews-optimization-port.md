# Porting the phdnews optimization stack to FastFeed

**Research snapshot:** 2026-12-03. Source inventory: `p1458/phdnews`, `gatsby-site/package.json` and `gatsby-site/gatsby-config.js` on `main`. FastFeed baseline resolved from its committed lockfile: Astro 7.4.14, Vite 8.4.1, Sharp 0.35.6, PostCSS 8.5.34.

The goal is to preserve useful optimization capabilities, not copy Gatsby-specific packages into Astro. Gatsby plugins and Astro integrations run in different build pipelines; a package name match does not establish compatibility.

## Optimization plugin mapping

| phdnews capability/package | FastFeed equivalent | Decision |
| --- | --- | --- |
| `gatsby-plugin-purgecss` | `@fullhuman/postcss-purgecss@9.1.0` | Installed as dev-only PostCSS transform. Production build scans Astro, TS/JS, Markdown and content source. Dynamic CMS/runtime classes must be safelisted and tested. |
| `gatsby-plugin-mini-css-class-name` | `mini-css-class-name@0.16.0` via Vite CSS Modules | Installed. Uses the same minimal-name generator only for `.module.css` imports; Vite rewrites the module mapping and CSS together. It does not rename global or Astro component-scoped selectors. |
| `gatsby-plugin-minify-classnames` | No safe global drop-in | Disabled in the phdnews config itself; no direct port. Measure gzip/Brotli before considering short identifiers. |
| `gatsby-plugin-minify-html` | Astro `compressHTML: true` | Native Astro transform selected. Do not stack another HTML minifier before a before/after benchmark proves additional savings and semantic safety. |
| `gatsby-plugin-no-sourcemaps` | Vite/Astro `build.sourcemap: false` | Native build setting. No package required. |
| `gatsby-plugin-remove-console` | Terser `drop_console` and `drop_debugger` | `terser@5.51.4` installed as dev-only; configured for production JS chunks. It adds no visitor runtime dependency. |
| `gatsby-plugin-split-css` | Vite CSS code splitting | Native Vite behavior; do not install another splitter. Validate emitted CSS per route before changing defaults. |
| `gatsby-plugin-sharp`, `gatsby-transformer-sharp`, `gatsby-plugin-image` | Astro `astro:assets`, `Image`, `Picture`, Sharp service | Sharp 0.35.6 is already present in Astro 7.4.14's optional dependency resolution. Do not add a second image pipeline or duplicate Sharp version. |
| `gatsby-plugin-sass` | Native CSS first | Sass not installed. Add only if the content/design system proves it materially improves maintainability without increasing shipped CSS. |
| `gatsby-plugin-preconnect`, local DNS prefetch plugin | Native `rel=preconnect` / `dns-prefetch` links | Add only for origins used on the critical path. Unused hints create connection work and do not improve local assets. |
| `gatsby-plugin-prevent-font-fout` | Self-hosted WOFF2, subsets, `font-display`, carefully selected preload | No runtime plugin. Prefer system fonts until brand typography has a measured value. |
| `gatsby-plugin-sitemap`, `gatsby-plugin-advanced-sitemap` | `@astrojs/sitemap@3.7.7` | Installed; one generator only. Version 3.7.7 is sourced from the Astro 7.4.14 release tag. Enabled only when `SITE_URL` is set. Unused sitemap namespaces are disabled to avoid XML bloat. |
| `gatsby-plugin-robots-txt` | Static `public/robots.txt` or generated Astro endpoint | No extra package. Sitemap URL must use the real canonical origin. |
| `gatsby-plugin-csp` | CDN/reverse-proxy response headers | Configure at delivery layer; do not confuse HTML meta policy with a complete HTTP header policy. |
| `gatsby-plugin-manifest` | Static Web App Manifest and optimized icon assets | Native static files; no runtime JS or plugin needed. |
| `gatsby-plugin-offline` | Optional hand-authored service worker only if offline behavior is a product requirement | Not enabled by default. Cache invalidation and stale-content bugs can harm correctness and user experience. |
| `gatsby-plugin-remove-generator` | Verify generated HTML | No package until an actual unwanted generator tag is observed. |
| `gatsby-plugin-preact` | `@astrojs/preact` only for justified islands | Not installed. Astro-native HTML is zero-hydration default. |
| `gatsby-plugin-react-helmet` | Astro layout head | Native component metadata; no React runtime. |
| `gatsby-plugin-wpgraphql-seo` | Typed metadata in Astro layouts/content + JSON-LD | No WordPress-specific package. Validate canonical, robots, Open Graph, and structured data in generated HTML. |
| `gatsby-plugin-clarity`, `gatsby-plugin-google-analytics` | No default equivalent | Excluded from the critical path. Use field CrUX/Search Console data; any optional analytics requires a separate privacy/performance decision. |
| `gatsby-plugin-nprogress` | Native navigation and browser behavior | Not ported; a loading bar adds JavaScript and can create layout/interaction work. |
| `gatsby-plugin-dynamic-feed` | Static Astro endpoint generating RSS/Atom | No plugin required. Keep feed generation build-time. |
| `gatsby-source-wordpress`, `gatsby-source-filesystem` | Astro content collections/loaders and local assets | WordPress source is not applicable; local content uses Astro's content/data model. |
| `gatsby-plugin-catch-links` | Native anchors and browser navigation | No client-side router or interception by default. |

## Selected optimization toolchain

| Package/tool | Exact version | Type | Purpose / compatibility |
| --- | ---: | --- | --- |
| Astro | 7.4.14 pinned | Build framework | Exact release pin; Vite 8.4.1 is managed transitively by Astro. |
| `@fullhuman/postcss-purgecss` | 9.1.0 | Dev | PostCSS 8 plugin; Node >=22.12, compatible with FastFeed Node >=22.23.4. |
| `postcss` | 8.5.34 | Dev peer | Explicit PostCSS peer for PurgeCSS; same version already resolved by the Astro/Vite graph. |
| `lightningcss` | 1.33.0 | Dev | Vite 8 CSS minifier selected via `build.cssMinify: "lightningcss"`; native binary packages require clean Linux/Docker verification. MPL-2.0. |
| `terser` | 5.51.4 | Dev | Vite JS minifier selected via `build.minify: "terser"`; production compression drops console/debugger and uses three compression passes. BSD-2-Clause. |
| `@astrojs/sitemap` | 3.7.7 | Dev integration | Built from the Astro 7.4.14 release line; no duplicate sitemap generator. MIT. |
| Sharp | 0.35.6 resolved | Optional Astro dependency | Already in lockfile; Apache-2.0. Used by Astro's default local image service. |

All these packages are build-time dependencies. None is imported into a browser entry point by this setup. Their effect on build reliability and output bytes still requires exact-head CI and representative content fixtures.

## Known conflict and failure modes

1. **PurgeCSS and dynamic class names:** string construction, remote CMS HTML, class names from API data, and runtime state can evade static extraction. Add a safelist and a regression fixture whenever such a class is introduced. Never suppress a purge warning without proving the selector is unused.
2. **PurgeCSS and Astro scoped CSS:** Astro-generated scope attributes and component selectors must survive production CSS processing. Verify a production build and browser rendering for every component style pattern before merge.
3. **Lightning CSS and PostCSS:** keep PostCSS as the CSS transformation stage for PurgeCSS; Lightning CSS is selected as the final Vite CSS minifier. Do not enable Vite's experimental full Lightning CSS transformer at the same time without a separate compatibility test.
4. **Terser and console removal:** `drop_console` also removes error/warn calls. Production code must not rely on console output for user-visible behavior or diagnostics. Server-side operational logging policy is separate.
5. **Sitemap and canonical origin:** no sitemap is generated unless `SITE_URL` is a real deployment origin. Do not ship placeholder URLs.
6. **Sharp and container platforms:** Sharp contains native binaries. Verify Linux glibc and Linux musl builds if both Debian and Alpine build containers are used.
7. **Minifier overlap:** Astro HTML compression, PurgeCSS, Lightning CSS, and Terser each own a distinct stage. Do not add cssnano, esbuild CSS minification, another HTML minifier, or another JS minifier in parallel without an isolated comparison.
8. **Compression:** Brotli/Gzip is HTTP content encoding at the server/CDN. It is not a substitute for minification and must be verified from response headers.

## Deferred experiments

- Compare Lightning CSS and esbuild CSS output on representative content and record raw, gzip and Brotli bytes.
- Compare Terser against the Vite 8 Oxc default on representative interactive chunks; no JS means no measurable visitor benefit today.
- Benchmark PurgeCSS savings and visual correctness with Astro scoped styles, dynamic classes, Markdown and CMS fixtures.
- Compare CSS Modules short identifiers against ordinary scoped/global classes after Brotli; do not globally rename classes.
- Compare Astro `compressHTML` against `html-minifier-terser` without stacking the latter by default. The current html-minifier-terser release is old enough to require a maintenance/security review.
- Compare inline CSS (`auto`) against external cached CSS (`never`) over multiple routes and repeat visits.
- Measure AVIF/WebP responsive image variants and build cost using real editorial image fixtures.
- Compare Brotli and gzip from the actual deployment server/CDN, not only local files.

## Upstream references

- [Astro 7.4.14 package manifest](https://github.com/withastro/astro/blob/astro@7.4.14/packages/astro/package.json)
- [Astro 7.4.14 sitemap integration manifest](https://github.com/withastro/astro/blob/astro@7.4.14/packages/integrations/sitemap/package.json)
- [Astro image optimization](https://v6.docs.astro.build/en/guides/images/)
- [Astro 7 configuration reference](https://docs.astro.build/en/reference/configuration-reference/)
- [Vite 8 build options](https://v8.vite.dev/config/build-options)
- [Vite 8 shared CSS options](https://v8.vite.dev/config/shared-options)
- [PurgeCSS PostCSS plugin](https://www.purgecss.com/plugins/postcss)
- [PurgeCSS requirements](https://www.purgecss.com/getting-started)
- [Lightning CSS](https://lightningcss.dev/)
- [Terser](https://terser.org/)
- [Astro sitemap](https://docs.astro.build/en/guides/integrations-guide/sitemap/)
