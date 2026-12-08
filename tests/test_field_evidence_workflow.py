import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class FieldEvidenceWorkflowTests(unittest.TestCase):
    def test_workflow_uses_secret_and_collects_four_scopes(self):
        workflow = (ROOT / ".github" / "workflows" / "field-vitals.yml").read_text(encoding="utf-8")
        self.assertIn("CRUX_API_KEY: ${{ secrets.CRUX_API_KEY }}", workflow)
        self.assertIn("--form-factor PHONE", workflow)
        self.assertIn("--form-factor DESKTOP", workflow)
        self.assertIn("--url", workflow)
        self.assertIn("--origin", workflow)
        self.assertIn("retention-days: 90", workflow)
        self.assertNotIn("CRUX_API_KEY=", workflow)


if __name__ == "__main__":
    unittest.main()
