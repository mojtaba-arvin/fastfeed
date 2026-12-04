# HTML and class-name optimization experiments

## Current baseline

FastFeed uses Astro 7.4.14 with `compressHTML: true`, Vite 8.4.1, Lightning CSS 1.33.0 for CSS minification, and Terser 5.51.4 for JavaScript minification. Astro's HTML compression is the only production HTML minification stage. Do not install or activate `html-minifier-terser` until a representative benchmark demonstrates additional compressed transfer savings and semantic safety.

The starter currently emits zero browser JavaScript. No JavaScript minification saving is claimed.

## HTML minifier comparison

Compare:
1. Astro `compressHTML: true` only.
2. Astro output followed by `html-minifier-terser` 7.2.0 in an isolated experiment, without adding it to the production dependency graph.

Before considering the second candidate, inspect its maintenance status, transitive dependency graph, license, security advisories, and current Node 22 behavior.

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
