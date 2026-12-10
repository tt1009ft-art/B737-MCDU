"""Build optional, published radio metadata matched to the offline navigation snapshots."""
import argparse
from collections import defaultdict
import csv
import io
import json
from pathlib import Path
from zipfile import ZipFile

from airport_codes import airport_codes


def csv_file(path):
    with path.open(encoding="utf-8-sig", newline="") as data:
        yield from csv.DictReader(data)


def faa_rows(archive, table):
    with archive.open(table + ".csv") as file:
        yield from csv.DictReader(io.TextIOWrapper(file, encoding="utf-8-sig", newline=""))


def value(row, field, minimum, maximum):
    try:
        result = float(row[field])
    except (TypeError, ValueError):
        return None
    return result if minimum <= result <= maximum else None


def coordinates(row):
    lat = value(row, "LAT_DECIMAL", -90, 90)
    lon = value(row, "LONG_DECIMAL", -180, 180)
    return [round(lat, 7), round(lon, 7)] if lat is not None and lon is not None else None


def build_ils(directory, airports_csv):
    by_icao = defaultdict(set)
    by_local = defaultdict(set)
    for row in csv_file(airports_csv):
        if row["iso_country"] == "US" and row["type"] != "closed" and airport_codes(row)[0]:
            if row["icao_code"]:
                by_icao[row["icao_code"]].add(row["id"])
            for alias in ("ident", "local_code", "gps_code"):
                if row[alias]:
                    by_local[row[alias]].add(row["id"])
    sites = {}
    with ZipFile(directory / "APT.zip") as airport:
        for row in faa_rows(airport, "APT_BASE"):
            if row["COUNTRY_CODE"] != "US":
                continue
            match = by_icao.get(row["ICAO_ID"]) or by_local.get(row["ARPT_ID"], set())
            if len(match) == 1:
                sites[row["SITE_NO"]], = match
    with ZipFile(directory / "ILS.zip") as ils:
        def key(row):
            return tuple(row[name] for name in ("SITE_NO", "SITE_TYPE_CODE", "RWY_END_ID", "ILS_LOC_ID", "SYSTEM_TYPE_CODE"))

        def operational(row):
            return row["COMPONENT_STATUS"].startswith("OPERATIONAL")

        gs = {}
        for row in faa_rows(ils, "ILS_GS"):
            coord = coordinates(row)
            angle = value(row, "G_S_ANGLE", 1, 10)
            elev = value(row, "SITE_ELEVATION", -2000, 18000)
            if operational(row) and coord and angle is not None and elev is not None:
                gs[key(row)] = [*coord, elev, angle]
        dme = {}
        for row in faa_rows(ils, "ILS_DME"):
            coord = coordinates(row)
            elev = value(row, "SITE_ELEVATION", -2000, 18000)
            if operational(row) and coord and row["CHANNEL"]:
                dme[key(row)] = [*coord, elev, row["CHANNEL"]]
        values = {}
        for row in faa_rows(ils, "ILS_BASE"):
            ref = sites.get(row["SITE_NO"])
            freq = value(row, "LOC_FREQ", 108.10, 111.95)
            if not ref or row["SYSTEM_TYPE_CODE"] not in {"LS", "LD"} or freq is None:
                continue
            end = row["RWY_END_ID"]
            if end and len(end.rstrip("LCR")) == 1:
                end = "0" + end
            item = key(row)
            position = coordinates(row)
            token = ref + "/" + end + "/" + row["ILS_LOC_ID"] + "/" + str(round(freq * 1000))
            values[token] = [position, gs.get(item), dme.get(item), operational(row)]
    return values


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("airports", type=Path)
parser.add_argument("navaids", type=Path)
parser.add_argument("nasr", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
stations = [[row["ident"], round(float(row["latitude_deg"]), 6), round(float(row["longitude_deg"]), 6),
             row["type"], row["usageType"]] for row in csv_file(args.navaids)
            if row["usageType"] in {"HI", "LO", "BOTH", "TERMINAL"} and row["latitude_deg"] and row["longitude_deg"]]
data = {"effective": "2026-11-26", "stationsUpdated": "2026-12-10",
        "stations": sorted(stations), "ils": build_ils(args.nasr, args.airports)}
args.output.write_text("window.MCDU_RADIO_DETAILS = " + json.dumps(data, separators=(",", ":")) + ";\n", encoding="utf-8")
