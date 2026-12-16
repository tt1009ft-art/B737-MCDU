# ADIRU power and related equipment

| Condition | Behavior from supplied D01-05/06 |
|---|---|
| Left normal | 115V AC STBY BUS |
| Right normal | 115V AC XFR BUS 2 |
| Backup | Common SW HOT BATTERY BUS (28V training voltage); each feed also has independent loss/low-voltage injection |
| Battery <18 V or no DC | Backup unavailable; AC operation remains possible |
| R on DC for 300 continuous seconds | IFSAU cutoff; R IR and ADR outputs no longer valid |
| L on DC | No R-side 300s cutoff |
| ADM L/R Pitot and Static | 13.5V DC output from corresponding operating ADIRU |
| ISDU | Either energized operating ADIRU 28V output can supply it |
| AOA reference | Availability only; voltage/servo model UNVERIFIED |

Power supply is separate from selected and actual IR mode. ADR failure does not invalidate IR and vice versa. Whole-app power OFF denotes loss of all training supplies; switching off an AC bus does not turn off DC. Recovery upon AC restoration resets the R timer; if the unit has lost all power, full alignment and fresh entry are required (SIMULATED, exact relay recovery UNVERIFIED).

Ground horn: independent DC-operation/cooling-failure timers, each grounded and active for 20 s; logical OR after delay. Audio is opt-in and local, with visual state available always. Exact F01-07 IFSAU gating/relay/reset behavior is UNVERIFIED. Acknowledge/recall in training changes annunciation only, not root faults.

SIMULATED: IR selector OFF alone does not remove powered ADR, ADM or ISDU feeds. DC operation timer and horn use the electrical source rather than IR-selected mode. Exact powered-OFF equipment behavior requires F01-05/06 comparison.
