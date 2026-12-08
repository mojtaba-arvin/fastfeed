# Field Core Web Vitals collection

FastFeed keeps deterministic build budgets, Lighthouse lab diagnostics, and real-user field data separate. This guide describes the optional field-data path; it does not add visitor-side analytics or make external credentials a build requirement.

## Chrome UX Report (CrUX) API

The repository includes a dependency-free Node.js collector for the CrUX API. It records the 75th-percentile (p75) values for:

- LCP (`largest_contentful_paint`, milliseconds)
- INP (`interaction_to_next_paint`, milliseconds)
- CLS (`cumulative_layout_shift`, unitless)
- TTFB (`experimental_time_to_first_byte`, milliseconds; diagnostic only, not a Core Web Vital)

The collector deliberately does not convert TBT into INP and does not infer a Core Web Vitals pass/fail assessment.

### Prerequisites

1. In Google Cloud Console, enable the Chrome UX Report API for a project and create an API key.
2. Keep the key in an environment variable or an approved secret store. Never commit it, put it in a command-line argument, or include it in a report.
3. Query a public, crawlable HTTPS URL or its origin. Do not include credentials, query parameters, fragments, authenticated pages, or private preview URLs.

### URL-level and origin-level queries

Run each device profile separately. CrUX uses `PHONE` for mobile and `DESKTOP` for desktop.

```sh
export CRUX_API_KEY='your-api-key'
node scripts/measure_crux.mjs --url https://www.example.com/articles/example/ --form-factor PHONE
node scripts/measure_crux.mjs --url https://www.example.com/articles/example/ --form-factor DESKTOP
```

For a separate origin-level observation:

```sh
node scripts/measure_crux.mjs --origin https://www.example.com --form-factor PHONE
node scripts/measure_crux.mjs --origin https://www.example.com --form-factor DESKTOP
```

To retain a report, use a new output path (the command refuses to overwrite an existing file):

```sh
node scripts/measure_crux.mjs --url https://www.example.com/articles/example/ --form-factor PHONE --output evidence/crux-url-phone.json
```

The report records the requested scope, form factor, the key and form factor returned by CrUX, any URL normalization details, the collection period, and each available p75 value. The API key is not copied into the report. A `404` or a successful response without a record is reported as `insufficient_data`; a response with only some metrics is `partial`; a response whose returned URL/origin or form factor does not match the request is `scope_mismatch` and its metrics are withheld. None of these states is a pass. Other HTTP failures exit non-zero.

URL and origin requests are explicit and independent. If a URL has insufficient data, query its origin separately and label the result as origin-level. Never copy origin-level p75 values into a URL-level record or imply that the origin represents every route equally.

The CrUX API uses a 28-day rolling aggregation window and updates daily; its returned first/last dates are retained in the report. A newly launched URL may have less than 28 days of data. This is trailing field data, not a synthetic CI run. Retain the report with its source commit, query scope, form factor, and retrieval timestamp when comparing observations. Repeat observations over time; do not treat one retrieval as a stable regression or improvement.

## Google Search Console corroboration

For a verified Search Console property:

1. Open the Core Web Vitals report and inspect mobile and desktop separately.
2. Export the available URL-group details and retain the export date, property, report device, affected URL groups, and the report's status/severity.
3. Keep the Search Console grouping/status distinct from exact URL-level CrUX API p75 values. The report is useful for finding affected groups and trends; do not invent numeric p75 values from a group status.
4. Where a group is actionable, query representative public URLs and the origin separately through the CrUX collector above.
5. Record insufficient-data groups explicitly. Missing field data is not a pass.

Search Console access requires the operator's verified property and account permissions. It is not required for local development or CI, and no credentials are stored in this repository.

## Interpretation and release gates

Use Google's field thresholds at p75 as the reference: LCP good at 2.5 seconds or less, INP good at 200 ms or less, and CLS good at 0.1 or less. TTFB is useful diagnostic context but is not one of the three Core Web Vitals. Keep field observations separate from Lighthouse lab LCP, CLS, and TBT.

Do not turn this optional collector into a CI hard gate until the site has sufficient real-user data, repeated collection windows, representative route coverage, and a documented variance/decision policy. The script's automated tests use mocked responses; they do not claim that FastFeed has real CrUX traffic or field measurements.

## References

- [Chrome UX Report API](https://developer.chrome.com/docs/crux/api/)
- [Google's CrUX and PageSpeed Insights measurement guide](https://developers.google.com/codelabs/chrome-web-vitals-psi-crux)
- [About PageSpeed Insights and field data](https://developers.google.com/speed/docs/insights/v5/about)
- [Core Web Vitals thresholds](https://web.dev/articles/vitals)


## Repeatable four-query collection

Run the complete four-query collection locally with one command. This is the same collector invoked by the GitHub Actions workflow; it requires only Node.js and the operator-provided environment variable, and it writes four raw JSON reports plus a manifest into a new output directory:

```bash
CRUX_API_KEY='…' node scripts/collect_crux_evidence.mjs --url https://www.example.com/articles/example/ --output-dir evidence/crux/manual-run-01
```

Prefer exporting `CRUX_API_KEY` in the shell or injecting it through a secret manager instead of placing it in shell history. Never commit it, put it in a URL, or pass it as a command-line argument.

The manifest is marked `available` only when all four URL/origin and PHONE/DESKTOP reports are available. Partial, insufficient-data, and scope-mismatch responses remain explicitly `incomplete`; they are not converted into passes. The collector refuses to overwrite existing report files. Choose a new output directory for each run.

For a single-scope diagnostic, run each device profile separately. CrUX uses `PHONE` for mobile and `DESKTOP` for desktop.
