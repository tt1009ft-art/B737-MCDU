# Thrust and N1 Limits

**DOCUMENTED** from the supplied D18-13 description: ground and in-air presentations differ; ground TO, TO-1, TO-2 and configured TO-B are available. CLB, CLB-1, CLB-2 can be selected. In air the display offers AUTO, GA, CON, CLB, CRZ, CLB-1 and CLB-2. AUTO is the initial in-air mode. Automatic climb selection seeks the highest valid comparable thrust at or below the selected takeoff rating. Numeric N1 limit is a reference for CDS/Autothrottle. Actual engine N1 is independent.

**SIMULATED** implementation:

- Ground 2L–5L select takeoff rating and mark ACT. TO-B is hidden unless enabled in Performance Training Controls. Ground 2R–4R select climb rating and show SEL. Automatic choices only compare the operator-supplied comparable thrust of entries stamped with the same simulated temperature, assumed temperature, altitude bin and runway condition. There is no comparison between unlike numeric N1 percentages.
- Air AUTO uses the current training phase as input. CRZ maps to CRZ, CLB uses a valid climb choice or CLB, and DES maps to CON. Manual left selection uses the displayed mode, and CLB-2 uses 6R. Manual selection precedence and exact transitions remain unverified.
- 1L SEL/OAT on N1 LIMIT and 2R SEL/OAT on TAKEOFF REF 2/2 use the same state. `45/20C` sets assumed and manual OAT, and `/68F` sets manual OAT only. Actual OAT from the virtual air-data source remains independent. Fixed rating and assumed temperature are retained separately and are not combined by an invented engine algorithm.
- With no training N1 entry or when its conditions change, the result is unavailable or stale. Use **STORE TRAINING N1** for a deliberately hypothetical limit and optional comparable score in the current conditions. A locally accepted takeoff uplink may supply a training N1 reference too. CDS and Autothrottle expose a reference without moving the simulated engines or setting actual N1.

**UNVERIFIED** — Real engine tables, TO-B configuration criteria, intermix of fixed derate and SEL, thrust/temperature limits, F18-13 in-air left/right action assignments and ATA 22/73 transition logic. The selected mode changes even when no numeric N1 reference exists.
