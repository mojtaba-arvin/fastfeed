import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from check_static_html import audit


class StaticHtmlAuditTests(unittest.TestCase):
    def test_valid_static_page_passes(self):
        source = """<!doctype html>
<html lang="en">
<head>
<title>FastFeed</title>
<meta name="description" content="Fast static pages">
<script type="application/ld+json">{"@context":"https://schema.org"}</script>
</head>
<body><main><h1>Fast</h1><img src="/hero.webp" alt="A hero image"></main></body>
</html>"""
        with tempfile.TemporaryDirectory() as directory:
            page = Path(directory) / "index.html"
            page.write_text(source, encoding="utf-8")
            self.assertEqual(audit(page), [])

    def test_missing_metadata_and_semantics_are_reported(self):
        source = "<html><body><h1>One</h1><h1>Two</h1><img src='/hero.webp'></body></html>"
        with tempfile.TemporaryDirectory() as directory:
            page = Path(directory) / "index.html"
            page.write_text(source, encoding="utf-8")
            errors = audit(page)
            self.assertIn("missing html lang", errors)
            self.assertIn("expected exactly one non-empty title", errors)
            self.assertIn("expected exactly one non-empty meta description", errors)
            self.assertIn("expected exactly one h1, found 2", errors)
            self.assertIn("missing main landmark", errors)
            self.assertIn("1 images missing alt attributes", errors)

    def test_executable_scripts_are_reported(self):
        source = """<html lang="en"><head><title>Page</title>
<meta name="description" content="Description"></head>
<body><main><h1>Page</h1><script type="module">alert(1)</script></main></body></html>"""
        with tempfile.TemporaryDirectory() as directory:
            page = Path(directory) / "index.html"
            page.write_text(source, encoding="utf-8")
            self.assertTrue(any("unexpected executable script" in e for e in audit(page)))


if __name__ == "__main__":
    unittest.main()
