(function (root) {
  'use strict';

  const weight = typeof module === 'object' ? require('./weight') : root.McduWeight;
  const inputs = typeof module === 'object' ? require('./inputs') : root.McduPerfInputs;
  const takeoff = typeof module === 'object' ? require('./takeoff') : root.McduTakeoff;
  const config = Object.freeze({ weightUnit: 'KG', defaultCruiseCg: null, transitionAltitudeFt: 14000, allowBump: false });
  const initFields = [
    'weightAnchor','plannedFuelWeightKg','reserveFuelWeightKg','cruiseCgPercentMac','costIndex',
    'cruiseAltitudeFt','cruiseWind','topOfClimbOatC','manualTransitionAltitudeFt'
  ];

  function initial() {
    return {
      schema: 1, weightAnchor: null, plannedFuelWeightKg: null, reserveFuelWeightKg: null,
      cruiseCgPercentMac: null, takeoffCgPercentMac: null, costIndex: null,
      cruiseAltitudeFt: null, tripUplink: null, manualTransitionAltitudeFt: null, cruiseWind: { direction: 0, speed: 0 },
      topOfClimbOatC: null, manualOatC: null, assumedTemperatureC: null,
      takeoffFlaps: null, takeoffThrustMode: 'TO', manualClimbMode: null, airThrustMode: 'AUTO',
      takeoffWind: null, runwaySlope: null, manualRunwayHeading: null, runwaySurface: null,
      accelerationHeightFt: null, engineOutAccelerationHeightFt: null, qrhMode: false,
      speeds: {}, trainingN1: {}, trainingTrim: null, n1Target: null, takeoffSignature: null, takeoffRevision: 0,
      rtaTolerance: 30, phaseLimits: { CLB: {}, CRZ: {}, DES: {} }, speedTargets: {}, sources: {},
      initUndo: null
    };
  }

  function migrate(old) {
    const perf = initial();
    if (!old) return perf;
    if (old.schema === 1) return { ...perf, ...old, initUndo: null };
    // Legacy scratchpad weights were shown in thousands of kg. GW takes precedence if both exist.
    if (weight.enter(old.gw, 'KG') > 0) perf.weightAnchor = { field: 'gross', value: weight.enter(old.gw, 'KG'), source: 'MANUAL' };
    else if (weight.enter(old.zfw, 'KG') > 0) perf.weightAnchor = { field: 'zfw', value: weight.enter(old.zfw, 'KG'), source: 'MANUAL' };
    perf.reserveFuelWeightKg = weight.enter(old.res, 'KG');
    perf.cruiseAltitudeFt = inputs.altitude(old.alt || '');
    perf.costIndex = inputs.costIndex(old.ci || '');
    perf.takeoffCgPercentMac = inputs.cg(old.cg || '');
    perf.takeoffFlaps = inputs.flaps(old.flaps || '');
    perf.manualOatC = inputs.temperature(old.oat || '');
    perf.cruiseWind = inputs.wind(old.wind || '') || perf.cruiseWind;
    if (['TO','TO-1','TO-2'].includes(old.mode)) perf.takeoffThrustMode = old.mode;
    if (Number(old.n1Target) > 0 && Number(old.n1Target) <= 110) perf.n1Target = Number(old.n1Target);
    for (const phase of ['CLB','CRZ','DES']) {
      perf.speedTargets[phase] = Number(old[phase + 'spd']) || null;
      perf.phaseLimits[phase].max = Number(old[phase + 'lim']) || null;
    }
    for (const speed of takeoff.speedNames) {
      const candidate = inputs.speed(old[speed] || '');
      if (candidate !== null) {
        takeoff.entry(perf, speed, candidate, 'MANUAL', perf.weightAnchor?.field === 'gross' ? perf.weightAnchor.value : null, true);
        perf.speeds[speed].revision = null;
      }
    }
    return perf;
  }

  function backupInit(perf) {
    if (!perf.initUndo) perf.initUndo = JSON.parse(JSON.stringify({
      ...Object.fromEntries(initFields.map(field => [field, perf[field]])), sources: perf.sources
    }));
  }

  function eraseInit(perf) {
    if (perf.initUndo) Object.assign(perf, perf.initUndo);
    perf.initUndo = null;
  }

  function environmentEvent(perf, event, onGround) {
    if (event === 'ENGINE_START' || !onGround) {
      perf.plannedFuelWeightKg = null;
      if (perf.initUndo) perf.initUndo.plannedFuelWeightKg = null;
    }
    if (event === 'FLIGHT_COMPLETE') {
      perf.weightAnchor = null;
      perf.cruiseCgPercentMac = null;
      perf.reserveFuelWeightKg = null;
      perf.cruiseAltitudeFt = null;
      perf.tripUplink = null;
      perf.cruiseWind = null;
      perf.topOfClimbOatC = null;
      perf.initUndo = null;
      for (const key of initFields.filter(key => !['plannedFuelWeightKg','costIndex','manualTransitionAltitudeFt'].includes(key))) {
        delete perf.sources[key];
      }
    }
  }

  const api = { config, initial, migrate, backupInit, eraseInit, environmentEvent };
  if (typeof module === 'object') module.exports = api;
  else root.McduPerfState = api;
})(globalThis);
