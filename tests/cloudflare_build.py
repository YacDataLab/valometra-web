"""Contrats de configuration des déploiements Cloudflare."""

import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import build_cloudflare  # pylint: disable=wrong-import-position

TEST_ID = "43d99d1c-d0d7-4320-bbb1-1c74e8b184ed"
PRODUCTION_ID = "e7416570-637e-4d9e-92d2-ecda6507b42d"


class CloudflareBuildTest(unittest.TestCase):
    """Vérifie les cibles et le refus d'une configuration D1 incomplète."""

    def test_test_worker_has_protected_assets_and_one_database(self):
        """Le build de test route les assets et l'API derrière le Worker."""
        config = build_cloudflare.cloudflare_config(test=True)
        self.assertEqual(config["name"], "valometra-test")
        self.assertFalse(config["preview_urls"])
        self.assertEqual(config["main"], "test-access.mjs")
        self.assertTrue(config["assets"]["run_worker_first"])
        self.assertEqual(config["assets"]["binding"], "ASSETS")
        self.assertEqual(config["d1_databases"], [{
            "binding": "DATAVIZ_DB",
            "database_name": "valometra-dataviz-test",
            "database_id": TEST_ID,
        }])

    def test_production_worker_stays_static(self):
        """La variable de test ne change pas la configuration de production."""
        config = build_cloudflare.cloudflare_config(test=False)
        self.assertEqual(config["name"], "valometra-estimation")
        self.assertEqual(config["assets"], {"directory": "./assets"})
        self.assertNotIn("main", config)
        self.assertNotIn("d1_databases", config)


    def test_generated_test_config_is_verified_before_deploy(self):
        """Le garde-fou refuse toute autre cible ou liaison D1."""
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "public").mkdir()
            (root / "public/index.html").write_text("<p>Test</p>", encoding="utf-8")
            (root / "worker").mkdir()
            for name in ("test-access.mjs", "dvf.mjs", "http.mjs"):
                (root / "worker" / name).write_text("// Fixture", encoding="utf-8")
            script = str(root / "scripts/build_cloudflare.py")
            with patch.object(build_cloudflare, "__file__", script):
                build_cloudflare.build_cloudflare(test=True)
                output = root / "dist/cloudflare"
                config = json.loads((output / "wrangler.json").read_text(encoding="utf-8"))
                self.assertEqual(config["d1_databases"][0]["database_id"], TEST_ID)
                self.assertTrue((output / "assets/index.html").is_file())
                self.assertTrue((output / config["main"]).is_file())
                config_path = output / "wrangler.json"
                with patch.object(sys, "argv", [script, "--verify-test-config", str(config_path)]):
                    build_cloudflare.main()
                for change in (
                    {"name": "valometra-estimation"},
                    {"d1_databases": []},
                    {"d1_databases": [
                        {**config["d1_databases"][0], "database_id": PRODUCTION_ID},
                    ]},
                    {"d1_databases": config["d1_databases"] * 2},
                ):
                    with self.subTest(change=change):
                        config_path.write_text(json.dumps({**config, **change}), encoding="utf-8")
                        with self.assertRaisesRegex(ValueError, TEST_ID):
                            build_cloudflare.verify_test_config(config_path)
                with patch.object(sys, "argv", [script]):
                    build_cloudflare.main()
                config = json.loads((output / "wrangler.json").read_text(encoding="utf-8"))
                self.assertEqual(config["name"], "valometra-estimation")
                self.assertNotIn("d1_databases", config)


if __name__ == "__main__":
    unittest.main()
