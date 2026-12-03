"""Download Grenoble's ADEME existing-housing DPE records as JSON lines."""

import argparse
import json
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.parse import urlencode, urlparse
from urllib.request import urlopen

API = "https://data.ademe.fr/data-fair/api/v1/datasets/dpe03existant/lines"
FIELDS = (
    "numero_dpe,date_etablissement_dpe,etiquette_dpe,etiquette_ges,"
    "type_batiment,code_insee_ban,statut_geocodage,_geopoint,numero_dpe_remplace"
)


def download(output):
    """Follow the API cursor; refuse redirects outside the official host."""
    url = f"{API}?{urlencode({'qs': 'code_insee_ban:38185', 'size': 5000, 'select': FIELDS})}"
    total = None
    count = 0
    seen = set()
    output.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile("w", encoding="utf-8", dir=output.parent, delete=False) as tmp:
        staged = Path(tmp.name)
        try:
            while url:
                parsed = urlparse(url)
                if parsed.scheme != "https" or parsed.hostname != "data.ademe.fr" or url in seen:
                    raise ValueError("Invalid ADEME pagination URL")
                seen.add(url)
                with urlopen(url, timeout=60) as response:  # nosec B310: host checked above
                    payload = json.load(response)
                if total is None:
                    total = payload["total"]
                for row in payload["results"]:
                    if row.get("code_insee_ban") != "38185":
                        raise ValueError("ADEME returned a record outside Grenoble")
                    tmp.write(json.dumps(row, ensure_ascii=False, sort_keys=True) + "\n")
                    count += 1
                url = payload.get("next")
            if count != total or not count:
                raise ValueError(f"Incomplete ADEME response: {count} / {total}")
            staged.replace(output)
        finally:
            staged.unlink(missing_ok=True)
    return count


def main():
    """Download the bounded, public Grenoble extract outside the site assets."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    print(f"Downloaded {download(args.output)} ADEME DPE records")


if __name__ == "__main__":
    main()
