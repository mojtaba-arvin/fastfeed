# HTML and class-name optimization experiments

## Baseline

Astro 6.4.8 currently runs `compressHTML: true`. This is the only production HTML compression stage. Do not install or activate `html-minifier-terser` until the benchmark below demonstrates additional compressed transfer savings and semantic safety.

## HTML minifier comparison

Compare:
1. Astro `compressHTML: true` only.
2. Astro output followed by `html-minifier-terser` 7.2.0 in an isolated branch (not a production dependency decision).

The second candidate was last published several years ago. Before adoption, inspect its transitive dependency graph, license, security advisories, maintenance status, and current Node 22 behavior.

Fixtures must include:
- Astro-generated script/style tags and module attributes;
- boolean and data attributes;
- SVG, inline JSON-LD and canonical/OG metadata;
- whitespace-sensitive inline text, pre/code/textarea;
- RTL Persian content and Unicode;
- forms, accessible labels and ARIA attributes;
- HTML comments used by integrations, if any.

Measure raw, gzip and Brotli bytes. Validate DOM equivalence, rendered screenshots, structured data and crawler-facing output. Keep minifyCSS/minifyJS disabled in the HTML minifier experiment because Lightning CSS and Terser already own those stages.

## CSS inlining comparison

Compare `inlineStylesheets: auto` with `never` across at least five routes and both cold and warm cache runs. Report:
- HTML bytes per route;
- shared CSS file bytes and request count;
- total cold transfer;
- total repeat-visit transfer after cache reuse;
- LCP and render-blocking behavior.

Do not infer that fewer requests always means faster: inline CSS is repeated in every HTML document, while external CSS can be cached across routes.

## Class-name shortening

The Gatsby global class-name plugins have no safe drop-in for Astro. CSS Modules can generate scoped names for module imports, but global rename passes can break markup, JS, CMS content and dynamic class construction.

FastFeed now tests `mini-css-class-name@0.16.0` on an isolated `.module.css` file. Compare the actual generated HTML/CSS after gzip/Brotli and repeated clean builds. A shorter raw class token is not accepted unless it reduces compressed transfer and preserves every selector reference. Do not use global CSS rewriting.
