"""Prépare le site statique Cloudflare et le Worker de test protégé."""

import argparse
import json
from os import getenv
from pathlib import Path
from shutil import copyfile, copytree, ignore_patterns, rmtree
from uuid import UUID


def cloudflare_config(test, database_id):
    """Sélectionne la cible et valide la liaison D1 avant de générer les fichiers."""
    config = {
        "name": "valometra-estimation",
        "compatibility_date": "2025-09-15",
        "preview_urls": False,
        "assets": {"directory": "./assets"},
    }
    if test:
        try:
            identifier = UUID(database_id or "")
            if not identifier.int:
                raise ValueError("UUID nul")
        except ValueError as error:
            raise ValueError(
                "VALOMETRA_DATAVIZ_DATABASE_ID doit contenir l’UUID de valometra-dataviz."
            ) from error

        config.update(
            name="valometra-test",
            main="test-access.mjs",
            compatibility_flags=["nodejs_compat"],
            assets={"directory": "./assets", "binding": "ASSETS", "run_worker_first": True},
            d1_databases=[{
                "binding": "DATAVIZ_DB",
                "database_name": "valometra-dataviz",
                "database_id": str(identifier),
            }],
        )
    return config


def build_cloudflare(test=False, database_id=None):
    """Génère les assets et la configuration pour la cible sélectionnée."""
    config = cloudflare_config(test, database_id)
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


def main():
    """Lit les options du build Cloudflare."""
    parser = argparse.ArgumentParser()
    parser.add_argument("--test", action="store_true", help="Build the protected test Worker")
    kind = parser.parse_args()
    try:
        build_cloudflare(test=kind.test, database_id=getenv("VALOMETRA_DATAVIZ_DATABASE_ID"))
    except ValueError as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
