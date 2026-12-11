# ATIS manual update guide

Application Version 5.0.0 RC1 and Dataset Version YYYY.MM.DD-rN are independent. Initial dataset 2026.12.11-r1 is draft metadata only. Review at 7–14-day intervals manually. There is no continuous live ATIS polling, backend deployment or cron.

## Private import (device)

1. Open MCDU Training Configuration → ACARS Training Configuration → ATIS Database (Recorded).
2. Choose a JSON file (`records` array or array), CSV with the exact schema field names, normalized XML (`<records><record><airportIcao>...</airportIcao>...`), or fill the manual text entry fields.
3. Confirm source, issue/retrieval UTC, code, permission to store locally and license evidence. Original text is preserved byte-for-byte as a JavaScript string; JSON escaping is reversible. Blank fields are rejected for raw records. Select the synthetic type for authored training scenarios.
4. IMPORT ATIS validates the entire batch before swapping the IndexedDB dataset. Contents remain on that device. EXPORT DATASET creates a local private copy; REVIEW and PRINT preserve the received record snapshot.
5. VIEW DATABASE INFORMATION / VIEW SOURCE INFORMATION shows per-airport availability and license status. RESTORE PREVIOUS DATASET restores the previous installed public version and retains private records. APPLY RECORDED WEATHER is explicit, only effective for ground/surface training, and does not modify the FMC route, approach, BARO selection or MCP.

XML import is for normalized provider XML mapped to the record field names; provider-specific XML schemas require an adapter once supplied. DTD/external entities are rejected. No real service is contacted by the import tool.

## Public dataset update (after documented permission)

```sh
node tools/atis-import.js /path/to/authorized-input.json --version 2026.12.18-r1 --output /tmp/public-normalized.json --public
node tools/atis-build.js --version 2026.12.18-r1 --import /tmp/public-normalized.json --archive
node tools/atis-validate.js
```

Import also accepts CSV and normalized XML. For a private normalized output omit `--public` and choose a path outside this repository. Public build verifies permission declarations, duplicates, per-airport index, actual counts and hashes. `--published-at` accepts an explicit valid UTC ISO-8601 value. Archive only lawfully redistributable records. Review the diff and source permissions before committing to `develop-v5`. Git commit publishes a consistent set of manifest and airport files. Existing target airports retain an empty `records` array when unavailable.

On the device, CHECK DATASET UPDATE fetches the same-origin published manifest with no-store and shows a newer version. INSTALL DATASET downloads/hash-checks all airport files before atomically changing the installed dataset. Interruption, malformed records, mismatch or failed storage retains the current dataset. Offline uses the last-installed IndexedDB dataset; the SW has a separately named bundled-data cache for initial setup. Application version/cache remains unchanged across dataset-only updates. Foreground startup checks published manifest, not a live ATIS API.

## Release gates

The reference sources have not established authorization for multi-day redistribution/storage of real texts. Initial dataset is therefore metadata only. Ver.5.0.0 remains RC1 until licensed real full text and device iPad/Safari installation and offline tests are available. Training simulation only; not for navigation, flight operations, maintenance or ATC.

## No.10-1 changes

Application 5.0.1 RC1; data revision remains independent. The initial collection registry and provider license registry are now mandatory for public raw snapshots. Update registry/evidence and hash through the build tool before publishing. `--archive` is rejected when the source registry does not permit archive storage; omit it unless permission includes archival/Git retention. For each actual issued service type populate `verifiedServiceTypes` and `serviceTypeEvidence` in the collection registry. `node tools/atis-validate.js --release` is a separate strict release gate and currently exits 1 (49 missing). Print/export of recorded real content requires `printExportAllowed: true`; unknown is not authorization. Same-version registry metadata can be refreshed without discarding private records.

## RC2 factual-only private review

See [ATIS_SUMMARY_IMPORT](ATIS_SUMMARY_IMPORT.md) for schema-2 private summary installation, authorization and expiry. This is not a public dataset update; do not pass a factual summary ZIP to the public raw-record build script. Only explicit private mode uses it.
