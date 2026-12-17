# Production field-evidence runbook

## CrUX collection

The `Field Core Web Vitals` workflow is a manual, read-only collection job. Configure the repository Actions secret `CRUX_API_KEY`, then dispatch the workflow with a public production HTTPS article URL. It records URL-level and origin-level PHONE/DESKTOP reports separately and retains the raw JSON as a 90-day workflow artifact.

The workflow does not publish secrets, does not add client analytics, and does not make CrUX credentials a build dependency. A report with `insufficient_data`, `partial`, or `scope_mismatch` is not a pass. Repeat collections across the returned 28-day rolling period before calibrating release gates.

## Search Console evidence

From the verified Google Search Console property, export the Core Web Vitals report for mobile and desktop. Preserve property, export date, device, URL-group status/severity, and affected URL groups. Do not copy group-level status into numeric CrUX p75 fields. Correlate representative URLs through the collector above.

OpenSEO can read connected Search Console data, but the account must be connected and the selected property verified before data can be used as evidence. Do not infer the production domain or property from repository metadata; this repository currently has no homepage, GitHub Pages site, or published release.

## Acceptance

The tooling work tracked by Issue #20 is complete and #20 is closed. The optional owner-operated production audit was separately closed as not planned in Issue #90. This is not a software-completion gate. No production CrUX query or Search Console export has been performed, and no field-data pass is claimed. If a production audit is explicitly prioritized later, reopen or create a new tracking item only after the operator-controlled URL, secret, and verified Search Console property are available.
