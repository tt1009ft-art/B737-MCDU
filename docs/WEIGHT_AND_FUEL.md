# Weight and Fuel

**DOCUMENTED** from the supplied specification: `GW = ZFW + effective fuel`. Effective fuel uses PLAN when available and actual FQIS otherwise. A new GW entry, a training ENGINE START event, or changing to AIR clears PLAN. Reserve fuel is an independent planning value.

**SIMULATED** implementation:

| Source or event | State transition |
|---|---|
| GW scratchpad entry | Stores GW authority, clears PLAN, derives ZFW if actual fuel is valid |
| ZFW scratchpad entry | Stores ZFW authority, derives GW using effective fuel |
| PLAN fuel | Replaces the planning fuel input only. Virtual tanks and FQIS are unchanged |
| FQIS invalid | Shows actual fuel unavailable. With no PLAN, an anchored value is retained and the dependent value is unavailable |
| RESERVES | Sets a separate mass. The refueling or consumption state is unchanged |
| Cruise CG / takeoff CG | Separate fields. Cruise CG can have a configured default; by default it is blank |
| FLIGHT COMPLETE training event | Clears GW/ZFW, cruise CG, reserves, trip/cruise altitude, cruise wind and T/C OAT. CI, transition entry and takeoff-specific data remain stored |

Internal weights and ACARS payloads are in **kg**. CDU input and display are in thousands of the selected unit. For example, `67.0` means 67,000 kg in KG mode and 67,000 lb in LB mode. The conversion is 1 lb = 0.45359237 kg. The unit control only changes the view and how future entries are parsed. Data is not re-converted when switching units. `GW/CRZ CG` supports `67.0/24`, `67.0`, or `/24`. DEL removes the authoritative source if the field being deleted is the anchor. A dependent value can then be recomputed from any remaining anchor.

Saved Ver.3/4 weight strings are migrated from the old thousands-of-kg format. If both legacy GW and ZFW were present, GW is the anchor and the current derived ZFW reflects FQIS. The 5,000 kg initial virtual fuel is a training fixture inherited from the former display.

**UNVERIFIED** — Actual FQIS failure annunciation, certified weight and CG limits, fuel consumption logic, precise post-flight completion detection and the OEM response of existing takeoff speeds to weight changes. Retained training speed records carry a revision and are marked STALE when dependencies change.
