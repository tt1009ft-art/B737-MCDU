"""Build the offline snapshot from downloaded OurAirports CSV files."""
import argparse
import csv
import json
import re
from pathlib import Path


def records(path, airport):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            code = (row["icao_code"] or row["gps_code"] or row["ident"]) if airport else row["ident"]
            if airport and (row["type"] == "closed" or not re.fullmatch("[A-Z]{4}", code)):
                continue
            if not airport and not re.fullmatch("[A-Z0-9]{2,7}", code):
                continue
            try:
                lat, lon = (float(row[key]) for key in ("latitude_deg", "longitude_deg"))
            except ValueError:
                continue
            if -90 <= lat <= 90 and -180 <= lon <= 180:
                yield [code, round(lat, 6), round(lon, 6), "APT" if airport else row["type"]]


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("source", type=Path, help="Directory with airports.csv and navaids.csv")
parser.add_argument("updated", help="UTC date from the upstream Last-Modified header")
parser.add_argument("output", type=Path)
args = parser.parse_args()
airports = sorted(records(args.source / "airports.csv", True))
navaids = sorted(records(args.source / "navaids.csv", False))
with args.output.open("w", encoding="utf-8") as stream:
    stream.write('window.MCDU_NAV_DATA = {"updated":' + json.dumps(args.updated))
    stream.write(f',"airports":{len(airports)},"navaids":{len(navaids)},"points":[\n')
    stream.write(",\n".join(json.dumps(row, separators=(",", ":")) for row in airports + navaids))
    stream.write("\n]};\n")
