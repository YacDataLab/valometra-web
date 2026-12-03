"""Produce a one-time ADEME DPE SQL import for an existing D1 database."""

import argparse
import sqlite3
from pathlib import Path
from tempfile import TemporaryDirectory

from build_dataviz import SCHEMA, load_dpe
from export_dataviz_sql import export


def main():
    """Keep the source extract and generated SQL outside the public directory."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dpe-jsonl", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=args.output.parent) as temp:
        database = Path(temp) / "dpe.sqlite"
        staged = Path(temp) / "dpe.sql"
        with sqlite3.connect(database) as db:
            db.execute("PRAGMA foreign_keys = ON")
            db.executescript(SCHEMA.read_text(encoding="utf-8"))
            db.execute("INSERT INTO commune VALUES ('38185', 'Grenoble')")
            load_dpe(db, args.dpe_jsonl)
            if db.execute("PRAGMA foreign_key_check").fetchall():
                raise ValueError("Invalid DPE foreign keys")
            with staged.open("w", encoding="utf-8") as output:
                export(db, output, dpe_only=True)
        staged.replace(args.output)


if __name__ == "__main__":
    main()
