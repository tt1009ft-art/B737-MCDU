"""Build the offline snapshot from downloaded OurAirports CSV files."""
import argparse
import csv
import json
import re
from pathlib import Path


def airport_codes(row):
    icao = row["icao_code"] if re.fullmatch("[A-Z]{4}", row["icao_code"]) else ""
    iata = row["iata_code"] if re.fullmatch("[A-Z]{3}", row["iata_code"]) else ""
    legacy = row["icao_code"] or row["gps_code"] or row["ident"]
    legacy = legacy if re.fullmatch("[A-Z]{4}", legacy) else ""
    return icao or legacy or iata, icao, iata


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
                yield location + (["APT", icao, iata] if airport else [row["type"]])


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
