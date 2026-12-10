(function (root) {
  'use strict';

  const weight = typeof module === 'object' ? require('../performance/weight') : root.McduWeight;
  const inputs = typeof module === 'object' ? require('../performance/inputs') : root.McduPerfInputs;
  const state = typeof module === 'object' ? require('../performance/state') : root.McduPerfState;
  const engine = typeof module === 'object' ? require('../performance/engine-model') : root.McduEngineModel;
  const takeoff = typeof module === 'object' ? require('../performance/takeoff') : root.McduTakeoff;
  const fqisModule = typeof module === 'object' ? require('./fqis') : root.McduFqis;
  const initFields = new Set(['gwcg','plan','zfw','reserve','ci','crzAlt','crzWind','tcOat','transAlt']);

  function constraint(value = '') {
    const [speed, text] = value.split('/');
    const altitude = /^FL/.test(text || '') ? parseInt(text.slice(2), 10) * 100 : parseInt(text, 10);
    return { speed: Number(speed) || null, altitude: Number.isFinite(altitude) ? altitude : null,
      qualifier: /[AB]$/.test(text || '') ? text.slice(-1) : '' };
  }

  function read(perf, mode, leg, env = {}) {
    const legacy = perf.schema !== 1;
    if (legacy) perf = state.migrate(perf);
    const config = { ...state.config, ...env.config };
    const fqis = env.fqis || fqisModule.read(fqisModule.defaultInputs());
    const weights = weight.resolve(perf, fqis);
    const oatC = perf.manualOatC ?? fqis.oatC;
    const thrust = engine.read(perf, config, {
      phase: mode, onGround: env.onGround ?? true, oatC, altitudeFt: env.altitudeFt
    });
    const runway = env.runway;
    const runwayHeading = Number.isFinite(runway?.heading) ? runway.heading : perf.manualRunwayHeading;
    const next = constraint(leg?.constraint);
    const prediction = inputs.estimate(weights, perf.costIndex, env.routeDistance, env.routeBearing, perf.cruiseWind);
    const tripKey = JSON.stringify([env.route?.origin, env.route?.dest, perf.costIndex, weights.grossWeightKg]);
    const receivedTrip = prediction.tripAltitudeFt !== null && perf.tripUplink?.key === tripKey;
    if (receivedTrip) prediction.tripAltitudeFt = perf.tripUplink.value;
    const target = perf.speedTargets[mode] ?? prediction.econ[mode] ?? null;
    const bounds = perf.phaseLimits[mode] || {};
    const cap = Math.min(bounds.max ?? Infinity, next.speed ?? Infinity);
    const floor = bounds.min ?? 0;
    if (!legacy) {
      takeoff.synchronize(perf, [
        weights.grossWeightKg, perf.takeoffCgPercentMac, perf.takeoffFlaps, runway?.id, runway?.airport, runwayHeading,
        perf.takeoffWind, perf.runwaySlope, perf.runwaySurface, oatC, perf.assumedTemperatureC,
        thrust.takeoffMode, thrust.takeoffLimit.value
      ]);
      for (const result of Object.values(perf.speeds)) {
        if (result.revision === null && result.status !== 'UNAVAILABLE') result.revision = perf.takeoffRevision;
      }
    }
    const speeds = takeoff.speeds(perf);
    const trim = takeoff.trim(perf, weights);
    const initComplete = weights.grossWeightKg !== null && weights.zeroFuelWeightKg !== null &&
      perf.cruiseAltitudeFt !== null && perf.costIndex !== null;
    const takeoffComplete = initComplete && perf.takeoffFlaps !== null && perf.takeoffCgPercentMac !== null &&
      Object.values(speeds).every(result => result.status === 'CONFIRMED');
    return {
      ...weights, ...prediction, mode, config, cruiseAltitudeFt: perf.cruiseAltitudeFt,
      cruiseCgPercentMac: perf.cruiseCgPercentMac ?? config.defaultCruiseCg,
      takeoffCgPercentMac: perf.takeoffCgPercentMac, costIndex: perf.costIndex,
      transitionAltitudeFt: inputs.transition(perf, env.route, config),
      cruiseWindDirectionDeg: perf.cruiseWind?.direction ?? null, cruiseWindSpeedKt: perf.cruiseWind?.speed ?? null,
      cruiseWindSource: perf.sources.cruiseWind || (perf.cruiseWind ? 'DEFAULT' : 'UNAVAILABLE'),
      cruiseWindValid: !!perf.cruiseWind, topOfClimbOatC: perf.topOfClimbOatC,
      outsideAirTemperatureC: oatC, actualOatC: fqis.oatC, assumedTemperatureC: perf.assumedTemperatureC,
      takeoffFlaps: perf.takeoffFlaps,
      speedTarget: target === null || floor > cap ? null : Math.min(Math.max(floor, target), cap),
      speedConflict: floor > cap, tripKey, tripAltitudeSource: receivedTrip ? 'ACARS' : 'SIMULATED',
      speedMinimum: floor || null, speedLimit: Number.isFinite(cap) ? cap : null,
      n1Target: perf.n1Target, n1Limit: thrust.activeLimit.value,
      takeoffThrustMode: thrust.takeoffMode, climbThrustMode: thrust.climb, activeThrustMode: thrust.activeMode,
      takeoffN1Limit: thrust.takeoffLimit.value, activeN1Limit: thrust.activeLimit.value,
      thrust, runwayHeading, runwayKnown: Number.isFinite(runway?.heading), runwayId: runway?.id || '',
      takeoffWind: perf.takeoffWind ?? { direction: 0, speed: 0 },
      accelerationHeightReferenceFt: env.engineOut ? perf.engineOutAccelerationHeightFt : perf.accelerationHeightFt,
      trim, stabilizerTrim: trim.value, speeds, qrhMode: perf.qrhMode,
      v1: perf.qrhMode || speeds.v1.status !== 'CONFIRMED' ? null : speeds.v1.confirmedValueKt,
      vr: perf.qrhMode || speeds.vr.status !== 'CONFIRMED' ? null : speeds.vr.confirmedValueKt,
      v2: perf.qrhMode || speeds.v2.status !== 'CONFIRMED' ? null : speeds.v2.confirmedValueKt,
      verticalConstraint: next.altitude ?? perf.cruiseAltitudeFt, tow: takeoff.tow(perf),
      perfInitComplete: initComplete, preflightComplete: takeoffComplete && !!env.route?.origin &&
        !!env.route?.dest && !!env.runway?.id && !!env.positionComplete,
      takeoffComplete, rtaToleranceSeconds: perf.rtaTolerance, performanceDataSource: 'SIMULATED / MANUAL / LOCAL UPLINK',
      resultStatus: {
        prediction: prediction.tripAltitudeFt === null ? 'INPUT_INCOMPLETE' : 'CALCULATED',
        n1: thrust.activeLimit.status, takeoffN1: thrust.takeoffLimit.status, trim: trim.status,
        speeds: Object.fromEntries(Object.entries(speeds).map(([name, result]) => [name, result.status]))
      }
    };
  }

  const parsers = {
    zfw: (text, unit) => weight.enter(text, unit),
    plan: (text, unit) => weight.enter(text, unit),
    reserve: (text, unit) => weight.enter(text, unit),
    ci: inputs.costIndex, crzAlt: inputs.altitude, crzWind: inputs.wind,
    tcOat: inputs.temperature, transAlt: inputs.altitude, flaps: inputs.flaps,
    takeoffCg: inputs.cg, takeoffWind: inputs.wind, slope: inputs.slopeHeading,
    acceleration: inputs.height, engineOutAcceleration: inputs.height,
    rta: inputs.tolerance, v1: inputs.speed, vr: inputs.speed, v2: inputs.speed
  };

  function parse(field, text, unit) {
    if (field === 'gwcg' || field === 'selOat') {
      const [first, second, extra] = text.split('/');
      if (extra !== undefined || !first && !second) return null;
      const value = field === 'gwcg' ? weight.enter(first, unit) : inputs.temperature(first);
      const other = field === 'gwcg' ? inputs.cg(second || '') : inputs.temperature(second || '');
      if (first && value === null || second && other === null) return null;
      if (field === 'gwcg' && first && value === 0) return null;
      return { first: value, second: other };
    }
    if (field.startsWith('phase-')) return inputs.speed(text);
    if (field === 'n1Target') return /^\d+(\.\d+)?$/.test(text) && engine.validN1(+text) ? +text : null;
    return parsers[field]?.(text, unit) ?? null;
  }

  function apply(perf, key, value, model, env, source = 'MANUAL') {
    if (key === 'plan' && value !== null && !env.onGround) return 'PLAN INHIBITED';
    if (key === 'zfw' && value === 0) return 'INVALID ENTRY';
    if (key === 'gwcg' && value?.first !== null && value?.first !== undefined &&
        model.actualFuelWeightKg !== null && value.first < model.actualFuelWeightKg) return 'WEIGHT BELOW FUEL';
    if (key === 'plan' && value !== null && perf.weightAnchor?.field === 'gross' && value > perf.weightAnchor.value) {
      return 'WEIGHT BELOW FUEL';
    }
    if (key === 'slope' && value?.heading != null && model.runwayKnown) return 'HEADING FROM NAV DB';
    if (key.startsWith('phase-')) {
      const [, phase, field] = key.split('-');
      const limits = perf.phaseLimits[phase];
      if (field === 'target') perf.speedTargets[phase] = value;
      else {
        if (value !== null && (field === 'min' && limits.max != null && value > limits.max ||
          field === 'max' && limits.min != null && value < limits.min)) return 'MIN SPD ABOVE MAX';
        limits[field] = value;
      }
      return '';
    }
    if (env.page === 'PERF INIT' && initFields.has(key)) state.backupInit(perf);
    switch (key) {
      case 'gwcg':
        if (value === null || value.first !== null) weight.setAnchor(perf, 'gross', value?.first ?? null, source);
        if (value === null || value.second !== null) perf.cruiseCgPercentMac = value?.second ?? null;
        return '';
      case 'zfw': weight.setAnchor(perf, 'zfw', value, source); return '';
      case 'selOat':
        if (value === null || value.first !== null) perf.assumedTemperatureC = value?.first ?? null;
        if (value === null || value.second !== null) perf.manualOatC = value?.second ?? null;
        return '';
      case 'slope':
        if (value === null || value.slope !== null) perf.runwaySlope = value?.slope ?? null;
        if (value === null || value.heading !== null) perf.manualRunwayHeading = value?.heading ?? null;
        return '';
      case 'v1': case 'vr': case 'v2':
        if (value === null) delete perf.speeds[key];
        else takeoff.entry(perf, key, value, source, model.grossWeightKg, true);
        return '';
      default: {
        const fields = { plan: 'plannedFuelWeightKg', reserve: 'reserveFuelWeightKg', ci: 'costIndex',
          crzAlt: 'cruiseAltitudeFt', crzWind: 'cruiseWind', tcOat: 'topOfClimbOatC', transAlt: 'manualTransitionAltitudeFt',
          flaps: 'takeoffFlaps', takeoffCg: 'takeoffCgPercentMac', takeoffWind: 'takeoffWind',
          acceleration: 'accelerationHeightFt', engineOutAcceleration: 'engineOutAccelerationHeightFt',
          rta: 'rtaTolerance', n1Target: 'n1Target' };
        if (!fields[key]) return 'INVALID ENTRY';
        const field = fields[key];
        perf[field] = key === 'rta' && value === null ? 30 : value;
        if (value === null) delete perf.sources[field];
        else perf.sources[field] = source;
        return '';
      }
    }
  }

  function entry(perf, key, text, deleting, model, env) {
    const value = deleting ? null : parse(key, text, model.config.weightUnit);
    return !deleting && value === null ? 'INVALID ENTRY' : apply(perf, key, value, model, env);
  }

  function selectThrust(perf, type, mode, config) {
    if (type === 'takeoff' && engine.takeoffModes.includes(mode) && (mode !== 'TO-B' || config.allowBump)) {
      perf.takeoffThrustMode = mode;
      return '';
    }
    if (type === 'climb' && engine.climbModes.includes(mode)) { perf.manualClimbMode = mode; return ''; }
    if (type === 'air' && engine.airModes.includes(mode)) { perf.airThrustMode = mode; return ''; }
    return 'THRUST NOT AVAILABLE';
  }

  function trainN1(perf, mode, value, thrust, model) {
    if (!engine.syntheticModes.includes(mode) || !engine.validN1(value) ||
      (thrust !== null && (!Number.isFinite(thrust) || thrust <= 0))) return 'INVALID TRAINING N1';
    perf.trainingN1[mode] = { value, thrust, conditions: model.thrust.conditions };
    return '';
  }

  const uplinkFields = {
    init: { grossWeightKg: 'gwcg', zeroFuelWeightKg: 'zfw', plannedFuelWeightKg: 'plan', reserveFuelWeightKg: 'reserve',
      cruiseCgPercentMac: 'gwcg', costIndex: 'ci', tripAltitudeFt: 'tripAltitude', cruiseAltitudeFt: 'crzAlt',
      cruiseWind: 'crzWind', topOfClimbOatC: 'tcOat', transitionAltitudeFt: 'transAlt' },
    takeoff: { v1: 'v1', vr: 'vr', v2: 'v2', towKg: 'tow', takeoffFlaps: 'flaps', takeoffCgPercentMac: 'takeoffCg',
      takeoffWind: 'takeoffWind', runwaySlope: 'slope', runwayHeading: 'slope', outsideAirTemperatureC: 'selOat',
      assumedTemperatureC: 'selOat', takeoffN1Limit: 'limit' }
  };

  function validateUplink(kind, payload) {
    const fields = uplinkFields[kind];
    if (!fields || !payload || typeof payload !== 'object' || Array.isArray(payload) ||
        !Object.keys(payload).length || Object.keys(payload).some(key => !Object.hasOwn(fields, key))) return false;
    return Object.entries(payload).every(([key, value]) => {
      if (['cruiseWind','takeoffWind'].includes(key)) {
        return value && Number.isInteger(value.direction) && value.direction >= 0 && value.direction < 360 &&
          Number.isInteger(value.speed) && value.speed >= 0 && value.speed <= 250;
      }
      if (!Number.isFinite(value)) return false;
      if (key.endsWith('Kg')) return weight.validMass(value) && (['plannedFuelWeightKg','reserveFuelWeightKg'].includes(key) || value > 0);
      if (key.endsWith('C')) return value >= -100 && value <= 80;
      if (key.endsWith('Ft')) return value >= 0 && value <= 45000;
      if (key.endsWith('PercentMac')) return value > 0 && value < 100;
      if (key === 'costIndex') return value >= 0 && value <= 200;
      if (key === 'runwaySlope') return Math.abs(value) <= 5;
      if (key === 'runwayHeading') return value >= 0 && value <= 360;
      if (key === 'takeoffN1Limit') return engine.validN1(value);
      if (key === 'takeoffFlaps') return inputs.flaps(String(value)) !== null;
      return inputs.speed(String(value)) !== null;
    });
  }

  function loadUplink(kind, perf, payload, mode, leg, env) {
    if (!validateUplink(kind, payload)) return 'INVALID UPLINK';
    const next = JSON.parse(JSON.stringify(perf));
    let model = read(next, mode, leg, env);
    if (kind === 'init' && payload.grossWeightKg && payload.zeroFuelWeightKg) {
      const fuel = payload.plannedFuelWeightKg ?? model.actualFuelWeightKg;
      if (fuel === null || Math.abs(payload.grossWeightKg - payload.zeroFuelWeightKg - fuel) > 100) {
        return 'UPLINK WEIGHT CONFLICT';
      }
    }
    const staged = { ...payload };
    const pairs = kind === 'init'
      ? [['grossWeightKg', 'cruiseCgPercentMac', 'gwcg']]
      : [['outsideAirTemperatureC', 'assumedTemperatureC', 'selOat'],
         ['runwaySlope', 'runwayHeading', 'slope']];
    const settings = { ...env, page: 'UPLINK' };
    for (const [a, b, field] of pairs) {
      if (!Object.hasOwn(staged, a) && !Object.hasOwn(staged, b)) continue;
      const pair = field === 'selOat'
        ? { first: staged[b] ?? null, second: staged[a] ?? null }
        : field === 'slope'
          ? { slope: staged[a] ?? null, heading: model.runwayKnown ? null : staged[b] ?? null }
          : { first: staged[a] ?? null, second: staged[b] ?? null };
      const error = apply(next, field, pair, model, settings, 'ACARS');
      if (error) return error;
      delete staged[a];
      delete staged[b];
    }
    const speeds = {};
    for (const [name, value] of Object.entries(staged)) {
      const field = uplinkFields[kind][name];
      if (takeoff.speedNames.includes(field)) { speeds[field] = value; continue; }
      if (field === 'tow' || field === 'limit' || field === 'tripAltitude') continue;
      if (field === 'zfw' && payload.grossWeightKg) continue;
      model = read(next, mode, leg, env);
      const error = apply(next, field, value, model, settings, 'ACARS');
      if (error) return error;
    }
    if (kind === 'takeoff' && payload.takeoffN1Limit) {
      const refreshed = read(next, mode, leg, env);
      next.trainingN1[refreshed.takeoffThrustMode] = {
        value: payload.takeoffN1Limit, thrust: null, conditions: refreshed.thrust.conditions, source: 'LOCAL UPLINK'
      };
    }
    model = read(next, mode, leg, env);
    if (kind === 'init' && Object.hasOwn(payload, 'tripAltitudeFt')) {
      next.tripUplink = { value: payload.tripAltitudeFt, key: model.tripKey };
    }
    for (const [name, value] of Object.entries(speeds)) {
      takeoff.entry(next, name, value, 'ACARS', payload.towKg ?? model.grossWeightKg, true);
    }
    next.initUndo = null;
    Object.assign(perf, next);
    return '';
  }

  const api = { read, constraint, parse, entry, selectThrust, trainN1, validateUplink, loadUplink };
  if (typeof module === 'object') module.exports = api;
  else root.McduPerformance = api;
})(globalThis);
