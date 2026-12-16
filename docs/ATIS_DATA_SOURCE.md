# ATIS-002 data source and coverage

Collection reference: 2026-12-11 JST. The specification supplied metadata for RJTT, RJAA, KJFK, KLAX, EGLL, WSSS, WMKK, OMDB, YSSY and SBGR; each has two service-specific records. These identifiers/timestamps are the supplied metadata, not independently re-collected or verified real text. The original retrieval timestamps and license evidence are unavailable. The raw text field and hash are null. The other 39 target airports have an explicit empty file. `node tools/atis-validate.js` computes the actual counts from the files.

| Item | Actual |
|---|---:|
| Target airports | 49 |
| Airports with supplied metadata | 10 |
| Metadata-only records | 20 |
| Licensed real ATIS full-text airports | 0 |
| Licensed real ATIS full-text records | 0 |
| Bundled synthetic records | 0 |

The app does not create real ATIS for missing records. A separately labeled synthetic scenario is available through Training Configuration. Recorded responses are sourced from the installed dataset or explicitly licensed private local import. Original text, source, issue time, retrieval time and SHA-256 are stored separately. Full text and licensing remain outstanding release gates.

Candidate sources and restrictions: [ATIS_LICENSE.md](ATIS_LICENSE.md). No credentials or unpublished technical documents are bundled.
