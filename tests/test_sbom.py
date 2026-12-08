import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from verify_sbom import verify


class SbomVerificationTests(unittest.TestCase):
    def write_document(self, document):
        temporary = tempfile.TemporaryDirectory()
        path = Path(temporary.name) / "sbom.json"
        path.write_text(json.dumps(document), encoding="utf-8")
        self.addCleanup(temporary.cleanup)
        return path

    def valid_document(self):
        return {
            "bomFormat": "CycloneDX",
            "specVersion": "1.6",
            "metadata": {"component": {"name": "fastfeed", "version": "0.1.0"}},
            "components": [{"name": "astro", "version": "7.4.14"}],
        }

    def test_accepts_valid_fastfeed_cyclonedx_sbom(self):
        self.assertEqual(verify(self.write_document(self.valid_document())), ("0.1.0", 1))

    def test_rejects_non_cyclonedx_document(self):
        document = self.valid_document()
        document["bomFormat"] = "SPDX"
        with self.assertRaisesRegex(ValueError, "CycloneDX"):
            verify(self.write_document(document))

    def test_rejects_missing_root_component(self):
        document = self.valid_document()
        document["metadata"]["component"]["name"] = "other-project"
        with self.assertRaisesRegex(ValueError, "fastfeed"):
            verify(self.write_document(document))

    def test_release_workflow_does_not_overwrite_existing_sbom_asset(self):
        workflow = (ROOT / ".github" / "workflows" / "release-sbom.yml").read_text(
            encoding="utf-8"
        )
        self.assertIn('gh release upload "$GITHUB_REF_NAME"', workflow)
        self.assertNotIn("--clobber", workflow)

    def test_ci_generates_and_retains_sandbox_sbom_without_release(self):
        workflow = (ROOT / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
        self.assertIn("npm sbom --sbom-format=cyclonedx --package-lock-only", workflow)
        self.assertIn("python3 scripts/verify_sbom.py", workflow)
        self.assertIn("fastfeed-sbom-${{ github.sha }}", workflow)
        self.assertIn("retention-days: 90", workflow)

    def test_rejects_missing_astro_dependency(self):
        document = self.valid_document()
        document["components"] = [{"name": "postcss", "version": "8.5.34"}]
        with self.assertRaisesRegex(ValueError, "Astro"):
            verify(self.write_document(document))


if __name__ == "__main__":
    unittest.main()
