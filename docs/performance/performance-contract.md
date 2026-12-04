# Performance and search-quality contract

## Mission

FastFeed treats page speed, low resource cost, search crawlability, and user experience as release requirements. The project aims to outperform generic starter sites through architecture, not a pile of optimization plugins.

## Google-aligned user experience targets

Google's current Core Web Vitals "good" thresholds are measured at the 75th percentile of real visits, segmented by mobile and desktop:

| Metric | Good threshold | FastFeed internal stretch target |
| --- | ---: | ---: |
| Largest Contentful Paint (LCP) | <= 2.5 s | <= 1.8 s |
| Interaction to Next Paint (INP) | <= 200 ms | <= 150 ms |
| Cumulative Layout Shift (CLS) | <= 0.1 | <= 0.05 |

Field data (CrUX / Search Console) is the authoritative user-experience outcome. Lighthouse and CI browser runs are diagnostic lab data, not a replacement for field percentiles. Lab Total Blocking Time is a useful INP diagnostic proxy but must never be reported as field INP.

## Initial engineering budgets (to be calibrated)

These are project guardrails, not measured current results. Tune only with recorded evidence and an explicit issue.

| Resource | Initial target |
| --- | ---: |
| First-party client JavaScript on static content routes | 0 bytes |
| CSS per route, compressed | <= 20 KB |
| Initial HTML, compressed | <= 50 KB |
| Above-the-fold image transfer | <= 250 KB |
| Font transfer on first view | 0 KB preferred; <= 100 KB only with demonstrated value |
| Initial viewport transfer (HTML + CSS + JS + images + fonts) | <= 500 KB |
| Critical-path third-party requests | 0 |
| Layout shift from media | 0 (reserve intrinsic dimensions / aspect ratio) |

A page that genuinely requires interaction may spend a documented JavaScript budget, but the default remains zero client JS. Track request count and long tasks as well as bytes.

## Implementation rules

- Prerender public routes. Do not ship client-side rendered primary content.
- Avoid hydration unless an interaction cannot be delivered with native HTML/CSS.
- Use responsive images with explicit dimensions, modern formats where supported, and lazy-load below-the-fold media.
- Do not lazy-load the actual LCP image; prioritize it only after confirming it is the LCP element.
- Use system fonts by default; self-host and subset fonts only when typography value justifies the transfer.
- Avoid layout shifts: reserve dimensions for images, embeds, ads, and dynamic content.
- Keep critical CSS small; avoid global CSS frameworks and unused styles.
- Keep third-party scripts out of the critical path. Prefer removal over deferral or worker relocation.
- Use long-lived immutable caching for fingerprinted assets and suitable HTML caching at the edge.
- Enable Brotli or Gzip at the delivery layer and verify actual content-encoding headers; HTML minification does not replace transport compression.
- Keep metadata and primary links in generated HTML.

## Verification model

1. Build the production site.
2. Measure representative routes on mobile and desktop using Lighthouse CI and browser automation.
3. Record LCP, CLS, TBT, accessibility, SEO, best practices, transfer bytes, request count, JS/CSS sizes, and screenshots/traces.
4. Compare exact PR head against a stable baseline.
5. Treat noisy metrics as informational until variance is characterized; enforce deterministic byte budgets first.
6. After release, monitor CrUX / Search Console field data and investigate p75 regressions.

Issue #6 owns the automated measurement pipeline and budget calibration. No performance score or Core Web Vitals pass is claimed by this document.
