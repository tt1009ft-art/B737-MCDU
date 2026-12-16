# Ver.5.0.1 RC1 — release record

Branch: develop-v5. Base: a7e27f67a401920f30d7d5d26c6389f20ae75d6a. Training only; not an operational or maintenance tool.

## Implemented

- Dark-gray MSU layout based on the supplied design; ISDU above it. Rotary/detent/pull controls, light windows, backlight, two IRS display windows, keyboard and selectors.
- Independent shared-clock L/R power, IR/ADR validity, right DC cutoff, downstream supplies, horn model, simulated alignment, position-source bookkeeping, status code and caution management.
- FMC position update eligibility with distinct GPS-only training mode, ND HDG/TRK and independent air data, modeled software signals, FDAU/ACMS and MAINT ADIRS status/history/BITE.
- ATIS-003: unchanged initial 49 target airport files, supplied collection register, provider license register, hashed manifests, explicit public approval, print/archive gates. Private import and existing dataset rollback remain subject to the source license. No real ATIS full texts have been obtained or generated.
- Existing CDU geometry, keys, four-screen swipe, ND/EFIS/NAV, ACARS, Performance, fault injection and PWA are maintained; versioned application cache and localStorage migration.

## Release gates

| Condition | Result |
|---|---|
| ADIRS MSU/ISDU control implementation | IMPLEMENTED; real dimensions and full F01 figure verification pending |
| Independent power/clock/position and integration | SIMULATED; supplied conditions implemented |
| World ATIS 49 licensed actual full texts | BLOCKED — 0/49; 46 candidate index listings, 3 alternate sources, 20 metadata-only records |
| Public data structural validation | PASS; strict `--release` correctly returns failure until licensed actual service coverage complete |
| Offline recorded replay and virtual printer | Training-fixture tests; real licensed source data not available |
| Physical iPad / iPhone Safari / Home Screen | NOT TESTED (only Linux browser emulations) |
| SG4 originals, exact algorithms and installation | UNVERIFIED |

The 5.0.1 formal release is **NOT READY**. This RC may be used for non-operational training and continued verification. No merge, tag or formal release publication on main.

## Verification and artifacts

See [Master Verification Matrix](MASTER_VERIFICATION_MATRIX.md), [No.10-1](SPECIFICATION_NO_10_1.md), [Collection status](ATIS_COLLECTION_STATUS.md), [License](ATIS_LICENSE.md), [Hardware screenshot](screenshots/adirs-5.0.1-ipad.png). The update package is generated from the actual Git diff against the base SHA, not from a mockup. Exact per-file change list is available via the Git commit.

## Reproduce

```sh
node tools/atis-validate.js
node tools/atis-validate.js --release  # expected nonzero until all 49 are licensed
node --experimental-test-isolation=none --test --test-reporter=tap $(find tests -name '*.test.cjs' ! -name '*browser*' ! -name 'hotfix-alignment*' ! -name 'ui-002*' | sort)
# Start local app server, then:
MCDU_TEST_URL=http://127.0.0.1:3000/ MCDU_TEST_WEBKIT=1 CHROMIUM_PATH=/usr/bin/chromium node --experimental-test-isolation=none --test --test-reporter=tap tests/*browser.test.cjs tests/hotfix-alignment.test.cjs tests/ui-002.test.cjs
```

### Executed checks (2026-12-11 JST)

- Node logic/validation: **117/117 passed**; zero fail/skip/cancel. Includes DC continuous timer and 18V boundary, selector/actual modes, status codes, ISDU input, ND/EFIS/FDAU/BITE validity and ATIS license policies.
- Browser suites: **46/46 distinct cases passed** across the completed suites and targeted reruns. Initial parallel run: avionics 16/16, other 21/23, geometry 6/7 (WebKit geometry timed out under parallel load). ACARS and PWA update retries subsequently passed; WebKit geometry rerun passed in 146.2 s, covering 137 registered pages / 200 views at each of four sizes. PWA test checks HTML/script coherence during activation and permits one offline reload for a coherent previous snapshot, then requires the new release. Total consolidated result: **163/163 distinct tests passed**. Linux Chromium/WebKit emulation only; actual iPad remains NOT TESTED.
- The initial two navigation regression failures reflected the intentional unaligned/failed IR TRK condition; adjusted assertions verify FMC map data remains valid while independent TRK suppresses track-oriented drawing. Targeted reruns passed.
- ACARS transient priority: entry advisory could expire before the higher-priority advisory was gone. Added a two-display-tick exposure allowance and verified QUEUE and display. Timer is SIMULATED.
- Offline ATS/PRINT verified using local authored fixture records, not real provider data.

## RC2 supplement

[ATIS summary import and archive audit](ATIS_SUMMARY_IMPORT.md). Only the local authorized summary adapter is added; no provider facts or permission evidence are published. Actual full-text and physical-device release blockers remain unchanged.

RC2 final targeted checks: 122 Node logic tests, 9 ATIS/ACARS browser tests and 1 PWA update test passed (132/132). The actual supplied archive is unapproved and remains uninstalled; no changes to data/atis. See ATIS_SUMMARY_IMPORT for counts and test limitations.
