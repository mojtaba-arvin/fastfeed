import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import check_performance_budgets as budgets


class PerformanceBudgetTests(unittest.TestCase):
    def test_collect_counts_inline_and_external_css(self):
        with tempfile.TemporaryDirectory() as directory:
            dist = Path(directory)
            (dist / "index.html").write_text(
                '<html><head><style>.x { color: red }</style></head><body></body></html>',
                encoding="utf-8",
            )
            (dist / "site.css").write_text(".y { display: block }", encoding="utf-8")
            with patch.object(budgets, "DIST", dist):
                result = budgets.collect()
            self.assertGreater(result["html_gzip_bytes"], 0)
            self.assertGreater(result["css_gzip_bytes"], 0)
            self.assertEqual(result["first_party_js_bytes"], 0)

    def test_collect_counts_image_and_font_assets(self):
        with tempfile.TemporaryDirectory() as directory:
            dist = Path(directory)
            (dist / "index.html").write_text("<html></html>", encoding="utf-8")
            (dist / "hero.webp").write_bytes(b"image-bytes")
            (dist / "font.woff2").write_bytes(b"font-bytes")
            with patch.object(budgets, "DIST", dist):
                result = budgets.collect()
            self.assertEqual(result["image_assets_bytes"], len(b"image-bytes"))
            self.assertEqual(result["font_bytes"], len(b"font-bytes"))

    def test_collect_counts_client_javascript(self):
        with tempfile.TemporaryDirectory() as directory:
            dist = Path(directory)
            (dist / "index.html").write_text("<html></html>", encoding="utf-8")
            (dist / "client.js").write_text("console.log('client')", encoding="utf-8")
            with patch.object(budgets, "DIST", dist):
                result = budgets.collect()
            self.assertGreater(result["first_party_js_bytes"], 0)

    def test_collect_counts_inline_javascript(self):
        with tempfile.TemporaryDirectory() as directory:
            dist = Path(directory)
            inline = "window.client = true;"
            external = "console.log('external')"
            (dist / "index.html").write_text(
                f'<html><script>{inline}</script><script src="/client.js"></script></html>',
                encoding="utf-8",
            )
            (dist / "client.mjs").write_text(external, encoding="utf-8")
            with patch.object(budgets, "DIST", dist):
                result = budgets.collect()
            self.assertEqual(
                result["first_party_js_bytes"], len(inline.encode("utf-8")) + len(external.encode("utf-8"))
            )

    def test_json_ld_json_and_import_map_are_not_client_javascript(self):
        with tempfile.TemporaryDirectory() as directory:
            dist = Path(directory)
            source = """<html><body>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Article"}</script>
<script type="application/json">{"config":true}</script>
<script type="importmap">{"imports":{}}</script>
</body></html>"""
            (dist / "index.html").write_text(source, encoding="utf-8")
            with patch.object(budgets, "DIST", dist):
                result = budgets.collect()
            self.assertEqual(result["first_party_js_bytes"], 0)

    def test_module_scripts_remain_in_javascript_budget(self):
        with tempfile.TemporaryDirectory() as directory:
            dist = Path(directory)
            source = '<html><script type="module">const answer = 42;</script></html>'
            (dist / "index.html").write_text(source, encoding="utf-8")
            with patch.object(budgets, "DIST", dist):
                result = budgets.collect()
            self.assertEqual(result["first_party_js_bytes"], len("const answer = 42;"))

    def test_missing_dist_fails_closed(self):
        with tempfile.TemporaryDirectory() as directory:
            missing = Path(directory) / "dist"
            with patch.object(budgets, "DIST", missing):
                with self.assertRaises(FileNotFoundError):
                    budgets.collect()


    def test_budget_baseline_passes_and_intentional_regression_fails(self):
        baseline = dict(budgets.LIMITS)
        with patch.object(budgets, "collect", return_value=baseline):
            self.assertEqual(budgets.main(), 0)

        regressed = dict(baseline)
        regressed["html_gzip_bytes"] += 1
        with patch.object(budgets, "collect", return_value=regressed):
            self.assertEqual(budgets.main(), 1)

    def test_performance_workflow_runs_mobile_and_desktop_lighthouse_and_retains_reports(
        self,
    ):
        workflow = (
            ROOT / ".github" / "workflows" / "performance-budgets.yml"
        ).read_text(encoding="utf-8")
        self.assertIn("npm run build", workflow)
        self.assertIn("google-chrome --version", workflow)
        self.assertIn("run: npm run lhci", workflow)
        self.assertIn("run: npm run lhci:desktop", workflow)
        self.assertIn(
            "actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9",
            workflow,
        )
        self.assertIn("lighthouse-reports-${{ github.sha }}", workflow)
        self.assertIn(".lighthouseci/reports/", workflow)
        self.assertIn(".lighthouseci/desktop-reports/", workflow)
        self.assertIn(".lighthouseci/performance-diagnostics.json", workflow)
        self.assertIn("run: npm run check:lighthouse-diagnostics", workflow)


if __name__ == "__main__":
    unittest.main()
