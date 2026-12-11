# ATIS-002 licensing review

Review date: 2026-12-11 JST. Public information pages were requested using read-only HTTPS; raw ATIS was not collected. Public access does not establish permission to archive or redistribute.

| Candidate | Observed evidence | Decision for 7–14-day public snapshot |
|---|---|---|
| Japan SWIM S2005 / P2001 | P2001 public detail page returned HTTP 200; no offline-storage or redistribution authorization established. Application/authorization and data-specific terms must be confirmed with provider. | HOLD — no real text |
| ATIS.guru | Public landing page returned HTTP 200. The accessible links did not establish archive or redistribution terms. Metadata in the supplied spec only. | HOLD — no real text |
| ATIS Relay | API documentation explicitly limits caching to 24 hours and prohibits building/offering an archive. Terms §14 restrict API data redistribution without separate written agreement; attribution required. | HOLD — the proposed multi-day dataset/archive is outside the observed ordinary API terms |

Official/public pages: [Japan SWIM](https://top.swim.mlit.go.jp/swim) · [P2001](https://top.swim.mlit.go.jp/swim/servicedetails/P2001) · [ATIS.guru](https://atis.guru/) · [ATIS Relay API Terms](https://atisrelay.com/api_docs#api-terms) · [ATIS Relay Terms](https://atisrelay.com/terms).

A public raw record must have source, exact UTC issue/retrieval times, license name/evidence, explicit offline-storage and redistribution permission declarations, and original text hash. Private imports require confirmed local-storage permission and license evidence; no public redistribution declaration is required. The importer validates declarations and data integrity, while the operator must independently verify their truth and contractual scope. No content derived from a METAR, TAF, VATSIM or synthetic scenario is represented as real ATIS. No keys, secret-bearing URLs, private operational data, or unpublished source documents should be submitted to the public repository.
