# ADIRS fault matrix

| Injection | SIMULATED effect |
|---|---|
| ADIRU / IR failure L/R | IR invalid, MSU FAULT, excluded from FMC update, onside ND directional flag |
| ADR failure L/R | ADR invalid independently; FDAU parameters invalid |
| AC loss | DC backup available when adequate; ON DC |
| DC loss/low | DC FAIL, IR continues if AC available |
| Motion | Code 03, restart alignment |
| Missing position / heading | Code 08 / 09 and ALIGN flash |
| GPS failure / drift | existing receiver failure and independent drift; update guidance re-evaluation |

Actual aircraft power, latch, dispatch and maintenance criteria remain UNVERIFIED.
