"""Packaging checks with synthetic excluded inputs and a clean web root."""
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
import shutil

from scripts import build

MARKERS = (b"offline-marker-12", b"config-marker-34", b"cache-marker-56",
           b"second-brain", b"Private contract", b"Restricted diligence example",
           b"/api/goals", b"/mcp", b"INTELLI_ACCESS_FILE", b"INTELLI_DATABASE_URL",
           b"/api/today", b"create_area", b"link_area", b"Reviewer token", b"INTELLI_WORKSPACE",
           b"/api/notes", b"INTELLI_KB_", b"knowledge-vector-marker", b"PILOT-42")
FILES = {"index.html", "review.html", "today.html", "filing-desk.html", "version.txt"}


class Hosted(TestCase):
    def test_sample_isolated(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            shutil.copytree(build.SRC, root / "src")
            (root / "scripts").symlink_to(build.ROOT / "scripts")
            (root / ".env").write_bytes(MARKERS[1])
            (root / "sec-cache").mkdir()
            (root / "sec-cache/private.html").write_bytes(MARKERS[2])
            (root / "vault.md").write_bytes(MARKERS[-1])
            (root / "vectors.json").write_bytes(MARKERS[-2])
            with patch.object(build, "ROOT", root), patch.object(build, "SRC", root / "src"):
                catalog = build.SRC / build.FILING / "catalog-data.ts"
                catalog.write_bytes(catalog.read_bytes().replace(b"business-idea", MARKERS[0]))
                build.build()
                offline = [root / "filing-desk.html", root / "dist/filing-workbench.html"]
                originals = [p.read_bytes() for p in offline]
                self.assertTrue(all(MARKERS[0] in content for content in originals))
                web = root / "dist/hosted"
                web.mkdir()
                (web / "unexpected").write_bytes(MARKERS[1])
                build.build(hosted=True, version="fixture")
                self.assertEqual({p.name for p in web.iterdir()}, FILES)
                self.assertEqual([p.read_bytes() for p in offline], originals)
                for file in web.iterdir():
                    for marker in MARKERS:
                        self.assertFalse(marker in file.read_bytes(), file.name)
                self.assertIn("Sample forecasting studio", (web / "filing-desk.html").read_text())
                (build.SRC / build.FILING / "sample-catalog.ts").unlink()
                with self.assertRaises(FileNotFoundError):
                    build.build(hosted=True)
                self.assertFalse(list(web.iterdir()))
