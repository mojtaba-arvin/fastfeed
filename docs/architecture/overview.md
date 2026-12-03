# Architecture overview

## Product and engineering objective

FastFeed is a performance-first, SEO-first, static-first publishing foundation. Loading speed, Core Web Vitals, crawlability, accessibility, low transfer size, and long-term maintainability are product requirements. They are verified continuously; they are not deferred polish.

## Architectural defaults

1. **Static HTML first.** Public content routes are prerendered at build time. Do not introduce server rendering, a runtime adapter, a database, or an edge runtime until a concrete product requirement proves it necessary.
2. **No browser JavaScript by default.** Astro components render to HTML and CSS. Client-side JavaScript is opt-in and must be justified by user value, tested for keyboard/accessibility behavior, and measured in the production bundle.
3. **Native platform before dependencies.** Prefer semantic HTML, modern CSS, browser APIs, Astro built-ins, and small TypeScript modules over packages.
4. **One owner per optimization stage.** Avoid overlapping HTML/CSS/JS minifiers, image optimizers, CSS frameworks, and SEO plugins.
5. **Content remains crawlable without JavaScript.** Core content, navigation, titles, canonical URLs, and structured metadata must be present in generated HTML.
6. **Performance budgets are architecture constraints.** New features must include their byte, request, CPU, layout, and caching costs.
7. **Accessible by construction.** Semantic landmarks, keyboard navigation, visible focus, contrast, reduced-motion support, and meaningful alternatives are mandatory.
8. **Reproducible and reviewable.** Lock dependency versions, automate checks, document decisions, and keep changes small enough to review.

## Initial project structure

- `src/pages/`: URL routes; keep route components thin.
- `src/layouts/`: shared document shell and metadata.
- `src/components/`: reusable presentation components (create only when reused).
- `src/content/`: validated editorial content collections (introduced with the content-model issue).
- `src/styles/`: minimal global and component styles.
- `public/`: immutable public assets only when they cannot be imported and fingerprinted.
- `docs/architecture/`: architecture and dependency decisions.
- `docs/performance/`: budgets, measurement methodology, and regressions.

## Rendering and deployment boundary

The initial target is static output. Build artifacts in `dist/` can be served by any standards-compliant static host or CDN. Hosting-specific adapters and runtime dependencies are deliberately excluded from the core.

A custom canonical origin must be configured before generating production canonical URLs and a sitemap. Do not use a placeholder production domain.

## Change process

Every architectural addition needs:
- a linked GitHub Issue;
- a short rationale and alternatives considered;
- current compatibility and maintenance evidence;
- before/after production build measurements;
- accessibility and SEO impact;
- a rollback/removal path.

See [Dependency policy](dependency-policy.md), [Compatibility matrix](compatibility-matrix.md), and [Performance contract](../performance/performance-contract.md).
