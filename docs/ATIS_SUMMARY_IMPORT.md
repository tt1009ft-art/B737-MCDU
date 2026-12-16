# No.10-1 ATIS factual-summary supplement — 5.0.1 RC2

## Attachment audit (2026-12-11 JST)

The supplied ZIP (ATIS_v5.0.1_World_Snapshot_20261211.zip) passed ZIP CRC verification. The separate manifest matches the embedded schema-2 manifest (2026.12.11-r2); the 49-airport collection register matches the existing target set. The source data reports historical dates, not a verified live feed.

| Metric | Attached archive | Publicly installed dataset |
|---|---:|---:|
| Target airports | 49 | 49 |
| Airports with factual summaries | 44 | 0 |
| Factual records | 81 | 0 |
| ARR / DEP / COMBINED | 40 / 37 / 4 | — |
| Source-labeled records eligible for service matching after permission | 78 (41 airports) | 0 |
| Inferred COMBINED (not eligible for ARR/DEP matching) | 3 | 0 |
| Actual ATIS original full texts | 0 | 0 |
| Public redistribution/storage rights verified | 0 | 0 |

Missing summary airports: HECA, NZAA, RJGG, RPLL, SCEL. All 81 records have null issuedAtUtc and retrievedAtUtc; sourceLabelTimeUtc is supplied, not an independently verified broadcast issue time. All 81 rawText fields are null. Source validity and provider authorization remain UNVERIFIED. The supplied registry listed 46 candidate index airports; inclusion in that index is not evidence of rights. No supplied record content, ZIP, external adapter, or private license evidence was committed to GitHub. The existing public metadata-only dataset 2026.12.11-r1 remains unchanged (10 airports / 20 metadata-only records).

## Implementation

- `systems/atis/factual-summary.js` validates an explicit schema-2 factual package, exact target set and counts, unique IDs, source identity, time format, source units and fields. It requires a separate provider permission declaration and a future UTC storage deadline (at most 14 days from install). The application cannot independently verify legal evidence; the operator must verify the actual grant. Never submit or infer approval from public viewing.
- Actual source records are **not** installed on this release. If authorized later, the user extracts the JSON from their ZIP locally and imports it via MCDU > ACARS Training Configuration > ATIS Database (Recorded) > IMPORT FACTUAL SUMMARY — AUTHORIZED PRIVATE STORAGE. Supply provider name, actual evidence, deadline and explicit storage permission; only select print/export if that additional right is granted. No source access, automatic fetching, or fabricated issue/retrieval times.
- The schema-2 private slot is separate from public dataset records and rollback, in local IndexedDB. A new authorized version replaces the prior private slot atomically after full validation. Version conflicts and invalid packages leave the prior slot intact. No automatic archive is kept. Private summaries do not contribute to public ATIS full-text counts.
- Explicitly select RECORDED FACTUAL SUMMARY; this is neither actual ATIS nor the existing synthetic scenario. SEND carries the selected data mode and version over the local simulated ACARS link. The exact arrival/departure service or source-labeled COMBINED is required. Inferred generic COMBINED is retained only as metadata within an authorized summary dataset and cannot serve normal arrival/departure requests. Unsupported/missing services are unavailable. Switching off summary mode restores normal full-text behavior; no silent fallback. Actual issuance and current validity remain unknown. The existing read-review page uses the same fixed 14-line renderer and pagination, with a clearly labeled training title and source-label time.
- Local automatic replay compares source label timestamps and content identity; a dataset version change alone is not a new report. No live polling. The source units and nulls are preserved; no aircraft, FMC route, weather, BARO or runway state is modified by summary receipt.
- PRINT uses the shared spooler only when separately authorized and before expiry, with source, dataset version, UTC label, validity and NOT ORIGINAL ATIS warning. Received copies remain immutable while permitted; print/export is disabled otherwise. The generic dataset export omits all factual summaries.
- Expiry uses wall clock, not simulation time, and is checked each tick and when the application starts. Expired private dataset, received summary messages and print copies are purged without deleting unrelated user data. An explicit confirmed REMOVE command allows early deletion of private summary data and derived copies. A closed/suspended browser cannot physically delete bytes at an exact deadline; do not use durable storage where these terms cannot be met. Exported copies must be handled separately by the operator.

All adapter behavior is SIMULATED. Exact actual CDU procedures remain UNVERIFIED. The attachment's sample adapter was inspected as data, not executed or copied.

## Release gate

Ver.5.0.1 RC2 is an additional development candidate, not a formal release. The uploaded source records do not meet the required permission gate, and the actual private import is therefore **not performed**. The public release gate continues to require 49 airports of licensed actual full text with evidenced service coverage, plus physical iPad testing. Tests use authored local fixtures only; they do not establish any source rights or actual raw ATIS coverage.

## Executed RC2 checks

- ZIP CRC, 49-airport equality, separate/embedded manifest consistency, record IDs, missing airport coverage and null original-text audit: PASS. Provider permission and source content validity are not verified by these checks.
- Node logic/regression: 122/122 PASS (five new summary-specific tests).
- Chromium/WebKit ACARS and ATIS related browser suites: 9/9 PASS; includes private import denial, authorized authored fixture, explicit review mode, existing 14-line renderer, permissions, offline reload, expiry and confirmed removal. Earlier expiry test uncovered a missed background/Menu update; expiry now runs in the shared tick and the final test passed.
- PWA RC1→RC2 cache coherence/upgrade: 1/1 PASS.
- Public bundle validator: PASS; strict `--release` exits 1 as expected (no licensed full-text data).
- Total executed RC2 automated cases: 132/132 PASS across final targeted runs. RC1's previous 163-test full regression is recorded separately; the entire browser suite and physical iPad/iPhone were not rerun on RC2. All browser source records were authored fixtures (not the supplied archive).
