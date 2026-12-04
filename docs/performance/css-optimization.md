# CSS optimization pipeline

## Selected stages

1. Author small native CSS and Astro component styles.
2. Purge unused selectors with `@fullhuman/postcss-purgecss@9.1.0` in production only.
3. Minify the remaining CSS with Lightning CSS 1.33.0 through Vite 8.4.1's `build.cssMinify`.
4. Let the delivery layer apply Brotli or gzip.
5. Measure each route and repeat visit; do not optimize raw bytes at the expense of transfer bytes or caching.

Astro 7.4.14 owns the framework build. PostCSS 8.5.34 remains the transformation engine so PurgeCSS can run in its supported plugin interface. The full Lightning CSS transformer is not enabled; Lightning CSS is selected as Vite's CSS minifier.

## Dynamic class safety

PurgeCSS cannot infer every class assembled at runtime or received from remote content. Any new dynamic class source must be:
- statically discoverable by the configured content globs, or
- added to a reviewed safelist, and
- covered by a production build fixture.

The production content globs include Astro, HTML, JS/JSX, TS/TSX, Markdown/MDX, and JSON in `src/` and `content/`. Build-time CMS exports must be scanned or safelisted. Runtime-only class names that are not present in the build input cannot be safely purged; either include a representative export or add an explicit, reviewed safelist entry.

Regression tests cover ordinary used/unused selectors, Astro `class:list` alternatives, classes assembled from source constants, Markdown/MDX content, JSON CMS exports, CSS custom properties, keyframes, Astro scope attributes, the explicit safelist, and deterministic CSS Module identifiers.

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
1. baseline Vite CSS minification with no purge;
2. Lightning CSS without purge;
3. PurgeCSS followed by Lightning CSS.

Do not claim improvement based on minified file size alone. Compressed transfer size and rendering correctness are the acceptance criteria. The starter currently contains little unused CSS, so meaningful PurgeCSS savings have not yet been established.

## Class-name shortening

The measured starter-page experiment changed readable CSS Module identifiers to short identifiers and saved 26 raw bytes, 11 gzip bytes, and 12 Brotli bytes (2,951/1,479/1,097 B versus 2,925/1,468/1,085 B). Both variants used the same Node compression settings. This is a small positive result, not a basis for global class rewriting.

The Gatsby plugin that shortened CSS class names has no safe global Astro drop-in. Class names may be referenced in markup, JS, remote CMS content, and CSS. Global renaming can break those contracts. Keep short names limited to Vite CSS Modules and accept them only when the compressed transfer saving and reference correctness are repeatable.
