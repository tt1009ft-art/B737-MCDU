# BITE test matrix

| System | Implemented | UNVERIFIED / pending |
|---|---|---|
| FMCS | dual state, status, fault-based simulated check | actual BITE menu, code and cross comparison protocol |
| DFCS | history, library groups, ground/auto/interactive/surface eligibility | individual surface/autopilot/FD/trim sequence |
| A/T | ground, FMC, A/P, N2 training preconditions | EEC-active detection, individual sequence / indicators |
| ADIRS | L/R status, test, history, identification, input INOP | actual fault codes except supplied 03/08/09, test sequence |
| CDS | existing DEU and DU, optical ND pattern, history | full DU/DEU/EFIS channel test coverage |
| ENGINES/APU | injected fault and DEU-buffer interface status | detailed ATA 73/49 test; NOT IMPLEMENTED |
| FQIS | shared fuel total/tank input, simulated ground check, history erase | actual FQPU tank/quantity computation |

共通テストはGROUND条件、Fault history分離、A/T/Surface preconditions、Aborted、FQIS eraseをカバーする。
