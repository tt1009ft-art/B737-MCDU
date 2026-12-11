# ATIS-003 collection status — 2026-12-11 JST

User-supplied initial [collection registry](../data/atis/ATIS_v5.0.1_collection_registry.json) is included unaltered. Listing is not raw availability or authorization. Its airport set exactly matches the 49 per-airport files; RPLL, SCEL and HECA require another source. All 49 remain in scope.

| Metric | Verified count |
|---|---:|
| Target | 49 |
| Candidate index entries in supplied registry | 46 |
| Other source required | 3 |
| Prior metadata-only airport coverage | 10 |
| Prior metadata records (not full text) | 20 |
| Real full-text airports | 0 |
| Public licensed airports | 0 |
| Arrival / departure / combined licensed full texts | 0 / 0 / 0 |
| Missing licensed full-text airports | 49 |
| Verified issued-service-type coverage | 0 / 49 |

Initial public dataset is unchanged metadata-only version 2026.12.11-r1. No fabricated or restricted actual ATIS is published. [License registry](../data/atis/licenses.json) and both registries are content-hashed in the manifest. Run `node tools/atis-validate.js` for structural validation and `node tools/atis-validate.js --release` for the blocking release gate. Release gate returns nonzero until all targets have permission and evidence of all actual issued service types. For future collection, record verifiedServiceTypes and serviceTypeEvidence on each airport (ARRIVAL / DEPARTURE / COMBINED as actually offered) and actual source approval in licenses.json.

Public provider terms and inquiry draft: [ATIS_LICENSE](ATIS_LICENSE.md). Full text publication requires storage, public redistribution, GitHub/PWA distribution, 14-day retention and an explicit print policy. No provider contact has been sent. Private imports are local only, subject to supplier storage policy; print/export denied unless expressly declared permitted. No live polling or operational communications.

## RC2 supplement audit

The attached schema-2 package reports 44 airports / 81 factual summaries; 78 source-labeled records at 41 airports, plus three inferred COMBINED records excluded from service matching. No raw texts and no verified permission. No data from the ZIP was installed or committed. See [ATIS summary import](ATIS_SUMMARY_IMPORT.md). All prior public-release counts remain unchanged.
