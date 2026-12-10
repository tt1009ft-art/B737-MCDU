"""Build the offline runway and US terminal-procedure catalog."""
import argparse
from collections import defaultdict
import csv
from decimal import Decimal, InvalidOperation
import io
import json
from pathlib import Path
import re
from zipfile import ZipFile

from airport_codes import airport_codes


RUNWAY = re.compile(r"(0?[1-9]|[12]\d|3[0-6])([LCR]?)")
ILS_TYPES = {"LS": "ILS", "LD": "ILS/DME"}


def ourairports(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        yield from csv.DictReader(stream)


def faa(path, table):
    with ZipFile(path) as archive, archive.open(table + ".csv") as raw:
        yield from csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig", newline=""))


def number(value):
    try:
        result = Decimal(value)
    except InvalidOperation:
        return None
    return float(result) if result.is_finite() else None


def runway_id(value):
    match = RUNWAY.fullmatch(value.strip().upper())
    return match[1].zfill(2) + match[2] if match else ""


def known_airports(path):
    for row in ourairports(path):
        lat = number(row["latitude_deg"])
        lon = number(row["longitude_deg"])
        code, _, _ = airport_codes(row)
        if (row["type"] != "closed" and code and lat is not None and lon is not None
                and -90 <= lat <= 90 and -180 <= lon <= 180):
            yield row


def match_faa_airports(airports, apt_zip):
    by_icao = defaultdict(set)
    by_local = defaultdict(set)
    for ref, row in airports.items():
        if row["iso_country"] != "US":
            continue
        if row["icao_code"]:
            by_icao[row["icao_code"]].add(ref)
        for code in (row["ident"], row["gps_code"], row["local_code"]):
            if code:
                by_local[code].add(ref)
    by_faa_id = {}
    by_site = {}
    for row in faa(apt_zip, "APT_BASE"):
        if row["COUNTRY_CODE"] != "US":
            continue
        matches = by_icao.get(row["ICAO_ID"]) or by_local.get(row["ARPT_ID"], set())
        if len(matches) == 1:
            ref, = matches
            by_faa_id[row["ARPT_ID"]] = ref
            by_site[row["SITE_NO"]] = ref
    return by_faa_id, by_site


def runways(path, airports):
    records = defaultdict(dict)
    for row in ourairports(path):
        ref = row["airport_ref"]
        if ref not in airports or row["closed"] != "0":
            continue
        length = number(row["length_ft"])
        surface = row["surface"]
        for end in ("le", "he"):
            name = runway_id(row[end + "_ident"])
            if not name:
                continue
            heading = number(row[end + "_heading_degT"])
            heading = heading if heading is not None and 0 <= heading <= 360 else None
            lat = number(row[end + "_latitude_deg"])
            lon = number(row[end + "_longitude_deg"])
            elevation = number(row[end + "_elevation_ft"])
            threshold = [lat, lon, elevation] if lat is not None and lon is not None and -90 <= lat <= 90 and -180 <= lon <= 180 else None
            record = [name, int(length) if length and length > 0 else None, surface, heading, threshold]
            # Keep the documented dimension when duplicate runway-end rows exist.
            previous = records[ref].get(name)
            if not previous or (record[1] or 0) > (previous[1] or 0):
                records[ref][name] = record
    return {ref: sorted(ends.values()) for ref, ends in records.items()}


def localizers(path, by_site):
    records = defaultdict(set)
    for row in faa(path, "ILS_BASE"):
        ref = by_site.get(row["SITE_NO"])
        system = ILS_TYPES.get(row["SYSTEM_TYPE_CODE"])
        runway = runway_id(row["RWY_END_ID"])
        frequency = number(row["LOC_FREQ"])
        if not ref or not system or not runway or frequency is None:
            continue
        if not 108.10 <= frequency <= 111.95:
            continue
        bearing = number(row["APCH_BEAR"])
        magnetic_course = bearing if bearing is not None and 0 <= bearing <= 360 else None
        course_text = "" if magnetic_course is None else f"{magnetic_course:.2f}"
        records[ref].add((runway, row["ILS_LOC_ID"], f"{frequency:.2f}", course_text, system))
    return {ref: sorted(entries) for ref, entries in records.items()}


def procedures(path, group, by_faa_id):
    published = set()
    name_col = group + "_COMPUTER_CODE"
    name_side = 0 if group == "DP" else -1
    for row in faa(path, group + "_BASE"):
        code = row[name_col]
        if code and (group == "STAR" or row["GRAPHICAL_DP_TYPE"] == "SID"):
            published.add(code)

    transitions = defaultdict(set)
    for row in faa(path, group + "_RTE"):
        code = row[name_col]
        transition = row["TRANSITION_COMPUTER_CODE"]
        if code in published and transition and row["ROUTE_PORTION_TYPE"] == "TRANSITION":
            transitions[code].add(transition.split(".")[-1 if group == "DP" else 0])

    records = defaultdict(dict)
    for row in faa(path, group + "_APT"):
        code = row[name_col]
        ref = by_faa_id.get(row["ARPT_ID"])
        if not ref or code not in published:
            continue
        procedure = code.split(".")[name_side]
        runways, entries = records[ref].setdefault(procedure, (set(), set()))
        value = row["RWY_END_ID"]
        runway = "ALL" if value == "ALL" else runway_id(value)
        if runway:
            runways.add(runway)
        entries.update(transitions[code])
    return {ref: [[name, sorted(runways), sorted(entries)]
                  for name, (runways, entries) in sorted(procedures.items())]
            for ref, procedures in records.items()}


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("airports", type=Path, help="OurAirports airports.csv used for nav-data.js")
parser.add_argument("runways", type=Path, help="OurAirports runways.csv")
parser.add_argument("faa", type=Path, help="Directory containing NASR APT.zip, ILS.zip, DP.zip and STAR.zip")
parser.add_argument("runways_updated")
parser.add_argument("faa_effective")
parser.add_argument("output", type=Path)
args = parser.parse_args()
airports = {row["id"]: row for row in known_airports(args.airports)}
by_id, by_site = match_faa_airports(airports, args.faa / "APT.zip")
tables = [runways(args.runways, airports), localizers(args.faa / "ILS.zip", by_site),
          procedures(args.faa / "DP.zip", "DP", by_id), procedures(args.faa / "STAR.zip", "STAR", by_id)]
refs = sorted(set().union(*tables), key=int)
counts = {name: sum(map(len, table.values())) for name, table in zip(("runways", "ils", "sid", "star"), tables)}
metadata = {"runwaysUpdated": args.runways_updated, "faaEffective": args.faa_effective, "counts": counts}
with args.output.open("w", encoding="utf-8") as out:
    out.write("window.MCDU_TERMINAL_DATA = " + json.dumps(metadata, separators=(",", ":"))[:-1] + ',"airports":{\n')
    out.write(",\n".join(json.dumps(ref) + ":" + json.dumps([table.get(ref, []) for table in tables], separators=(",", ":"))
                        for ref in refs))
    out.write("\n}};\n")
