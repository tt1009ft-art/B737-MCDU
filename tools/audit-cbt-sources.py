#!/usr/bin/env python3
"""Audit a supplied inventory against local PDFs. Output is private review material."""
import argparse
import hashlib
import json
import re
import subprocess
import unicodedata
import xml.etree.ElementTree as ET
from pathlib import Path

import fitz

SUBJECTS = {"M1": "04", "M3": "09", "M16": "17", "M30": "10"}
QUALIFICATION = "一等航空整備士(飛行機)"
LABEL = re.compile(r"^\s*問\s*(\d{1,2})(?:[ \t]+(\d)(?!\d))?")
CHOICE = re.compile(r"(?:^\s*|[ \t]{2,})\(\s*(\d+)\s*\)")
NS = {"x": "http://www.w3.org/1999/xhtml"}


def normalize(value):
    return unicodedata.normalize("NFKC", value or "")


def compact(value):
    return re.sub(r"\s+", "", normalize(value))


def table_code(raw):
    return re.sub(r"^M0+(?=\d)", "M", compact(raw).upper())


def poppler(path, *options):
    return subprocess.check_output(["pdftotext", *options, str(path), "-"]).decode("utf-8")


def bind_file(paths, entry):
    matches = paths.get(entry["filename"], [])
    for path in matches:
        raw = path.read_bytes()
        if hashlib.sha256(raw).hexdigest() != entry["sha256"]:
            continue
        doc = fitz.open(path)
        if len(doc) != entry["pdfPages"]:
            raise ValueError(f"Page count differs: {path.name}")
        return path, doc, len(raw)
    if matches:
        raise ValueError(f"SHA-256 differs: {entry['filename']}")
    return None


def period_title(raw):
    era, year, month = re.fullmatch(r"([HR])(\d+),(\d+)", raw).groups()
    return ("平成" if era == "H" else "令和") + ("元" if era == "R" and year == "1" else year) + "年" + month + "月期"


def answer_cells(path, page, number):
    """The table grid and an independent text extractor must agree on the cell."""
    root = ET.fromstring(poppler(path, "-f", str(number), "-l", str(number), "-bbox"))
    words = root.findall(".//x:word", NS)
    for table in page.find_tables().tables:
        rows = table.extract()
        codes = [table_code(cell) for cell in rows[0]]
        if not set(SUBJECTS).issubset(codes):
            continue
        result = {}
        for i, row in enumerate(rows[1:], start=1):
            if compact(row[0]) != str(i):
                raise ValueError("Could not verify answer-table row labels")
            for code in SUBJECTS:
                col = codes.index(code)
                box = fitz.Rect(table.rows[i].cells[col])
                raw = row[col]
                second = " ".join(word.text or "" for word in words if box.contains(fitz.Point(
                    (float(word.attrib["xMin"]) + float(word.attrib["xMax"])) / 2,
                    (float(word.attrib["yMin"]) + float(word.attrib["yMax"])) / 2,
                )))
                result[code, i] = {
                    "rawCellText": raw,
                    "independentReading": second,
                    "bbox": list(box),
                    "policy": "SINGLE" if re.fullmatch(r"[1-9]", compact(raw)) and compact(raw) == compact(second) else "UNRESOLVED",
                    "verified": False,
                }
        return result
    return {}


def question_candidates(pages, start, end):
    """Preserve candidate extraction separately from independently reviewed originals."""
    items = []
    for page_number in range(start + 1, end + 1):
        for raw in pages[page_number - 1].splitlines(keepends=True):
            line = normalize(raw)
            label = LABEL.match(line)
            # The page footer is the printed-page label, not question content.
            if re.search(r"-\s*\d+\s*/\s*\d+\s*-\s*$", line):
                continue
            if label:
                number = int(label[1])
                if label[2] and number != len(items) + 1 and int(label[1] + label[2]) == len(items) + 1:
                    number = int(label[1] + label[2])
                items.append({"originalQuestionNumber": number, "sourcePages": [],
                              "extractedLines": [], "choiceLabels": []})
            if items and raw.strip():
                current = items[-1]
                if page_number not in current["sourcePages"]:
                    current["sourcePages"].append(page_number)
                current["extractedLines"].append(raw.rstrip("\n"))
                if not label:
                    current["choiceLabels"].extend(int(choice[1]) for choice in CHOICE.finditer(line))
    return items


def audit_period(period, paths):
    raw, iso = period["period"], period["isoMonth"]
    report = {"period": raw, "isoMonth": iso, "approved": 0, "sources": [], "sections": [], "candidates": []}
    pair = {kind: bind_file(paths, period[key]) for kind, key in
            (("QUESTION_PDF", "questionPdf"), ("ANSWER_PDF", "answerPdf"))}
    if not all(pair.values()):
        report["status"] = "WAITING_FOR_PAIR"
        return report
    question_path, question_doc, _ = pair["QUESTION_PDF"]
    answer_path, answer_doc, _ = pair["ANSWER_PDF"]
    expected_title = period_title(raw)
    header = compact(answer_doc[0].get_text())
    if expected_title not in header:
        raise ValueError(f"Answer period differs: {raw}")
    revision = next((label for label in ("差替え2", "一部修正") if label in header), "受領版")
    for kind, (path, doc, size) in pair.items():
        report["sources"].append({"sourceId": f"{iso}:{kind}:{hashlib.sha256(path.read_bytes()).hexdigest()}",
                                  "originalFilename": path.name, "fileSize": size, "pdfPages": len(doc),
                                  "revisionLabel": revision if kind == "ANSWER_PDF" else "受領版", "kind": kind})
    page_number = period["answerTablePdfPage"]
    answer_page = answer_doc[page_number - 1]
    cells = answer_cells(answer_path, answer_page, page_number) if answer_page.get_text().strip() else {}
    pages = poppler(question_path, "-layout").split("\f")
    for section in period["sections"]:
        start, end = section["questionPdfPageStart"], section["questionPdfPageEnd"]
        cover = compact(pages[start - 1])
        cover_code = re.search(r"航空従事者学科試験問題(M\d+)", cover)
        raw_code = section["coverRawCode"]
        code = table_code(raw_code)
        if not cover_code or cover_code[1] != compact(raw_code):
            raise ValueError(f"Cover code differs: {raw} page {start}")
        if code not in SUBJECTS:
            report["sections"].append({"rawTableCode": raw_code, "pages": [start, end],
                                       "status": "EXCLUDED_WRONG_QUALIFICATION"})
            continue
        if QUALIFICATION not in cover or not re.search(r"科目コード:?" + SUBJECTS[code] + r"\D", cover):
            raise ValueError(f"Qualification or subject code differs: {raw} page {start}")
        count = section["expectedQuestions"]
        candidates = question_candidates(pages, start, end)
        labels = [item["originalQuestionNumber"] for item in candidates]
        if labels != list(range(1, count + 1)):
            raise ValueError(f"Question labels require review: {raw} {code}: {labels}")
        report["sections"].append({"rawTableCode": raw_code, "tableCode": code, "subjectCode": SUBJECTS[code],
                                   "pages": [start, end], "questionLabels": count, "status": "CANDIDATE"})
        for item in candidates:
            n = item["originalQuestionNumber"]
            cell = cells.get((code, n))
            agreed = cell and cell["policy"] == "SINGLE" and int(compact(cell["rawCellText"])) in item["choiceLabels"]
            item.update(id=f"{iso}:{code}:Q{n:03}", tableCode=code, answerPdfPage=page_number,
                        answerCell=cell, answerTextExtractorsAgree=bool(cell and cell["policy"] == "SINGLE"),
                        answerExtractionAgrees=bool(agreed),
                        holdReasons=["HOLD_ORIGINAL_REVIEW", "HOLD_ANSWER_REVIEW", "HOLD_EVIDENCE_MISSING",
                                     "HOLD_PERMISSION_UNVERIFIED"])
            report["candidates"].append(item)
    report["status"] = "HOLD_EVIDENCE_MISSING" if report["candidates"] else "EXCLUDED_WRONG_QUALIFICATION"
    report["answerRevision"] = revision
    report["answerTableStatus"] = "TEXT_GRID_READ" if cells else "IMAGE_REQUIRES_REVIEW"
    report["answerNotesForReview"] = [row.strip() for row in answer_page.get_text().splitlines()
                                      if re.search(r"※|変更|訂正|正解として", row)]
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("inventory", type=Path)
    parser.add_argument("pdf_directory", type=Path)
    parser.add_argument("private_report", type=Path, help="Output a *.cbt-private.json report outside public assets.")
    args = parser.parse_args()
    if not args.private_report.name.endswith(".cbt-private.json"):
        parser.error("private_report must end in .cbt-private.json")
    inventory = json.loads(args.inventory.read_text())
    paths = {}
    for path in sorted(args.pdf_directory.rglob("*.pdf")):
        paths.setdefault(path.name, []).append(path)
    reports = []
    periods = set()
    for period in inventory["periods"]:
        if period["isoMonth"] in periods:
            raise ValueError("Select one inventoried revision per period for each audit.")
        periods.add(period["isoMonth"])
        reports.append(audit_period(period, paths))
    args.private_report.parent.mkdir(parents=True, exist_ok=True)
    temporary = args.private_report.with_suffix(".tmp.cbt-private.json")
    temporary.write_text(json.dumps({"status": "REVIEW_REQUIRED", "periods": reports}, ensure_ascii=False, indent=2) + "\n")
    temporary.replace(args.private_report)
    for report in reports:
        print(report["period"], report["status"], len(report["candidates"]),
              sum(item["answerExtractionAgrees"] for item in report["candidates"]))


if __name__ == "__main__":
    main()
