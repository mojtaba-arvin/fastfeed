#!/usr/bin/env python3
"""Report Lighthouse lab diagnostics and publish exact-run machine-readable evidence.

These diagnostics are not field Core Web Vitals. Request count is a hard budget;
lab server-response-time remains a warning and is not field TTFB.
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPORT_DIRS = (ROOT / ".lighthouseci/reports", ROOT / ".lighthouseci/desktop-reports")
OUTPUT_PATH = ROOT / ".lighthouseci/performance-diagnostics.json"
MAX_REQUESTS_HARD_LIMIT = 30
MAX_TTFB_WARNING_MS = 600


def collect(report_dirs: tuple[Path, ...] | None = None) -> list[dict[str, object]]:
    if report_dirs is None:
        report_dirs = REPORT_DIRS
    reports: list[dict[str, object]] = []
    for directory in report_dirs:
        if not directory.is_dir():
            continue
        for path in sorted(directory.rglob("*.json")):
            try:
                payload = json.loads(path.read_text(encoding="utf-8"))
            except json.JSONDecodeError:
                continue
            if not isinstance(payload, dict) or not isinstance(payload.get("audits"), dict):
                continue
            audits = payload["audits"]
            requests = audits.get("network-requests", {}).get("details", {}).get("items")
            ttfb = audits.get("server-response-time", {}).get("numericValue")
            if not isinstance(requests, list):
                raise ValueError(f"{path}: Lighthouse network-requests audit is missing")
            if not isinstance(ttfb, (int, float)):
                raise ValueError(f"{path}: Lighthouse server-response-time numericValue is missing")
            reports.append({
                "file": path.name,
                "profile": directory.name,
                "url": payload.get("finalDisplayedUrl") or payload.get("requestedUrl") or "unknown",
                "request_count": len(requests),
                "lab_server_response_time_ms": float(ttfb),
            })
    if not reports:
        raise FileNotFoundError(
            "No Lighthouse result JSON containing an audits object found in mobile or desktop report directories"
        )
    return reports


def main() -> int:
    try:
        reports = collect()
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(f"Lighthouse diagnostic collection failed: {exc}", file=sys.stderr)
        return 2

    failed = False
    ttfb_warnings = 0
    for report in reports:
        count = int(report["request_count"])
        ttfb = float(report["lab_server_response_time_ms"])
        request_failed = count > MAX_REQUESTS_HARD_LIMIT
        ttfb_warn = ttfb > MAX_TTFB_WARNING_MS
        failed |= request_failed
        ttfb_warnings += int(ttfb_warn)
        status = "FAIL" if request_failed else ("WARN" if ttfb_warn else "PASS")
        report["status"] = status
        print(
            f"{status} profile={report['profile']} requests={count} "
            f"lab_server_response_time={ttfb:.1f}ms url={report['url']}"
        )

    result = {
        "schemaVersion": 1,
        "measurementType": "lighthouse-lab",
        "fieldCoreWebVitals": False,
        "status": "failed" if failed else "passed",
        "sampleCount": len(reports),
        "policy": {
            "maxRequestsPerSample": MAX_REQUESTS_HARD_LIMIT,
            "labServerResponseTimeWarningMs": MAX_TTFB_WARNING_MS,
            "labServerResponseTimeIsFieldTtfb": False,
        },
        "samples": reports,
    }
    output_path = Path(os.environ.get("FASTFEED_DIAGNOSTICS_OUTPUT", str(OUTPUT_PATH)))
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(result, indent=2) + "\\n", encoding="utf-8")

    summary = [
        "### Lighthouse diagnostics (lab only)",
        "",
        f"Status: **{result['status']}** · samples: {len(reports)} · hard request limit: {MAX_REQUESTS_HARD_LIMIT}",
        "",
        "| Profile | Route | Requests | Lab server response | Result |",
        "| --- | --- | ---: | ---: | --- |",
    ]
    for report in reports:
        summary.append(
            f"| {report['profile']} | {report['url']} | {report['request_count']} | "
            f"{report['lab_server_response_time_ms']:.1f} ms | {report['status']} |"
        )
    summary.extend([
        "",
        "Lab server-response-time is diagnostic only; it is not field TTFB or a Core Web Vital. "
        "TBT remains a lab proxy for main-thread blocking, not field INP.",
        "",
        f"Machine-readable report: `{output_path.relative_to(ROOT) if output_path.is_relative_to(ROOT) else output_path}`",
        "",
    ])
    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary_path:
        with Path(summary_path).open("a", encoding="utf-8") as handle:
            handle.write("\\n".join(summary) + "\\n")

    print(
        f"Collected {len(reports)} Lighthouse samples. "
        f"Hard request-count limit: {MAX_REQUESTS_HARD_LIMIT} per sample; "
        f"lab TTFB warning threshold: {MAX_TTFB_WARNING_MS}ms "
        f"({ttfb_warnings} warning sample(s)). "
        "Lab server-response-time is not field TTFB or a Core Web Vital."
    )
    if failed:
        print("One or more routes exceeded the hard request-count budget.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
