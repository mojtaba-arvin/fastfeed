# Local Lighthouse CI

FastFeed uses `@lhci/cli@0.16.1` as a development-only tool. It is not imported by the website and adds no visitor JavaScript.

## Run locally

Run `npm ci`, then `npm run build`, then `npm run lhci` for mobile and `npm run lhci:desktop` for desktop.

A compatible Chrome/Chromium installation is required. The default configuration uses Lighthouse's mobile preset; the desktop configuration explicitly uses the desktop preset. GitHub Actions verifies the runner's `google-chrome` binary before collecting reports.

## CI configuration

- Audits the production `dist/` directory, never the Astro dev server.
- Runs three mobile samples and three desktop samples using simulated throttling.
- Saves mobile Lighthouse HTML and JSON reports under `.lighthouseci/reports/` and desktop reports under `.lighthouseci/desktop-reports/`.
- Uses the filesystem upload target. No public report hosting, LHCI server, API key, GitHub App, or paid service is required.
- Uploads reports as a workflow artifact.
- Accessibility, best-practices, SEO, and browser console errors are blocking assertions; performance score and numeric timing/byte budgets begin as warnings until repeated runs establish variance.

## Initial assertions

- Accessibility, best-practices and SEO category scores: fail below 0.95.
- Browser console errors: fail.
- Performance category score: warning below 0.95.
- Mobile LCP: warning above 1.8 s; desktop LCP: warning above 1.2 s.
- CLS: warning above 0.05.
- TBT: warning above 100 ms.
- Mobile FCP: warning above 1.5 s; desktop FCP: warning above 1.0 s.
- Mobile Speed Index: warning above 2.0 s; desktop Speed Index: warning above 1.5 s.
- Total byte weight: warning above 500 KB.

These are initial lab thresholds, not field Core Web Vitals. TBT is not INP. Field LCP/INP/CLS must be evaluated separately from CrUX and Search Console at the 75th percentile on mobile and desktop.

## Privacy and reproducibility

The filesystem target keeps reports within the CI workspace; only the configured workflow artifact is retained. Do not upload private preview content or authenticated pages. Keep the Lighthouse and Chrome versions, commit SHA, route, device profile, and report files together when comparing runs.
