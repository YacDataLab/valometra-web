"""Contrats de configuration des déploiements Cloudflare."""

import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import build_cloudflare  # pylint: disable=wrong-import-position

FIXTURE_ID = "11111111-1111-4111-8111-111111111111"


class CloudflareBuildTest(unittest.TestCase):
    """Vérifie les cibles et le refus d'une configuration D1 incomplète."""

    def test_test_worker_has_protected_assets_and_one_database(self):
        """Le build de test route les assets et l'API derrière le Worker."""
        config = build_cloudflare.cloudflare_config(test=True, database_id=FIXTURE_ID)
        self.assertEqual(config["name"], "valometra-test")
        self.assertFalse(config["preview_urls"])
        self.assertEqual(config["main"], "test-access.mjs")
        self.assertTrue(config["assets"]["run_worker_first"])
        self.assertEqual(config["assets"]["binding"], "ASSETS")
        self.assertEqual(config["d1_databases"], [{
            "binding": "DATAVIZ_DB",
            "database_name": "valometra-dataviz",
            "database_id": FIXTURE_ID,
        }])

    def test_test_worker_rejects_missing_or_invalid_database(self):
        """Le build de test refuse de publier sans liaison valide."""
        for invalid in (None, "", "invalide", "00000000-0000-0000-0000-000000000000"):
            with self.subTest(database_id=invalid):
                with self.assertRaisesRegex(ValueError, "VALOMETRA_DATAVIZ_DATABASE_ID"):
                    build_cloudflare.cloudflare_config(test=True, database_id=invalid)

    def test_production_worker_stays_static(self):
        """La variable de test ne change pas la configuration de production."""
        config = build_cloudflare.cloudflare_config(test=False, database_id=FIXTURE_ID)
        self.assertEqual(config["name"], "valometra-estimation")
        self.assertEqual(config["assets"], {"directory": "./assets"})
        self.assertNotIn("main", config)
        self.assertNotIn("d1_databases", config)


    def test_build_validates_before_replacing_existing_output(self):
        """Un réglage invalide laisse le dernier build intact."""
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "public").mkdir()
            (root / "public/index.html").write_text("<p>Test</p>", encoding="utf-8")
            (root / "worker").mkdir()
            for name in ("test-access.mjs", "dvf.mjs", "http.mjs"):
                (root / "worker" / name).write_text("// Fixture", encoding="utf-8")
            script = str(root / "scripts/build_cloudflare.py")
            with patch.object(build_cloudflare, "__file__", script):
                build_cloudflare.build_cloudflare(test=True, database_id=FIXTURE_ID)
                with self.assertRaisesRegex(ValueError, "VALOMETRA_DATAVIZ_DATABASE_ID"):
                    build_cloudflare.build_cloudflare(test=True)
                output = root / "dist/cloudflare"
                config = json.loads((output / "wrangler.json").read_text(encoding="utf-8"))
                self.assertEqual(config["d1_databases"][0]["database_id"], FIXTURE_ID)
                self.assertTrue((output / "assets/index.html").is_file())
                self.assertTrue((output / config["main"]).is_file())
                with patch.object(sys, "argv", [script]):
                    build_cloudflare.main()
                config = json.loads((output / "wrangler.json").read_text(encoding="utf-8"))
                self.assertEqual(config["name"], "valometra-estimation")
                self.assertNotIn("d1_databases", config)


if __name__ == "__main__":
    unittest.main()
