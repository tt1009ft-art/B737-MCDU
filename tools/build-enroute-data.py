"""Build a training-only US fix and regulatory airway index from FAA NASR CSV groups."""
import argparse
from collections import defaultdict
import csv
import io
import json
from pathlib import Path
import re
from zipfile import ZipFile


def read(path, table):
    with ZipFile(path) as archive, archive.open(table + ".csv") as stream:
        yield from csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8-sig", newline=""))


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("source", type=Path, help="Directory containing FIX.zip and AWY.zip from FAA NASR")
parser.add_argument("effective")
parser.add_argument("output", type=Path)
args = parser.parse_args()
ident = re.compile(r"[A-Z0-9]{2,7}")
fixes = set()
for row in read(args.source / "FIX.zip", "FIX_BASE"):
    if row["COUNTRY_CODE"] != "US" or not ident.fullmatch(row["FIX_ID"]):
        continue
    try:
        lat, lon = float(row["LAT_DECIMAL"]), float(row["LONG_DECIMAL"])
    except ValueError:
        continue
    if -90 <= lat <= 90 and -180 <= lon <= 180:
        fixes.add((row["FIX_ID"], round(lat, 6), round(lon, 6), "FIX"))

airways = defaultdict(set)
for row in read(args.source / "AWY.zip", "AWY_SEG_ALT"):
    airway, start, end = (row[field] for field in ("AWY_ID", "FROM_POINT", "TO_POINT"))
    if (row["COUNTRY_CODE"] == "US" and row["REGULATORY"] == "Y" and row["AWY_SEG_GAP_FLAG"] == "N"
            and all(ident.fullmatch(value) for value in (airway, start, end))):
        airways[airway].add((start, end))

with args.output.open("w", encoding="utf-8") as output:
    output.write("window.MCDU_ENROUTE_DATA = {\n")
    output.write('"effective":' + json.dumps(args.effective) + ',"fixes":[\n')
    output.write(",\n".join(json.dumps(row, separators=(",", ":")) for row in sorted(fixes)))
    output.write('\n],"airways":{\n')
    output.write(",\n".join(json.dumps(name) + ":" + json.dumps(sorted(segments), separators=(",", ":"))
                             for name, segments in sorted(airways.items())))
    output.write("\n}};\n")
