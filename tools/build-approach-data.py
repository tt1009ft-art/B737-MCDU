"""Build the offline US instrument approach chart index, without chart PDFs or leg data."""
import argparse
from collections import defaultdict
import csv
import json
from pathlib import Path
import xml.etree.ElementTree as ET


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("airports", type=Path, help="OurAirports airports.csv")
parser.add_argument("metadata", type=Path, help="FAA d-TPP d-TPP_Metafile.xml")
parser.add_argument("output", type=Path)
args = parser.parse_args()
with args.airports.open(encoding="utf-8-sig", newline="") as stream:
    domestic = {row["icao_code"] for row in csv.DictReader(stream)
                if row["iso_country"] == "US" and row["icao_code"] and row["type"] != "closed"}
root = ET.parse(args.metadata).getroot()
airports = defaultdict(set)
for airport in root.iter("airport_name"):
    code = airport.get("icao_ident")
    if code not in domestic:
        continue
    for record in airport.findall("record"):
        name = (record.findtext("chart_name") or "").strip()
        if (name and not name.startswith("COPTER") and record.findtext("chart_code") == "IAP"
                and record.findtext("useraction") != "D"):
            airports[code].add(name)

data = {
    "cycle": root.attrib["cycle"], "from": root.attrib["from_edate"], "until": root.attrib["to_edate"],
    "airports": {code: sorted(names) for code, names in sorted(airports.items())}
}
with args.output.open("w", encoding="utf-8") as stream:
    stream.write("window.MCDU_APPROACH_DATA = ")
    json.dump(data, stream, separators=(",", ":"), ensure_ascii=True)
    stream.write(";\n")
