# Performance Logic — Ver.4.0 / Additional Specification No.3

## Evidence and scope

- **DOCUMENTED** means the rule appears in the user-provided D18-11–D18-15 specification. SG4 originals and F18 layouts have not been inspected.
- **SIMULATED** includes the FQIS/TAT controls, displayed calculations, selected defaults, local ACARS, candidate styles, version invalidation and page routing. All values are for training.
- **UNVERIFIED** includes the actual 737-800 performance tables, CDU entry limits, guidance transition schedules, operator configuration, and the exact warning or clear logic referenced below.

## Page access and state

| Page | Access | Shared state used |
|---|---|---|
| PERF INIT | INIT/REF INDEX 3L, RTE after activation, TAKEOFF REF when indicated, N1 LIMIT 6L | Canonical kg, FQIS, active route, flight configuration, crew inputs, ACARS review |
| PERF LIMITS | NEXT PAGE from PERF INIT, PREV PAGE to return | RTA tolerance, phase minimum and maximum, local report |
| N1 LIMIT | Function key or PERF INIT | Ground or air state, temperature, takeoff/climb/air rating, training profile |
| TAKEOFF REF | INIT/REF INDEX, RTE 2 with active route, Ground N1 LIMIT 6R | Two pages, shared takeoff values, committed runway, result revision, uplink and QRH |

On ground with an aligned ADIRU, pressing INIT REF from INIT/REF INDEX or TAKEOFF REF directly opens PERF INIT. The ordinary INDEX and function-key routes remain available. The exact direct-key gesture is SIMULATED.

The existing Performance Engine now reads canonical state through `systems/performance.js`. `performance/state.js` migrates saved legacy entries. The same cruise altitude is read by PERF INIT, CLB/CRZ/DES, LEGS and guidance. LEGS displays it in the first vacant right-hand row when room is available. Minimum and maximum speed are retained separately for each phase. A leg constraint can cap the target, and an incompatible bound suppresses the target.

## Planning values

- **DOCUMENTED** from the provided specification — CI 0–200, transition altitude default 14,000 ft, RTA tolerance 5–30 seconds with a default of 30, and manual → departure procedure → configured default priority for transition altitude.
- **SIMULATED** — COST INDEX accepts decimals. Groundspeed, actual wind and actual OAT remain independent of forecasts and targets. CRZ WIND defaults to 000/000; T/C OAT is stored in Celsius after optional Fahrenheit conversion.
- **SIMULATED** — Route, gross weight and CI gate the trip-altitude estimate. The training model uses bounded distance, weight and CI terms rounded to 1,000 ft. ECON targets are phase-specific linear CI curves. Time prediction projects forecast wind onto the initial route bearing. Fuel prediction uses an illustrative kg/h profile with gross-weight and CI terms. These are deliberately generic training relationships with no Boeing performance table or flight-planning validation.
- Trip altitude supplied in a local PERF uplink is bound to the same route, gross weight and CI before use. PROGRESS exposes the simulated fuel estimate. The existing navigation ETA continues to use actual virtual groundspeed. The tolerance is available to future RTA processing; a closed-loop RTA speed solver is UNVERIFIED / unimplemented.
- Transition altitude uses a departure altitude when the active route provides it. Current bundled SID data lacks this field; the simulator uses the manual or configured value when the source omits it.

## Local ACARS and result status

PERF INIT 5R and TAKEOFF REF 4L create local requests. In **Performance Training Controls**, select the matching kind, enter a JSON payload and press **RECEIVE LOCAL UPLINK**. The simulator records REQUESTED, UPLINK_RECEIVED and REVIEW_PENDING separately in the module. PERF INIT 6L LOAD and TAKEOFF REF 5R ACCEPT apply the relevant fields only after validation. REJECT preserves existing committed values and discards the local message. PERF LIM REPORT saves a local report that can be seen from ACARS and the training panel. All traffic is in the browser.

Example PERF INIT payload, weights in kg:

```json
{"grossWeightKg":68000,"zeroFuelWeightKg":63000,"costIndex":25,"cruiseAltitudeFt":35000,"cruiseWind":{"direction":270,"speed":35}}
```

The sample assumes default virtual fuel of 5,000 kg. Optional INIT keys include `cruiseCgPercentMac`, `plannedFuelWeightKg`, `reserveFuelWeightKg`, `tripAltitudeFt`, `topOfClimbOatC` and `transitionAltitudeFt`. Combined entries are checked for consistency before making any update.

PERF INIT 6L display priority is received LOAD, manual ERASE, then INDEX. ERASE rolls back changes in the current PERF INIT editing session. Ordinary performance edits, LOAD and takeoff confirmation use their own commits and do not arm route EXEC. The exact operator priority and ERASE semantics remain UNVERIFIED.

Numeric results have availability, input-incomplete, calculated, candidate/review, confirmation and stale conditions. A changed takeoff dependency increments a revision. A late takeoff uplink for an older revision can be rejected, and cannot be accepted as a new-condition result. The simulator displays typed errors without asserting OEM warning wording.

## Provenance

The B737 model, CFM56-7B family and workflow come from the supplied specification. Navigation and published runway headings use the existing public databases described in [Navigation](../NAVIGATION.md). Current performance numbers come from manual entries, explicit local training payloads, or the documented synthetic prediction model. No approved engine, performance, V-Speed or stabilizer trim data was supplied or bundled.

## No.4 — Enroute performance

Methods and limitations are tracked in [CLB](CLIMB_LOGIC.md), [CRZ](CRUISE_LOGIC.md), [DES](DESCENT_LOGIC.md), and [Vertical Profile](VERTICAL_PROFILE.md). Shared RTA tolerance is stored in PERF LIMITS. Economy and LRC schedules, climb rate, predicted fuel and OPT/MAX altitudes are SIMULATED. Turbulence N1 is isolated from the A/T command and FQIS actual fuel remains independent of predictions. The original aircraft coefficients are UNVERIFIED.
