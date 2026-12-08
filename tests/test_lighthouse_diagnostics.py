import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import check_lighthouse_diagnostics as diagnostics


class LighthouseDiagnosticTests(unittest.TestCase):
    def test_collects_per_report_request_count_and_ttfb(self):
        with tempfile.TemporaryDirectory() as directory:
            reports = Path(directory) / "reports"
            reports.mkdir()
            payload = {
                "requestedUrl": "http://localhost/articles/",
                "audits": {
                    "network-requests": {"details": {"items": [{"url": "/"} for _ in range(7)]}},
                    "server-response-time": {"numericValue": 123.4},
                },
            }
            (reports / "lhr-mobile.json").write_text(json.dumps(payload), encoding="utf-8")
            result = diagnostics.collect((reports,))
            self.assertEqual(len(result), 1)
            self.assertEqual(result[0]["request_count"], 7)
            self.assertEqual(result[0]["ttfb_ms"], 123.4)
            self.assertEqual(result[0]["url"], "http://localhost/articles/")


    def test_request_count_over_hard_limit_fails(self):
        with tempfile.TemporaryDirectory() as directory:
            reports = Path(directory) / "reports"
            reports.mkdir()
            payload = {
                "requestedUrl": "http://localhost/articles/",
                "audits": {
                    "network-requests": {"details": {"items": [{"url": "/"} for _ in range(31)]}},
                    "server-response-time": {"numericValue": 123.4},
                },
            }
            (reports / "lhr-over-budget.json").write_text(json.dumps(payload), encoding="utf-8")
            original = diagnostics.REPORT_DIRS
            try:
                diagnostics.REPORT_DIRS = (reports,)
                self.assertEqual(diagnostics.main(), 1)
            finally:
                diagnostics.REPORT_DIRS = original

    def test_request_count_at_limit_passes(self):
        with tempfile.TemporaryDirectory() as directory:
            reports = Path(directory) / "reports"
            reports.mkdir()
            payload = {
                "requestedUrl": "http://localhost/articles/",
                "audits": {
                    "network-requests": {"details": {"items": [{"url": "/"} for _ in range(30)]}},
                    "server-response-time": {"numericValue": 123.4},
                },
            }
            (reports / "lhr-at-budget.json").write_text(json.dumps(payload), encoding="utf-8")
            original = diagnostics.REPORT_DIRS
            try:
                diagnostics.REPORT_DIRS = (reports,)
                self.assertEqual(diagnostics.main(), 0)
            finally:
                diagnostics.REPORT_DIRS = original

    def test_missing_lighthouse_metrics_fail_closed(self):
        with tempfile.TemporaryDirectory() as directory:
            reports = Path(directory) / "reports"
            reports.mkdir()
            (reports / "lhr-broken.json").write_text(json.dumps({"audits": {}}), encoding="utf-8")
            with self.assertRaises(ValueError):
                diagnostics.collect((reports,))

    def test_no_reports_fail_closed(self):
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaises(FileNotFoundError):
                diagnostics.collect((Path(directory) / "missing",))


if __name__ == "__main__":
    unittest.main()
