# Takeoff Reference

**DOCUMENTED** from D18-14/15 supplied text: two pages; flaps 1/5/10/15/25; independent margins for normal and engine-out acceleration height, each 400–9,999 ft; QRH OFF shows FMC V-Speeds and QRH ON hides them. TOW represents the weight on which the confirmed speeds are based.

| Address | Page 1/2 | Page 2/2 |
|---|---|---|
| 1L / 1R | FLAPS / V1 | RW WIND / reserved |
| 2L / 2R | Selected takeoff N1 / VR | RW SLOPE/HDG / SEL/OAT |
| 3L / 3R | CG/TRIM / V2 | reserved |
| 4L / 4R | REQUEST/REJECT / GW/TOW | Acceleration height / Engine-out acceleration height |
| 5L / 5R | reserved / ACCEPT after received review | reserved |
| 6L / 6R | Preflight link / QRH | INDEX / reserved |

**SIMULATED** behavior:

- Training V-Speeds are entered directly per speed or staged with **STAGE TRAINING CANDIDATES**. Example `{"v1":121,"vr":125,"v2":130}`. Candidate values use smaller type. LSK confirmation applies only to that candidate. A confirmed value uses large type. Stored manual, candidate and uplink values remain separately identified by source. Current training confirmation is separate from aircraft controls and route EXEC.
- The select/scratchpad logic does not produce V-Speeds from runway, temperature or weight. A training trim candidate, such as `{"trim":5.0}`, requires GW and takeoff CG. Confirming takeoff flap, CG or trim data does not move the virtual flaps or stabilizer.
- A local takeoff uplink is requested on 4L, supplied in the training panel, then reviewed with smaller values. An example payload is `{"v1":124,"vr":128,"v2":132,"towKg":67000}`. Optional keys include `takeoffFlaps`, `takeoffCgPercentMac`, `takeoffWind`, `runwaySlope`, `runwayHeading`, `outsideAirTemperatureC`, `assumedTemperatureC` and `takeoffN1Limit`. Only received, current data can be accepted on 5R. Reject discards the message and preserves previously committed data.
- GW, CG, flap, airport/runway, heading, wind, slope, surface, effective OAT, SEL, rating or takeoff N1 changes invalidate the prior takeoff revision. Affected numeric results disappear from the current reference and are marked STALE. The previously recorded TOW is retained; mixed reference weights are shown as MIXED.
- QRH ON hides V-Speed display and CDS references. Stored entries remain in the training model and return if still current when QRH is OFF.
- Ground runway heading is read from the active runway database and displayed as true degrees. When absent, `/045` enters a manual heading. `U0.5` and `D1.0` enter slope. RW WIND is blank/dashed before entry; its baseline of 000/0 does not alter virtual winds. Normal and engine-out entries stay independent, and the engine-out state is a separate training input.
- 6L guidance checks position, performance, route and departure runway before linking back to INDEX. The order is a training rule.

**UNVERIFIED** — Certified V-Speed/trim/slope limits and algorithms, reference thrust calculation, precise QRH retention behavior, actual V-Speed clear rules, surface-condition LSK, one-engine-out flight guidance and the operator's preflight prompt priority. F18-14/F18-15 originals are needed. All numerical data entered here is training data.
