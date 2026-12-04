# CSS optimization pipeline

## Selected stages

1. Author small native CSS and Astro component styles.
2. Purge unused selectors with `@fullhuman/postcss-purgecss` in production only.
3. Minify the remaining CSS with Lightning CSS through Vite's `build.cssMinify`.
4. Let the delivery layer apply Brotli or gzip.
5. Measure each route and repeat visit; do not optimize raw bytes at the expense of transfer bytes or caching.

## Why this order

PurgeCSS removes selectors that are not referenced in scanned source files. Lightning CSS then performs syntax-aware minification and transforms. They perform different jobs, so they are not duplicate minifiers. Vite 7 defaults to esbuild for CSS minification; FastFeed explicitly selects Lightning CSS for comparison and measurement.

The full Lightning CSS transformer is not enabled. PostCSS remains the transformation engine so PurgeCSS can run in its supported plugin interface.

## Dynamic class safety

PurgeCSS cannot infer every class assembled at runtime or received from remote content. Any new dynamic class source must be:
- statically discoverable by the configured content globs, or
- added to a reviewed safelist, and
- covered by a production build fixture.

The current content globs include Astro, HTML, JS/JSX, TS/TSX, Markdown/MDX, and JSON in `src/` and `content/`. If a future CMS supplies HTML or class names at build time, the CMS content export must also be scanned or safelisted.

## Measurements required

For each representative page, record:
- CSS raw bytes;
- gzip bytes;
- Brotli bytes;
- number of emitted CSS files and requests;
- selectors before and after purge;
- browser screenshot/visual regression;
- build duration and memory;
- whether a selector was intentionally safelisted.

Compare three builds on the same runner and content fixture:
1. baseline Vite/esbuild with no purge;
2. Lightning CSS without purge;
3. PurgeCSS followed by Lightning CSS.

Do not claim improvement based on minified file size alone. Compressed transfer size and rendering correctness are the acceptance criteria.

## Class-name shortening

**Measured starter-page result:** replacing the readable CSS Module identifiers `wordmark` and `eyebrow` with `a` and `b` reduced the same HTML fixture from 2,951 to 2,925 raw bytes, 1,479 to 1,468 gzip bytes, and 1,097 to 1,085 Brotli bytes (26 / 11 / 12 bytes saved). Both variants were compressed with the same Node zlib settings. This confirms a small positive transfer saving, not a 1 KB reduction; the benefit may grow with more module classes and routes, but must be measured after caching.

The Gatsby plugin that shortened CSS class names has no safe global Astro drop-in. Class names may be referenced in markup, JS, remote CMS content, and CSS. Global renaming can break those contracts. CSS Modules can generate scoped names for isolated module imports, but their savings must be measured after Brotli because repeated long names compress well. Keep this as an experiment, not a project-wide default.
