# ISDU-001

Independent SYS DSPL L/R selection, five display positions TEST / TK/GS / PPOS / WIND / HDG/STS, BRT control and 12 keys. The display selector and side never change MSU or FMC source. Powered down: both display windows blank. TEST marks all digits and inhibits position/heading entry; full OEM lamp-test sequence and segment layout UNVERIFIED.

- TK/GS: IR track and speed only when valid.
- PPOS: selected ADIRU computed position including synthetic drift, never unconditionally the virtual aircraft truth.
- WIND: training wind-from vector calculated from heading/TAS and track/GS; unavailable when IR/ADR/TAS unavailable. Actual atmospheric wind remains independent.
- HDG/STS: heading available per IR outputs; ATT entry is magnetic. True heading is the training reference in NAV when no verified magnetic model is available. Remaining minutes, Code display; 17 min timer displays at most 15, then counts down. Exact display coding/rounding remains UNVERIFIED.
- Start latitude with N/2 or S/8 and DDMMm; ENT then longitude E/6 or W/4 and DDDMMm; ENT sends complete coordinate to eligible aligning ADIRUs. H/5 + three digits + ENT for magnetic ATT heading. N/S/E/W and digits share physical keys; exact real keypad staging remains provisional. ENT/CLR lights reflect input or error/next-code state. CLR clears staged input or cycles status codes without erasing BITE history.
- Independent training pitch/roll and optional acceleration inputs are gated by attitude validity; absent sensors remain NCD. The software output bus includes source, value, unit, validity and timestamp; no ARINC 429 mapping is claimed.

## No.10-2 (RC4)
[Formal ISDU specification and acceptance matrix](SPECIFICATION_NO_10_2_ISDU.md) supersedes prior staged-pair UI assumptions. Latitude and longitude are sent separately on ENT, no inferred missing field. TEST is a shared discrete command and explicitly simulated preview. 6 / 7 slots reflect the supplied layout, and both displays and legends follow BRT.
