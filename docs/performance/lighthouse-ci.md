# Local Lighthouse CI

FastFeed uses `@lhci/cli@0.16.1` as a development-only tool. It is not imported by the website and adds no visitor JavaScript.

## Run locally

Run `npm ci`, then `npm run build`, then `npm run lhci` for mobile and `npm run lhci:desktop` for desktop. Run `npm run check:lighthouse-diagnostics` after both profiles to print per-sample request counts and Lighthouse server-response-time.

A compatible Chrome/Chromium installation is required. The default configuration uses Lighthouse's mobile preset; the desktop configuration explicitly uses the desktop preset. GitHub Actions verifies the runner's `google-chrome` binary before collecting reports.

## CI configuration

- Audits the production `dist/` directory, never the Astro dev server.
- Runs three mobile samples and three desktop samples using simulated throttling.
- Saves mobile Lighthouse HTML and JSON reports under `.lighthouseci/reports/` and desktop reports under `.lighthouseci/desktop-reports/`.
- Uses the filesystem upload target. No public report hosting, LHCI server, API key, GitHub App, or paid service is required.
- Uploads reports as a workflow artifact.
- Accessibility, best-practices, SEO, and browser console errors are blocking assertions; performance score and numeric timing/byte budgets begin as warnings until repeated runs establish variance.
- Prints request count and `server-response-time` for every Lighthouse JSON sample, split by mobile/desktop and route. Missing reports or missing audit metrics fail the diagnostics step.

## Initial assertions and diagnostics

- Accessibility, best-practices and SEO category scores: fail below 0.95.
- Browser console errors: fail.
- Performance category score: warning below 0.95.
- Mobile LCP: warning above 1.8 s; desktop LCP: warning above 1.2 s.
- CLS: warning above 0.05.
- TBT: warning above 100 ms.
- Mobile FCP: warning above 1.5 s; desktop FCP: warning above 1.0 s.
- Mobile Speed Index: warning above 2.0 s; desktop Speed Index: warning above 1.5 s.
- Total byte weight: warning above 500 KB.
- Request count: initial diagnostic warning above 30 requests per sample.
- Lighthouse `server-response-time`: initial diagnostic warning above 600 ms per sample.

Request count and lab server-response-time thresholds are deliberately warning-only until repeated exact-runner evidence supports a stable hard gate. Lighthouse server-response-time is a lab TTFB diagnostic; it is not field TTFB and neither it nor TBT should be labelled as INP. These thresholds do not replace field LCP/INP/CLS from CrUX and Search Console at p75 on mobile and desktop.

## Privacy and reproducibility

The filesystem target keeps reports within the CI workspace; only the configured workflow artifact is retained. Do not upload private preview content or authenticated pages. Keep the Lighthouse and Chrome versions, commit SHA, route, device profile, and report files together when comparing runs.


## Current deterministic diagnostic gate

The per-route Lighthouse diagnostic enforces a hard maximum of 30 network requests per sample. A route above that ceiling fails the Performance budgets job. The ceiling is an explicit engineering budget, not a claim about field Core Web Vitals.

Lab `server-response-time` remains warning-only above 600 ms while repeated-run variance is characterized on the GitHub-hosted runner. It is not field TTFB and must not be presented as a Core Web Vital. LCP, CLS and TBT remain Lighthouse lab metrics with their existing warning-only assertions until representative routes and repeated samples support defensible calibration.
