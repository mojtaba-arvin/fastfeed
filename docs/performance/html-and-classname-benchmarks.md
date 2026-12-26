# HTML and class-name optimization experiments

## Current baseline

The current framework baseline is Astro 7.5.2 with `compressHTML: true` and Vite 8.4.2, plus Lightning CSS 1.33.0 for CSS minification and Terser 5.51.4 for JavaScript minification. The starter-route byte measurements below are historical measurements from the earlier Astro 7.4.14 / Vite 8.4.1 baseline, not a post-upgrade comparison. Astro's HTML compression is the only production HTML minification stage. Do not install or activate `html-minifier-terser` until a representative benchmark demonstrates additional compressed transfer savings and semantic safety.

The starter currently emits zero browser JavaScript. No JavaScript minification saving is claimed.

## HTML minifier comparison

Compare:
1. Astro `compressHTML: true` only.
2. Astro output followed by the maintained `html-minifier` package in an isolated experiment, without adding it to the production dependency graph.

### Security and maintenance review

- **Rejected: `html-minifier-terser@7.2.0`.** It is MIT-licensed, has seven direct runtime dependencies, declares Node `^14.13.1 || >=16.0.0`, and its last published npm release is approximately four years old. More importantly, the package maintainer reports in [terser/html-minifier-terser#242](https://github.com/terser/html-minifier-terser/issues/242) that every release from 5.0.0 through 7.2.0 is affected by quadratic ReDoS in custom-fragment handling under default options. Do not install or run this release in public PR CI against contributor-controlled HTML.
- **Candidate only: `html-minifier@5.5.2`.** This is the current maintained package name/successor, MIT-licensed, ESM-only, requires Node `>=22.13`, has six direct runtime dependencies, and was published on 2026-12-03. The related [GHSA-9wmg-23wv-h297](https://github.com/advisories/GHSA-9wmg-23wv-h297) is fixed from `html-minifier@5.0.1` onward, so 5.5.2 is beyond the affected range.
- FastFeed's benchmark workflow pins Node `22.23.4`, which satisfies the candidate's engine requirement. The application package supports Node `>=20`; therefore keep this candidate out of the main `package.json` and lockfile. If selected, install it only in an isolated benchmark step pinned to Node 22.23.4.
- The exact 5.5.2 transitive dependency/license inventory and a fresh audit of its complete dependency graph are still required before installation. No package has been installed or added.
- Any isolated run must bound fixture/input size and execution time, use strict custom-fragment handling and `maxInputLength` where supported, and compare semantic output. A secure package version is not a reason to run unbounded minification on untrusted input.

References: [html-minifier-terser npm package](https://www.npmjs.com/package/html-minifier-terser), [html-minifier npm package](https://www.npmjs.com/package/html-minifier), [maintainer ReDoS report](https://github.com/terser/html-minifier-terser/issues/242), and [GitHub security advisory](https://github.com/advisories/GHSA-9wmg-23wv-h297).

Fixtures must include:
- Astro-generated script/style tags and module attributes;
- boolean and data attributes;
- SVG, inline JSON-LD and canonical/OG metadata;
- whitespace-sensitive inline text, pre/code/textarea;
- RTL Persian content and Unicode;
- forms, accessible labels and ARIA attributes;
- HTML comments used by integrations, if any.

Measure raw, gzip and Brotli bytes. Validate DOM equivalence, rendered output, structured data and crawler-facing output. Keep CSS and JavaScript minification disabled in the HTML-minifier experiment because Lightning CSS and Terser already own those stages.

## CSS inlining comparison

Compare Astro/Vite `inlineStylesheets: auto` with `never` across at least five representative routes and both cold and warm cache runs. The current production configuration is `never`, which keeps fingerprinted CSS as independently cacheable assets for the Nginx delivery contract.

Report:
- HTML bytes per route;
- shared CSS file bytes and request count;
- total cold transfer;
- total repeat-visit transfer after cache reuse;
- LCP and render-blocking behavior;
- exact browser, runner, route and commit.

Do not infer that fewer requests always means faster: inline CSS is repeated in every HTML document, while external CSS can be cached across routes. The current single starter route is insufficient to declare a winner across editorial pages.

## Class-name shortening

The Gatsby global class-name plugins have no safe drop-in for Astro. CSS Modules can generate scoped names for module imports, but global rename passes can break markup, JS, CMS content and dynamic class construction.

FastFeed limits `mini-css-class-name@0.16.0` to Vite CSS Modules. The starter experiment saved 26 raw bytes, 11 gzip bytes and 12 Brotli bytes (2,951/1,479/1,097 B versus 2,925/1,468/1,085 B) under the same Node compression settings. This is a small positive starter-fixture result, not evidence for global rewriting or a multi-route benefit.

Compare actual generated HTML/CSS after gzip/Brotli and repeated clean builds. Accept shorter identifiers only when compressed transfer improves and every selector reference remains correct.

## Decision rule

Do not add another HTML minifier or alter stylesheet inlining defaults until the experiment is repeatable on representative article, listing, and image-heavy routes. Keep all measurements tied to exact tool versions and commit SHA. No candidate is accepted based on raw bytes alone.


## Astro stylesheet inlining comparison

The production default remains inlineStylesheets = never. The build accepts the benchmark-only FASTFEED_INLINE_STYLESHEETS override with exactly two values: auto and never; an unknown value fails the build. No production default changes as a result of a benchmark.

Run npm run benchmark:html to build both modes with identical readable CSS Module names and PurgeCSS disabled, then compare every generated HTML route (excluding error pages). The source-pinned report is written to artifacts/html-pipeline-benchmark.json and includes:

- Per-route HTML and linked-CSS raw, gzip, and Brotli byte counts
- Stylesheet link count (including external links), external stylesheet link count, unique local CSS asset count, and inline style block count
- Site-wide cold traversal and warm repeat traversal estimates
- Source SHA, Node/Astro versions, platform, and build duration for each mode

The cache estimate reuses only fingerprinted CSS asset URLs across route visits. It deliberately does not simulate HTML revalidation/304 response sizes, browser paint/hydration, or real network timing; those require a separate browser run. The report never selects a winner automatically. Fewer than five generated representative routes yields insufficient_route_coverage; five or more routes still yields browser_validation_required until semantic, SEO, accessibility, and browser behavior are checked.

The experiment adds no package dependency and does not install or run an HTML minifier. The separate html-minifier@5.5.2 candidate remains uninstalled until its complete transitive dependency/license inventory and fresh security audit are approved.