"""Build the offline snapshot from downloaded OurAirports CSV files."""
import argparse
import csv
import json
import re
from pathlib import Path

from airport_codes import airport_codes


def published_frequency(text):
    if not text or not text.isdigit():
        return None
    frequency = int(text) / 1000
    return frequency if 100 <= frequency <= 1300 else None


def navaid(location, row):
    kind = row["type"]
    record = location + [kind]
    vor = published_frequency(row["frequency_khz"]) if kind.startswith("VOR") else None
    dme = published_frequency(row["dme_frequency_khz"]) if "DME" in kind or "TAC" in kind else None
    if vor is not None or dme is not None:
        record += ["", "", None, [vor, dme]]
    return record


def records(path, airport):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            if airport:
                code, icao, iata = airport_codes(row)
                if row["type"] == "closed" or not code:
                    continue
            else:
                code = row["ident"]
                if not re.fullmatch("[A-Z0-9]{2,7}", code):
                    continue
            try:
                lat, lon = (float(row[key]) for key in ("latitude_deg", "longitude_deg"))
            except ValueError:
                continue
            if -90 <= lat <= 90 and -180 <= lon <= 180:
                location = [code, round(lat, 6), round(lon, 6)]
                yield location + ["APT", icao, iata, int(row["id"])] if airport else navaid(location, row)


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("source", type=Path, help="Directory with airports.csv and navaids.csv")
parser.add_argument("updated", help="UTC date from the upstream Last-Modified header")
parser.add_argument("output", type=Path)
args = parser.parse_args()
airports = sorted(records(args.source / "airports.csv", True))
navaids = sorted(records(args.source / "navaids.csv", False))
metadata = {
    "updated": args.updated,
    "airports": len(airports),
    "iataAirports": sum(bool(row[5]) for row in airports),
    "icaoAirports": sum(bool(row[4]) for row in airports),
    "navaids": len(navaids),
}
with args.output.open("w", encoding="utf-8") as stream:
    header = json.dumps(metadata, separators=(",", ":"))
    stream.write('window.MCDU_NAV_DATA = ' + header[:-1] + ',"points":[\n')
    stream.write(",\n".join(json.dumps(row, separators=(",", ":")) for row in airports + navaids))
    stream.write("\n]};\n")
