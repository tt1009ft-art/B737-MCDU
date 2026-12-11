# ATIS-002 licensing review

Review date: 2026-12-11 JST. Public information pages were requested using read-only HTTPS; raw ATIS was not collected. Public access does not establish permission to archive or redistribute.

| Candidate | Observed evidence | Decision for 7–14-day public snapshot |
|---|---|---|
| Japan SWIM S2005 / P2001 | P2001 public detail page returned HTTP 200; no offline-storage or redistribution authorization established. Application/authorization and data-specific terms must be confirmed with provider. | HOLD — no real text |
| ATIS.guru | Public landing page returned HTTP 200. The accessible links did not establish archive or redistribution terms. Metadata in the supplied spec only. | HOLD — no real text |
| ATIS Relay | API documentation explicitly limits caching to 24 hours and prohibits building/offering an archive. Terms §14 restrict API data redistribution without separate written agreement; attribution required. | HOLD — the proposed multi-day dataset/archive is outside the observed ordinary API terms |

Official/public pages: [Japan SWIM](https://top.swim.mlit.go.jp/swim) · [P2001](https://top.swim.mlit.go.jp/swim/servicedetails/P2001) · [ATIS.guru](https://atis.guru/) · [ATIS Relay API Terms](https://atisrelay.com/api_docs#api-terms) · [ATIS Relay Terms](https://atisrelay.com/terms).

A public raw record must have source, exact UTC issue/retrieval times, license name/evidence, explicit offline-storage and redistribution permission declarations, and original text hash. Private imports require confirmed local-storage permission and license evidence; no public redistribution declaration is required. The importer validates declarations and data integrity, while the operator must independently verify their truth and contractual scope. No content derived from a METAR, TAF, VATSIM or synthetic scenario is represented as real ATIS. No keys, secret-bearing URLs, private operational data, or unpublished source documents should be submitted to the public repository.

## No.10-1 license gate

The supplied collection register lists 46 candidate index entries; it explicitly records no verified data or permissions. The provider registry is UNVERIFIED, not approved. Japan SWIM access/application and sector-specific terms remain pending. ATIS.guru public viewing does not confer archive rights. ATIS Relay ordinary terms prohibit archival and limit cache to 24h; a separate written grant would be required before any public 7–14-day dataset. No raw collection attempted. The build validator and browser public importer require registry hashes and matched provider approval for raw public records. Archive and print authorization are distinct. Separate `githubDistributionAllowed` and `gitHistoryAllowed` grants are required for public bundled text, even if it is not copied into archive/. Git history itself retains published material; do not commit real texts where the license disallows such retention. A provider allowing a rolling 14-day cache but forbidding persistent public Git history is not suitable for this distribution.

### Provider permission inquiry draft (not sent)

Subject: Permission request for recorded ATIS in an offline training simulator

We are developing a non-certified, non-operational learning application. May we manually obtain actual recorded ARRIVAL/DEPARTURE/COMBINED ATIS snapshots, store the complete original text for 7–14 days, and distribute them with attribution in a public GitHub repository and GitHub Pages/PWA offline cache? Please clarify whether permanent Git history/archive retention, local device storage, private import, display and virtual printer/export are permitted; any restrictions on eligibility, airports, API access, attribution, expiry, service types, and whether a separate written agreement or license is required. We will not describe snapshots as current operational ATIS, and will not access or redistribute content without your permission. Please provide terms and an evidence reference. We do not request operational communications access.
