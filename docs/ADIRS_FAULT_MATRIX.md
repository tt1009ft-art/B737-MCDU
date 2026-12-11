# No.10-1 ADIRS fault matrix (supplied D01-05–43; model SIMULATED)

| Condition | MSU | ISDU / CDU | System effect |
|---|---|---|---|
| IR/whole ADIRU fault | FAULT | IR NCD / BITE fault | FMC IR excluded; CAPT/FO HDG/TRK flag as applicable |
| Only ADR failed | No IR FAULT solely for ADR | ADR NCD | Valid IR retained; invalid air outputs not substituted |
| AC loss, DC ≥18 V | ON DC | Timer/valid IR as appropriate | R cutoff at 300s, L no fixed cutoff |
| DC low/lost with AC | DC FAIL | voltage state | IR/ADR still valid if otherwise healthy |
| DC low/lost without AC or R cutoff | De-energized | powered side outputs NCD | related ADM/ISDU supply assessment |
| Motion in alignment | ALIGN | 03 / IRS MOTION | restart after stationary recheck; CLR is not motion removal |
| Last-position difference >1° | ALIGN flash | 04 / ENTER IRS POSITION | repeat acknowledges mismatch, not proof of correct longitude |
| Missing position after completion | ALIGN flash | 08 / ENTER IRS POSITION | no NAV |
| Latitude mismatch after completion | ALIGN flash | SET IRS POSITION, time 0 | no NAV |
| Repeated same wrong latitude | ALIGN steady, FAULT | 02 | correction through simulated ALIGN entry; history retained |
| ATT missing magnetic heading | ATT mode | 09 / ENTER IRS HEADING | attitude valid; heading/track/position distinct |
| GPS L or R fail | GPS off for single failure | independent receiver | navigation update reevaluated |
| Both GPS receivers fail | GPS on | caution request | independent root failure; does not automatically kill IR |
| Equipment cooling fault | separate horn input | training warning | ground gated 20s delay |
| CLR/ACK/RECALL | display only | acknowledge | no root fault removal |

Actual aircraft caution latch, horn gates, power restoration, 02 threshold, precise BITE test sequence and status format remain UNVERIFIED. FDAU, ND and BITE consume the same modeled IR/ADR state; BITE diagnostic codes are not instructions for actual maintenance.

GPS単側故障はAnnunciator押下中のGPS Lampに反映、両側故障は常時反映。ACKと押下を分離。IR故障注入時は02を表示（訓練対応）。実MMR回路はUNVERIFIED。
