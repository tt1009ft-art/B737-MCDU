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
