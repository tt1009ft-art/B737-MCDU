"""Map the identifiers used for lookup in the simulator."""
import re


def airport_codes(row):
    icao = row["icao_code"] if re.fullmatch("[A-Z]{4}", row["icao_code"]) else ""
    iata = row["iata_code"] if re.fullmatch("[A-Z]{3}", row["iata_code"]) else ""
    legacy = row["icao_code"] or row["gps_code"] or row["ident"]
    legacy = legacy if re.fullmatch("[A-Z]{4}", legacy) else ""
    return icao or legacy or iata, icao, iata
