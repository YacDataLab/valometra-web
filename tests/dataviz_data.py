"""Verify the public data pipeline independently of the network."""

import csv
import gzip
import io
import json
import sqlite3
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

# The scripts are imported after adding their directory to the module path.
# pylint: disable=wrong-import-position
from build_dataviz import (  # noqa: E402
    BDNB_COLUMNS,
    DVF_COLUMNS,
    build,
    load_dpe,
    parse_args,
    read_csv,
)
from export_dataviz_sql import main as export_sql  # noqa: E402
from export_dataviz_sql import export  # noqa: E402
from fetch_dpe import NoRedirect, read_page  # noqa: E402

# pylint: enable=wrong-import-position


class MaterializedDvfTest(unittest.TestCase):
    """The D1 seed rebuilds its derived sales after loading the source data."""

    def test_export_rebuilds_precomputed_sales(self):
        """A new source sale is reflected in the next exported snapshot."""
        schema = Path(__file__).resolve().parents[1] / "data-platform/schema.sql"
        database = sqlite3.connect(":memory:")
        database.executescript(schema.read_text(encoding="utf-8"))
        database.execute("INSERT INTO commune VALUES ('38185', 'Grenoble')")
        database.execute(
            "INSERT INTO mutation VALUES ('sale-1', '2026-01-01', 'Vente', 12000000)"
        )
        database.execute(
            "INSERT INTO dvf_row VALUES (2026, 1, 'sale-1', '38185', '1', "
            "'A', 'Appartement', 40, NULL, 2, 5.72, 45.18)"
        )
        database.commit()
        for expected in (1, 2):
            stream = io.StringIO()
            export(database, stream)
            restored = sqlite3.connect(":memory:")
            restored.executescript(stream.getvalue())
            count = restored.execute(
                "SELECT count(*) FROM dvf_sales_precomputed"
            ).fetchone()[0]
            self.assertEqual(count, expected)
            restored.close()
            new_id = f"sale-{expected + 1}"
            database.execute(
                "INSERT INTO mutation VALUES (?, '2026-02-01', 'Vente', 13000000)",
                (new_id,),
            )
            database.execute(
                "INSERT INTO dvf_row VALUES (2026, ?, ?, '38185', '1', "
                "'A', 'Appartement', 40, NULL, 2, 5.72, 45.18)",
                (expected + 1, new_id),
            )
            database.commit()
        database.close()


class DatavizDataTest(unittest.TestCase):
    """Exercise the build and export with synthetic source files."""

    def test_dpe_download_is_limited_to_ademe_https(self):
        """Reject other hosts and redirects before consuming a page."""
        valid = "https://data.ademe.fr/data-fair/api/v1/datasets/dpe03existant/lines?size=1"
        with patch("fetch_dpe.build_opener") as factory:
            response = factory.return_value.open.return_value.__enter__.return_value
            response.read.side_effect = io.BytesIO(b'{"total":0,"results":[]}').read
            self.assertEqual(read_page(valid)["total"], 0)
            factory.return_value.open.assert_called_once_with(valid, timeout=60)
        for unsafe in (
            "file:///etc/passwd",
            "https://data.ademe.fr.evil.example/data-fair/api/v1/datasets/x/lines",
        ):
            with self.subTest(url=unsafe), self.assertRaises(ValueError):
                read_page(unsafe)
        self.assertIsNone(NoRedirect().redirect_request(None, None, 302, None, None, None))

    def test_invalid_csv(self):
        """Reject a CSV that omits a required column or has a truncated row."""
        for contents in ("id\n1\n", "id,date\n1\n"):
            with self.subTest(contents=contents), self.assertRaises(ValueError):
                list(read_csv(io.StringIO(contents), "dvf.csv", ("id", "date")))

    def test_import_and_export(self):
        """Preserve sale totals and missing values across imports and SQL export."""
        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory)
            for year in range(2021, 2027):
                with gzip.open(folder / f"{year}.csv.gz", "wt", newline="") as stream:
                    writer = csv.DictWriter(stream, fieldnames=DVF_COLUMNS)
                    writer.writeheader()
                    sale = {
                        "id_mutation": "1",
                        "date_mutation": f"{year}-06-30"
                        if year == 2026
                        else f"{year}-07-01",
                        "nature_mutation": "Vente",
                        "valeur_fonciere": "12345.67",
                        "code_commune": "38185",
                        "numero_disposition": "000001",
                        "id_parcelle": "38185000AB0001",
                    }
                    writer.writerow(sale)
                    writer.writerow(sale | {"type_local": "Appartement"})
                    writer.writerow(
                        sale | {"id_mutation": "2", "code_commune": "38027"}
                    )
                    if year == 2021:
                        writer.writerow(
                            sale | {"id_mutation": "3", "date_mutation": "2021-06-30"}
                        )
            bdnb = folder / "bdnb.zip"
            stream = io.StringIO()
            writer = csv.writer(stream, delimiter=";")
            writer.writerow(BDNB_COLUMNS)
            writer.writerow(("bdnb-'a", "38185", ""))
            with ZipFile(bdnb, "w") as archive:
                archive.writestr("csv/batiment_groupe.csv", stream.getvalue())
            output = folder / "dataviz.sqlite"
            with patch.object(
                sys,
                "argv",
                [
                    "build_dataviz.py",
                    "--end",
                    "2026-06-30",
                    "--dvf-dir",
                    str(folder),
                    "--bdnb-zip",
                    str(bdnb),
                    "--output",
                    str(output),
                ],
            ):
                args = parse_args()
            self.assertEqual(args.start, date(2021, 7, 1))
            build(args)
            build(args)
            seed = folder / "dataviz.sql"
            with patch.object(
                sys,
                "argv",
                [
                    "export_dataviz_sql.py",
                    "--database",
                    str(output),
                    "--output",
                    str(seed),
                ],
            ):
                export_sql()
            with sqlite3.connect(":memory:") as imported:
                imported.execute("PRAGMA foreign_keys = ON")
                imported.executescript(seed.read_text(encoding="utf-8"))
                self.assertEqual(
                    imported.execute("PRAGMA foreign_key_check").fetchall(), []
                )
                self.assertEqual(
                    imported.execute(
                        "SELECT count(*), sum(amount_cents) FROM mutation"
                    ).fetchone(),
                    (6, 6 * 1234567),
                )
                self.assertEqual(
                    imported.execute("SELECT count(*) FROM dvf_row").fetchone(), (12,)
                )
                self.assertEqual(
                    imported.execute("SELECT id, iris FROM bdnb_building").fetchone(),
                    ("bdnb-'a", None),
                )
                self.assertEqual(
                    imported.execute(
                        "SELECT median_income FROM filosofi WHERE iris = '381850101'"
                    ).fetchone(),
                    (None,),
                )

    def test_dpe_geocoding_is_not_a_sale_join(self):
        """Assign only precise points and preserve separate diagnosis records."""
        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory)
            polygons = {"features": [{
                "properties": {"CODE_IRIS": "381850101"},
                "geometry": {"type": "Polygon", "coordinates": [[
                    [5, 45], [6, 45], [6, 46], [5, 46], [5, 45],
                ]]},
            }]}
            shapes = folder / "iris.geojson"
            shapes.write_text(json.dumps(polygons), encoding="utf-8")
            rows = [
                {"numero_dpe": "a", "date_etablissement_dpe": "2026-01-02",
                 "code_insee_ban": "38185", "etiquette_dpe": "E", "etiquette_ges": "C",
                 "_geopoint": "45.5,5.5", "statut_geocodage": "adresse géocodée ban à l'adresse"},
                {"numero_dpe": "b", "date_etablissement_dpe": "2026-02-02",
                 "code_insee_ban": "38185", "etiquette_dpe": "F", "_geopoint": "45.5,5.5",
                 "statut_geocodage": "adresse géocodée ban à la rue",
                 "numero_dpe_remplace": "a"},
            ]
            source = folder / "dpe.jsonl"
            source.write_text("".join(json.dumps(row) + "\n" for row in rows), encoding="utf-8")
            with sqlite3.connect(":memory:") as db:
                db.executescript((Path(__file__).resolve().parents[1] / "data-platform/schema.sql").read_text())
                db.execute("INSERT INTO commune VALUES ('38185', 'Grenoble')")
                with patch("build_dataviz.IRIS_GRENOBLE", shapes):
                    load_dpe(db, source)
                self.assertEqual(
                    db.execute("SELECT id, iris, energy_class, ges_class, replaced_dpe_id "
                               "FROM dpe_diagnosis ORDER BY id").fetchall(),
                    [("a", "381850101", "E", "C", None),
                     ("b", None, "F", None, "a")],
                )
                seed = io.StringIO()
                export(db, seed, dpe_only=True)
                with sqlite3.connect(":memory:") as migrated:
                    migrated.execute("PRAGMA foreign_keys = ON")
                    migrated.execute("CREATE TABLE commune (code TEXT PRIMARY KEY, name TEXT) STRICT")
                    migrated.execute("CREATE TABLE source (dataset TEXT, name TEXT, sha256 TEXT, rows_loaded INTEGER)")
                    migrated.execute("INSERT INTO commune VALUES ('38185', 'Grenoble')")
                    migrated.executescript(seed.getvalue())
                    self.assertEqual(migrated.execute("SELECT count(*) FROM dpe_diagnosis").fetchone(), (2,))
                    self.assertEqual(migrated.execute("SELECT rows_loaded FROM source").fetchone(), (2,))
                    self.assertEqual(migrated.execute("PRAGMA foreign_key_check").fetchall(), [])


if __name__ == "__main__":
    unittest.main()
