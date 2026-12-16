# Ver.5.1.0 RC5 — Training Launcher / ADIRS
2026-12-11 JST / Training release candidate / develop-v5 only

## Handoff deliverables
| Work | Commit | Specification |
|---|---|---|
| No.11: existing launcher verification, screenshots, slow load, history, offline | e6df49d | [Launcher](SPECIFICATION_NO_11_TRAINING_LAUNCHER.md) |
| Emergency MSU original asset, interlock, ATT latch, caution and lamp clock | a94be52 | [MSU](EMERGENCY_SPEC_ADIRS_MSU.md) |
| No.10-2: ISDU 13 characters, field commands, separate receipt, BRT/TEST | b29d0b1 | [ISDU](SPECIFICATION_NO_10_2_ISDU.md) |
| RC5 regression corrections | 728f8ff | [Master Regression](MASTER_REGRESSION_TEST.md) |

The original MSU asset and associated manifest match the separately supplied SHA-256 checksums. The private PDF instructions were used as development evidence; no manual originals or page images were committed. The source artwork is preserved byte for byte and the runtime inline asset is independently generated and checked.

## What to verify in the app
- Cover → Training Menu → MCDU; existing six future modules remain explicitly unavailable.
- Swipe right from MCDU to ADIRS; the upper ISDU and lower MSU are separate. Use SYS DSPL, position/heading keyboard, ENT/CLR, TEST, BRT; the independent per-side command records are in ADIRS Training Configuration.
- Pull by holding for 450 ms, then rotate. OFF→ALIGN and other non-protected transitions do not require Pull. ATT remains latched until OFF. Observe caution state without using this software as a real aircraft procedure.
- Return to MCDU or move to DU/Printer without restarting the shared simulation. The app's original 14-line display and relative LSK geometry remain unchanged.
- On an already installed PWA, reload while online and verify the app reports new offline cache ready before offline use. No forced deletion of localStorage or IndexedDB accompanies the update.

## Release limitations
SG4/AOM originals not directly reviewed; exact test sequence, hardware electrical timing, fault detection limits, optics and real aircraft logic remain UNVERIFIED. Real iPad/iPhone/Safari home-screen install/icon refresh and device air-plane mode are NOT TESTED. Offline is verified in desktop Chromium and Linux WebKit browser environments, not actual aircraft or devices. ATIS remains limited to previously authorized data; no new real-world ATIS text licensed or added by this handoff.

Use only for non-certified self-study; not for flight operation, navigation, performance calculations or maintenance decisions.

## Acceptance result
138 distinct model/config and 56 distinct browser tests passed across RC3–RC5; corrected failures and retry history are in [Master Regression](MASTER_REGRESSION_TEST.md). The originally skipped WebKit ND test passed on retry; WebKit HOTFIX-001 completed all 137 registered pages / 200 views in each of four viewport sizes on its isolated retry. Physical-device and original-manual validation remain outstanding. This is a candidate for review, not a certified release.
