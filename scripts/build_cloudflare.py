"""Prépare le site statique Cloudflare et le Worker de test protégé."""

import argparse
import json
from pathlib import Path
from shutil import copyfile, copytree, ignore_patterns, rmtree


TEST_DATABASE_ID = "43d99d1c-d0d7-4320-bbb1-1c74e8b184ed"


def cloudflare_config(test):
    """Sélectionne la cible et configure la liaison D1 du test."""
    config = {
        "name": "valometra-estimation",
        "compatibility_date": "2025-09-15",
        "preview_urls": False,
        "assets": {"directory": "./assets"},
    }
    if test:
        config.update(
            name="valometra-test",
            main="test-access.mjs",
            compatibility_flags=["nodejs_compat"],
            vars={"DVF_CACHE_ENABLED": "true"},
            assets={"directory": "./assets", "binding": "ASSETS", "run_worker_first": True},
            d1_databases=[{
                "binding": "DATAVIZ_DB",
                "database_name": "valometra-dataviz-test",
                "database_id": TEST_DATABASE_ID,
            }],
        )
    return config


def build_cloudflare(test=False):
    """Génère les assets et la configuration pour la cible sélectionnée."""
    config = cloudflare_config(test)
    root = Path(__file__).resolve().parent.parent
    target = root / "dist" / "cloudflare"
    assets = target / "assets"

    if assets.exists():
        rmtree(assets)

    copytree(
        root / "public",
        assets,
        ignore=ignore_patterns(
            "admin.html", "admin.js", "my-requests.html", "my-requests.js",
            "__pycache__", "*.pyc",
        ),
    )

    index = assets / "index.html"
    html = index.read_text(encoding="utf-8")
    for link in (
        '<a href="/mes-demandes">Mes demandes</a>',
        '<a id="admin-link" href="/gestion" hidden>Espace privé</a>',
    ):
        html = html.replace(link, "")
    index.write_text(html, encoding="utf-8")

    if test:
        for module in ("test-access.mjs", "dvf.mjs", "http.mjs"):
            copyfile(root / "worker" / module, target / module)

    (target / "wrangler.json").write_text(
        json.dumps(config, indent=2) + "\n", encoding="utf-8",
    )


def verify_test_config(path):
    """Vérifie la cible et son binding dans le fichier qui sera déployé."""
    config = json.loads(path.read_text(encoding="utf-8"))
    expected = cloudflare_config(test=True)
    if not isinstance(config, dict) or any(
        config.get(key) != expected[key] for key in ("name", "d1_databases")
    ):
        raise ValueError(
            f"Le Worker valometra-test doit utiliser uniquement D1 {TEST_DATABASE_ID}."
        )


def main():
    """Lit les options du build Cloudflare."""
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--test", action="store_true", help="Build the protected test Worker")
    mode.add_argument("--verify-test-config", type=Path, help="Verify generated test config")
    kind = parser.parse_args()
    try:
        if kind.verify_test_config:
            verify_test_config(kind.verify_test_config)
        else:
            build_cloudflare(test=kind.test)
    except (OSError, ValueError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
