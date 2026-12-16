# Master verification matrix

No.10 reference: supplied SG3/SG4/SG1 excerpts and specifications. Original SG/F figures, ACMS PDF and AOM source are not available for independent comparison.

| Area | Status | Evidence |
|---|---|---|
| Four screens, swipe, common state | SIMULATED | screen-navigator, UI regression |
| ACMS MENU/REPORTS/PRINT | SIMULATED; supplied LSK map | ACMS_PAGE_REGISTRY, no10 tests |
| FDAU, ISFC, flight mode, report history | SIMULATED | FDAU_DATA_DICTIONARY, recorder tests |
| Trigger engine, captures, averages, QAR | SIMULATED | ACMS_REPORT_FORMATS, no10 tests |
| DITS/QAR/engineering reports, OEM format | UNVERIFIED / partial | FDAU_DATA_DICTIONARY |
| Maintenance groups and eligibility | SIMULATED; unverified sequences | BITE_TEST_MATRIX |
| ADIRS alignment and mode validity | SIMULATED; supplied boundaries | ADIRS_STATE_MACHINE, ADIRS_FAULT_MATRIX |
| Shared printer | SIMULATED | PRINTER-001, no10 tests |
| Authorized ATIS | adapter implemented; production NOT CONNECTED | ATIS-001, ATIS_PROVIDER_REQUIREMENTS |
| Existing safety-related aircraft/performance details | UNVERIFIED | EMERGENCY_SYSTEM_VERIFICATION, earlier matrices |
| Physical iPad and actual aircraft equipment | NOT TESTED | unavailable |

## No.10 regression result (2026-12-11 JST)

- Node.js logic: 94/94 PASS (86 existing + 8 new).
- Existing browser tests: 35/35 PASS; the two initial failures were resolved and rerun (ACARS timing, legacy alignment status).
- HOTFIX-001: 3/3 PASS. Chromium and WebKit each covered 137 registered pages, 200 views per viewport at 768×1024, 1024×768, 375×900 and 320×900. WebKit initially timed out at 200 seconds after registry growth, then passed in isolated replay with the expanded test budget.
- No.10 browser tests: 3/3 PASS, including actual touch swipes, ACMS held page, BITE abort, MSU pull and printer report persistence.
- Total 135 distinct tests passed across the completed runs. Physical iPad/Safari Home Screen, real-world equipment and original technical figures NOT TESTED.

## ATIS-002 / Ver.5.0.0 RC1

| Requirement | Implementation / verification |
|---|---|
| 49 target airports, per-airport files | Implemented; 20 supplied metadata records across 10 airports; 0 licensed real text records |
| Recorded request, ARR/DEP/COMBINED, metadata unavailable | SIMULATED local ACARS transport; original record fields retained |
| ENROUTE / missing text / missing airport | Explicit unavailable state; no actual ATIS generated |
| Manual JSON/CSV/normalized XML/text import | Implemented with all-or-nothing validation and local storage; provider-specific mappings UNVERIFIED |
| SHA-256, versioned manifest and counts | Implemented; validator/build/import tools |
| Offline IndexedDB, update check/install/restore | Implemented; validated full download before atomic install, private records retained |
| Review / pagination / Print | Existing 14-line renderer; immutable recorded source and training metadata in printer |
| Weather parsing / explicit ground surface application | SIMULATED, conservative explicit-token parsing; unknown fields null, no auto changes |
| Real licensed full-text data | BLOCKED on provider storage/redistribution permission; source review in ATIS_LICENSE.md |
| Live external ATIS | Specification superseded; no runtime backend/polling in v5 |
| Actual iPad / SG original | NOT TESTED / UNVERIFIED |

Release status: RC1 because real licensed full-text data and actual physical iPad/Safari tests remain outstanding.

### Ver.5 RC1 regression result (2026-12-11 JST)

- Node.js logic: 101/101 PASS (94 previous + 7 ATIS dataset tests). Initial manifest and all 49 airport file SHA-256 checks passed. CLI imports JSON, CSV and normalized XML passed using private authored test fixtures.
- Browser core: 24/24 PASS (FMC, PWA update, ACARS, No.10, ND, HOTFIX-002–007).
- Other existing browser tests: 14/14 PASS across completed runs. WebKit offline manifest-check initially emitted an offline rejection; SW now returns a 503 response and the case passed on rerun.
- HOTFIX-001: 3/3 PASS; Chromium and WebKit each swept all 137 pages/200 views at four viewport sizes, plus scratchpad/key touch.
- ATIS browser: 3/3 PASS — metadata-only request, private JSON/manual/XML import, review pagination, immutable printer snapshot, offline restore, interrupted installation, explicit update, rollback, duplicate/invalid record handling.
- Total: 145 distinct tests passed. Test-only authored ATIS fixtures are isolated from the bundled dataset. Physical iPad/iPhone Safari and authorized raw real ATIS are NOT TESTED / NOT AVAILABLE; release remains RC1.

## No.10-1 / Ver.5.0.1 RC1

| Requirement | Classification | Implementation evidence |
|---|---|---|
| MSU 2x2 lights, top GPS, L/IRS/R, separate ISDU, four screens | SIMULATED; provided SVG layout only | hardware CSS + adirs browser |
| NAV→ATT / ALIGN→OFF pull; no skip | DOCUMENTED (subject to supplied specification); gesture SIMULATED | adirs-002 tests |
| L STBY/R TRANSFER 2, DC ≥18V, R 300s cutoff | DOCUMENTED (supplied D01-05/06); recovery SIMULATED | adirs-002 tests |
| 13.5V ADM and 28V ISDU, AOA and horn | supplied values / SIMULATED | adirs-002; AOA voltage and gate UNVERIFIED |
| 5s check, 2s+30s ATT, low/high-latitude timing | supplied values; interpolation and boundary SIMULATED | adirs-002 tests |
| Code 03, 04, 08, 02, 09 and independent entry | DOCUMENTED supplied descriptions; actual comparison threshold and recovery UNVERIFIED | adirs-002 tests |
| ISDU display modes, key functions, code cycle | SIMULATED | adirs-002 tests; F01-13/34 geometry and format UNVERIFIED |
| F01-42 fast realign, stop, exact latch behavior | SIMULATED / UNVERIFIED | model explicit 30s fast, shutdown, fresh entry after loss |
| Validity-gated ND HDG/TRK, pressure/attitude, FMC, FDAU and BITE | SIMULATED | unit/browser and existing regression; no ARINC/physical validation |
| ATIS 49 targets, 46 candidates | Registry exact; no claim of full text | ATIS_COLLECTION_STATUS |
| ATIS public approval, retention, print, archive | policy implemented; provider grants UNVERIFIED | ATIS_LICENSE, validator |
| Public raw full text / 49 actual service types | BLOCKED | 0/49; release gate fails correctly |
| Physical iPad/iPhone and SG originals | NOT TESTED / UNVERIFIED | Actual hardware unavailable |

See RELEASE_5_0_1.md for full test results and formal release restrictions.

## RC2 ATIS factual-summary adapter

Private schema-2 validation, source-labeled service matching, independent recorded summary mode, review/print gating and wall-clock expiry: SIMULATED, tested with authored fixtures. Actual attached package authorization UNVERIFIED, NOT INSTALLED. Actual full-text public release remains BLOCKED 0/49. See [ATIS_SUMMARY_IMPORT](ATIS_SUMMARY_IMPORT.md).

- 5.1.0 RC3 MSU: [H01–H12](EMERGENCY_SPEC_ADIRS_MSU.md)。原本ハッシュ一致、提供仕様の範囲のみDOCUMENTED。

- 5.1.0 RC4: [No.10-2 I01–I17](SPECIFICATION_NO_10_2_ISDU.md); command history, edit state, power validity, 13 slots, TEST discrete and BRT. Real TEST sequence and actual device test remain UNVERIFIED / NOT TESTED respectively.
