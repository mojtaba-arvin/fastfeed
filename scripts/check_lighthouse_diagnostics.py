#!/usr/bin/env python3
"""Report per-route Lighthouse request-count and server-response-time diagnostics.

These are lab diagnostics, not field Core Web Vitals. Thresholds remain warnings
until repeated runs establish stable variance on the GitHub-hosted runner.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPORT_DIRS = (ROOT / ".lighthouseci/reports", ROOT / ".lighthouseci/desktop-reports")
MAX_REQUESTS_WARNING = 30
MAX_TTFB_WARNING_MS = 600


def collect(report_dirs: tuple[Path, ...] = REPORT_DIRS) -> list[dict[str, object]]:
    reports: list[dict[str, object]] = []
    for directory in report_dirs:
        if not directory.is_dir():
            continue
        for path in sorted(directory.glob("lhr-*.json")):
            payload = json.loads(path.read_text(encoding="utf-8"))
            audits = payload.get("audits", {})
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
                "ttfb_ms": float(ttfb),
            })
    if not reports:
        raise FileNotFoundError("No Lighthouse JSON reports found in mobile or desktop report directories")
    return reports


def main() -> int:
    try:
        reports = collect()
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(f"Lighthouse diagnostic collection failed: {exc}", file=sys.stderr)
        return 2

    warned = False
    for report in reports:
        count = int(report["request_count"])
        ttfb = float(report["ttfb_ms"])
        status = "WARN" if count > MAX_REQUESTS_WARNING or ttfb > MAX_TTFB_WARNING_MS else "INFO"
        warned |= status == "WARN"
        print(
            f"{status} profile={report['profile']} requests={count} "
            f"server_response_time={ttfb:.1f}ms url={report['url']}"
        )
    print(
        f"Collected {len(reports)} Lighthouse samples. "
        f"Initial warning thresholds: requests>{MAX_REQUESTS_WARNING}, "
        f"server-response-time>{MAX_TTFB_WARNING_MS}ms. "
        "These thresholds are diagnostic only; server-response-time is lab TTFB, not field CWV."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
