import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from check_image_outputs import PictureCollector, verify


class ResponsiveImagePipelineTests(unittest.TestCase):
    def test_picture_collector_reads_formats_and_img_attributes(self):
        parser = PictureCollector()
        parser.feed(
            '<picture><source type="image/avif" srcset="a.avif">'
            '<source type="image/webp" srcset="a.webp">'
            '<img src="a.webp" alt="Landscape" width="960" height="640" '
            'loading="eager" fetchpriority="high"></picture>'
        )
        self.assertEqual(len(parser.pictures), 1)
        self.assertEqual(parser.pictures[0]["formats"], {"image/avif", "image/webp"})
        self.assertEqual(parser.pictures[0]["image"]["width"], "960")

    def test_raster_fixture_matrix_covers_required_source_classes(self):
        generator = (ROOT / "scripts" / "generate_image_fixtures.mjs").read_text(encoding="utf-8")
        verifier = (ROOT / "scripts" / "verify_image_fixtures.mjs").read_text(encoding="utf-8")
        for fixture in ("landscape.jpg", "portrait.jpg", "thumbnail.jpg", "transparent.png", "high-resolution.jpg"):
            self.assertIn(fixture, generator)
            self.assertIn(fixture, verifier)
        self.assertIn(".image-evidence/previews", verifier)

    def test_missing_routes_fail_closed(self):
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaises(FileNotFoundError):
                verify(Path(directory))


if __name__ == "__main__":
    unittest.main()
