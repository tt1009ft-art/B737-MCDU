(function (root) {
  'use strict';

  const takeoffModes = Object.freeze(['TO', 'TO-1', 'TO-2', 'TO-B']);
  const climbModes = Object.freeze(['CLB', 'CLB-1', 'CLB-2']);
  const airModes = Object.freeze(['AUTO', 'GA', 'CON', 'CLB', 'CRZ', 'CLB-1', 'CLB-2']);
  const syntheticModes = Object.freeze([...new Set([...takeoffModes, ...airModes.slice(1)])]);
  const validN1 = value => Number.isFinite(value) && value > 0 && value <= 110;

  function automaticClimb(takeoff, candidates) {
    if (!takeoff || !Number.isFinite(takeoff.thrust)) return null;
    const eligible = candidates.filter(candidate => candidate?.valid && Number.isFinite(candidate.thrust) &&
      candidate.conditions === takeoff.conditions && candidate.thrust <= takeoff.thrust);
    return eligible.sort((a,b) => b.thrust - a.thrust)[0]?.mode || null;
  }

  function read(perf, config, context) {
    const takeoffMode = perf.takeoffThrustMode === 'TO-B' && !config.allowBump ? 'TO' : perf.takeoffThrustMode;
    const conditions = JSON.stringify([context.oatC, perf.assumedTemperatureC,
      Math.round((context.altitudeFt || 0) / 100) * 100, perf.runwaySurface]);
    const result = mode => {
      const data = perf.trainingN1[mode];
      if (!data) return { status: 'NOT_AVAILABLE', value: null };
      if (data.conditions !== conditions || (!context.onGround && takeoffModes.includes(mode))) {
        return { status: 'STALE', value: null };
      }
      return { status: 'CALCULATED', value: data.value, source: data.source || 'TRAINING ENTRY' };
    };
    const data = perf.trainingN1[takeoffMode];
    const assumedTakeoff = data?.conditions === conditions ? data : null;
    const fallbackClimb = automaticClimb(assumedTakeoff, climbModes.map(mode =>
      perf.trainingN1[mode] ? { ...perf.trainingN1[mode], mode, valid: validN1(perf.trainingN1[mode].value) } : null
    ));
    const climb = perf.manualClimbMode || fallbackClimb;
    const activeMode = context.onGround ? takeoffMode :
      perf.airThrustMode !== 'AUTO' ? perf.airThrustMode : context.phase === 'GA' ? 'GA' : context.phase === 'CLB' ? climb || 'CLB' : context.phase === 'DES' ? 'CON' : 'CRZ';
    return { takeoffMode, climb, activeMode, conditions,
      selectionMode: context.onGround || perf.airThrustMode !== 'AUTO' ? 'MANUAL' : 'AUTO',
      takeoffLimit: result(takeoffMode),
      activeLimit: result(activeMode), result, dataSource: 'TRAINING ENTRY ONLY' };
  }

  const api = { takeoffModes, climbModes, airModes, syntheticModes, validN1, automaticClimb, read };
  if (typeof module === 'object') module.exports = api;
  else root.McduEngineModel = api;
})(globalThis);
