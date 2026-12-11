# No.10-2 — Inertial System Display Unit (ISDU)
Revision 1.1 (2026-12-11 JST) / 5.1.0 RC4 / develop-v5

## Implementation and classification
- **DOCUMENTED (provided specification)**: 13 character display, 5 DSPL SEL positions, SYS DSPL L/R, 3×4 keys, individual ENT, Both ADIRU command and independent receipt, TEST position entry inhibit, status codes' labels and CLR cycling, 17/16/15 min displayed as 15, ATT latch/manual magnetic heading, BRT on display/backlight, independent power/IR/ADR validity.
- **SIMULATED**: fixed slots/right-aligned edit, compact coordinate rounding, leading zeros/dashes, valid syntax separate from command receipt, 0–359° heading, simulator brightness .1–1, command history capped at 120 records, simulated TEST preview 6+7 eights, current power feed union, 02/20 mapping to injected failures, display format and input-state policies. No actual ARINC transmission.
- **UNVERIFIED**: exact segmented display, TEST sequence/timing/restrictions, electrical switching transients, real alignment interpolation and allowable calculated-latitude mismatch, behavior at exact latitude boundaries, real fault detection thresholds and code delay, AOM and SG4 original page comparison.

## State/command contract
ISDU mode, source and uncommitted edit are separate. Each valid ENT issues one LATITUDE / LONGITUDE / HEADING command to L and R. Receiver checks its actual power, mode and failure; record includes time, field/value, sourceKind, sentTo and each result, with alignment epoch and sequence on accepted position fields. Mixed entries from different alignment epochs are not used; incomplete pair never creates NAV. CDU position and heading use the same receiver. Command history available in ADIRS training monitor. Accepted fields do not imply final position validity. Actual IR/ADR software records retain sourceSide, value, unit, validity, timestamp and sourceKind. True aircraft position is not injected into ISDU entries.

| Event | Edit buffer | Receiver |
|---|---|---|
| Numeric field prefix and digits | EDIT_LATITUDE / LONGITUDE / HEADING | not sent |
| Valid ENT | IDLE | individual command to both, independent acceptance |
| Syntax/overflow error | INVALID_ENTRY, CLR lamp | no command |
| CLR while editing | IDLE | no history change |
| CLR idle with multiple codes | selected-side index cycles | no fault reset |
| TEST selection | clears edit, disables keys | asserts Test Discrete, lamps preview only |
| TEST exit | IDLE | deasserts discrete |
| ISDU power loss | clears edit | no entry, test no longer asserted |
| SYS DSPL change | keeps edit, resets displayed code index | no receiver source alteration |
| Other DSPL change or screen switch | keeps edit | no command |
| Reload | restores supported config and committed/accepted fields; legacy staged local fields not sent | no automatic NAV/true position |

## Reference (provided excerpts only)
B737 SG4 34-21 0703: D01-05/06 pp.285–289; D01-08 p.292; D01-09 p.294; D01-13/F01-13 pp.302–303; D01-24/26 pp.324–329; D01-29 pp.334–335; D01-34–42 pp.344–361; D01-43/F01-43 pp.362–363. AOM not available. Manual originals and extracted images are not redistributed.

## Acceptance matrix
| ID | Coverage |
|---|---|
| I01 | 13 slots, five modes and 12 keys; browser |
| I02 | Source selector isolated from MSU; unit/UI |
| I03 | Both entry orders, field command test |
| I04 | Right-entry and no uncommitted writes; browser |
| I05 | Test discrete & input inhibition |
| I06 | Coordinate endpoints, minutes, overflow, CLR |
| I07 | Each receiver independently accepts/rejects |
| I08 | Both command destinations regardless of SYS DSPL |
| I09 | ATT magnetic heading / 09 |
| I10 | ATT latch even when selector NAV/ALIGN |
| I11 | 17/16/15 min clamp without shortening alignment |
| I12 | Code cycling and history retention |
| I13 | Independent 28V feeds / five-minute right DC |
| I14 | Independent IR/ADR validity |
| I15 | BRT display + key backlight, no data/mode modification |
| I16 | Browser viewport 320px through iPad, 44px checks; actual devices NOT TESTED |
| I17 | Shared FMC, CDS, ACMS, printer, CDU geometry, offline regression; see Master Regression |

Test files: `tests/isdu-10-2.test.cjs`, `tests/adirs-002.test.cjs`, `tests/msu-hotfix.test.cjs`, `tests/adirs-002-browser.test.cjs`, `tests/adirs-webkit-browser.test.cjs`, existing regression suites.

実描画: [ISDU RC4](screenshots/isdu-v5.1-rc4.png)。単体・統合ロジック回帰138件PASS。Chromium ADIRSの入力・狭幅回転・OfflineおよびMSU Pull解除、WebKitのiPad/iPhone相当幅と44px領域はPASS。H10/H11/I16の実機との差は未検証。

RC5回帰補足: POS INIT LSK5RのATT時Headingを共有ADIRUの有効なManual Magnetic Headingから生成し、通常Position入力・表示と分離。複数受理側の場合の表示優先（有効L→R）およびHeading DEL禁止はSIMULATED。D01-41提供仕様を反映し、CDU Registryの同アドレスも更新。

I01–I15: 対象単体・ブラウザでPASS（上記検証区分の範囲）。I16: Chromium/WebKitの端末相当viewport、Touch対象、既存Chromium Offline reload PASS、実機Safari/PWA NOT TESTED。I17: Master Regressionを参照。
