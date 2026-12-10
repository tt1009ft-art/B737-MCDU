(function (root) {
  'use strict';

  const entries = typeof module === 'object' ? require('./inputs') : root.McduPerfInputs;
  const winds = typeof module === 'object' ? require('../navigation/wind-profile') : root.McduWindProfile;
  const profile = typeof module === 'object' ? require('../guidance/vertical-profile') : root.McduVerticalProfile;
  const modes = {
    CLB: ['ECON', 'MAX ANGLE', 'MAX RATE', 'MANUAL SPD', 'RTA', 'ENG OUT'],
    CRZ: ['ECON', 'LRC', 'MANUAL SPD', 'RTA', 'ENG OUT'],
    DES: ['ECON', 'MANUAL SPD', 'RTA']
  };
  const finite = Number.isFinite;
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

  function initial(legacyTargets = {}) {
    const manual = {};
    const selected = {};
    for (const phase of Object.keys(modes)) {
      manual[phase] = finite(legacyTargets[phase]) ? { ias: legacyTargets[phase], mach: null } : null;
      selected[phase] = manual[phase] ? 'MANUAL SPD' : 'ECON';
    }
    return { selected, manual, descentStrategy: 'PATH', requestedCruiseAltitudeFt: null, stepAltitudeFt: null,
      endAltitudeFt: null, bearingTarget: null, climbRestriction: null, rta: null, advisoryEngine: 'L',
      forecast: { transitionLevel: null, cabinDescentRateFpm: null, windLayers: {},
        taiOnAltitudeFt: null, taiOffAltitudeFt: null, isaDeviationC: null, qnhHpa: null } };
  }

  function speed(text) {
    const ias = entries.speed(text);
    if (ias !== null) return { ias, mach: null };
    const match = /^(?:M|0)?(\.\d{2,3})$/.exec(text);
    const mach = match ? Number(match[1]) : null;
    return mach !== null && mach >= 0.30 && mach <= 0.86 ? { ias: null, mach } : null;
  }

  function parse(key, text) {
    const bounded = (min, max) => /^-?\d+(?:\.\d)?$/.test(text) && Number(text) >= min && Number(text) <= max
      ? Number(text) : null;
    if (key.startsWith('spd-')) return speed(text);
    if (key.startsWith('wind-') || key === 'climbRestriction' || key === 'bearingTarget') {
      const [first, second, third, extra] = text.split('/');
      if (key.startsWith('wind-')) {
        const altitudeFt = entries.altitude(first || '');
        const wind = entries.wind((second || '') + '/' + (third || ''));
        return extra === undefined && altitudeFt !== null && wind
          ? { altitudeFt, ...wind, valid: true, source: 'CREW FORECAST' } : null;
      }
      const altitudeFt = entries.altitude(second || '');
      if (third !== undefined || altitudeFt === null) return null;
      if (key === 'bearingTarget') return /^[A-Z0-9]{2,7}$/.test(first) ? { name: first, altitudeFt } : null;
      const ias = entries.speed(first || '');
      return ias === null ? null : { ias, altitudeFt };
    }
    if (key === 'rta') {
      const match = /^([A-Z0-9]{2,7})\/(\d{2})(\d{2})(\d{2})?$/.exec(text);
      if (!match || +match[2] > 23 || +match[3] > 59 || +(match[4] || 0) > 59) return null;
      return { waypoint: match[1], seconds: +match[2] * 3600 + +match[3] * 60 + +(match[4] || 0) };
    }
    if (key === 'endAltitudeFt') return bounded(-1500, 15000);
    if (['cruiseAltitude', 'stepAltitudeFt', 'taiOnAltitudeFt', 'taiOffAltitudeFt'].includes(key)) {
      return entries.altitude(text);
    }
    if (key === 'transitionLevel') {
      const match = /^(?:FL)?(\d{2,3})$/.exec(text);
      return match && +match[1] >= 10 && +match[1] <= 450 ? +match[1] : null;
    }
    if (key === 'cabinDescentRateFpm') return bounded(100, 1000);
    if (key === 'isaDeviationC') return bounded(-50, 50);
    if (key === 'qnhHpa') return bounded(870, 1085);
    return null;
  }

  function setMode(plan, phase, mode) {
    if (!modes[phase]?.includes(mode) || mode === 'MANUAL SPD' && !plan.manual[phase]) return false;
    plan.selected[phase] = mode;
    return true;
  }

  function update(plan, key, value, now) {
    if (key.startsWith('spd-')) {
      const phase = key.slice(4);
      plan.manual[phase] = value;
      setMode(plan, phase, value ? 'MANUAL SPD' : 'ECON');
    } else if (key.startsWith('wind-')) {
      if (!value) delete plan.forecast.windLayers[key];
      else {
        const duplicate = Object.entries(plan.forecast.windLayers)
          .some(([slot, layer]) => slot !== key && layer.altitudeFt === value.altitudeFt);
        if (duplicate) return 'WIND ALT ALREADY SET';
        plan.forecast.windLayers[key] = value;
      }
    } else if (key === 'rta' && value) {
      const day = Math.floor(now / 86400000) * 86400000;
      let utc = day + value.seconds * 1000;
      if (utc < now) utc += 86400000;
      plan.rta = { waypoint: value.waypoint, utc };
    } else if (Object.hasOwn(plan.forecast, key)) plan.forecast[key] = value;
    else plan[key] = value;
    return '';
  }

  function cruiseChange(current, entry) {
    if (!finite(current) || !finite(entry) || current === entry) return 'CRZ';
    return entry > current ? 'CLB' : 'DES';
  }

  function speedRestriction(phase, altitudeFt, restriction) {
    if (phase === 'DES') return altitudeFt < 10000 ? { ias: 240, altitudeFt: 10000 } : null;
    if (phase === 'CLB' && restriction && altitudeFt < restriction.altitudeFt) return restriction;
    return null;
  }

  function economy(phase, altitudeFt, performance, mode) {
    if (!(performance.grossWeightKg > 0) || !finite(performance.costIndex) ||
        !finite(performance.cruiseAltitudeFt)) return null;
    const cost = mode === 'LRC' ? 0.25 : Math.sqrt(clamp(performance.costIndex, 0, 200) / 200);
    const mass = (performance.grossWeightKg - 62000) / 10000;
    const temperature = (performance.outsideAirTemperatureC ?? 0) / 20;
    const base = { CLB: 242, CRZ: 247, DES: 247 }[phase];
    const scale = { CLB: 39, CRZ: 31, DES: 32 }[phase];
    const flaps = performance.takeoffFlaps ?? 0;
    if (mode === 'MAX ANGLE') return { ias: Math.round(clamp(204 + 3 * mass + flaps * 0.15, 175, 245)), mach: null };
    if (mode === 'MAX RATE') return { ias: Math.round(clamp(258 + 4 * mass + flaps * 0.07, 225, 295)), mach: null };
    if (altitudeFt >= 29000) return { ias: null, mach: clamp((mode === 'LRC' ? 0.745 : 0.73) +
      0.045 * cost + 0.006 * mass - 0.003 * temperature, 0.65, 0.82) };
    return { ias: Math.round(clamp(base + scale * cost + 3 * mass - 0.8 * temperature, 200, 315)), mach: null };
  }

  function rtaPrediction(target, metrics, now, groundSpeedKt, tolerance) {
    const distance = target ? profile.distanceToWaypoint(metrics, target.waypoint) : null;
    const etaUtc = profile.predictionTime(now, distance, groundSpeedKt);
    if (etaUtc === null || !target) return { status: 'UNAVAILABLE', errorSeconds: null, etaUtc: null, speedCorrectionKt: 0 };
    const errorSeconds = (etaUtc - target.utc) / 1000;
    const timeLeft = (target.utc - now) / 1000;
    return { status: Math.abs(errorSeconds) <= tolerance ? 'WITHIN TOL' : errorSeconds > 0 ? 'LATE' : 'EARLY',
      errorSeconds, etaUtc, speedCorrectionKt: Math.abs(errorSeconds) <= tolerance ? 0 :
        timeLeft > 0 ? clamp(distance * 3600 / timeLeft - groundSpeedKt, -15, 15) : 0 };
  }

  function schedule(plan, phase, performance, altitudeFt, bounds, constraint, rta) {
    const mode = plan.selected[phase];
    const restriction = speedRestriction(phase, altitudeFt, plan.climbRestriction);
    const max = Math.min(bounds?.max ?? Infinity, restriction?.ias ?? Infinity, constraint?.speed ?? Infinity);
    const min = bounds?.min ?? 0;
    const nominal = mode === 'MANUAL SPD' ? plan.manual[phase] : economy(phase, altitudeFt, performance, mode);
    if (!nominal || min > max) return { mode, restriction, selected: nominal, ias: null, mach: null,
      limitation: min > max ? 'SPD LIMIT CONFLICT' : null };
    const iasPerMach = 661.47 * (1 - 0.0000068756 * clamp(altitudeFt, 0, 45000)) ** 2.628;
    const equivalent = nominal.ias ?? nominal.mach * iasPerMach;
    const adjusted = equivalent + (mode === 'RTA' ? rta.speedCorrectionKt : 0);
    const constrained = clamp(adjusted, min, max);
    return { mode, restriction, selected: nominal, ias: nominal.ias === null && constrained === adjusted ? null : Math.round(constrained),
      mach: nominal.mach === null || constrained !== adjusted ? null : +(constrained / iasPerMach).toFixed(3),
      limitation: constrained < adjusted ? 'MAX' : constrained > adjusted ? 'MIN' : null, max: finite(max) ? max : null };
  }

  function climbRate(mode, grossWeightKg, altitudeFt, n1Limit) {
    const base = mode === 'MAX RATE' ? 2050 : mode === 'MAX ANGLE' ? 1500 : 1700;
    const weight = finite(grossWeightKg) ? (grossWeightKg - 62000) / 60 : 0;
    const thrust = finite(n1Limit) ? (n1Limit - 90) * 15 : 0;
    return Math.round(clamp(base - weight - altitudeFt / 50 + thrust, 450, 2700));
  }

  function descentAngle(wind, bearing, forecast) {
    const thermal = (forecast.isaDeviationC ?? 0) * 0.002 + ((forecast.qnhHpa ?? 1013) - 1013) * 0.001;
    const start = forecast.taiOnAltitudeFt;
    const stop = forecast.taiOffAltitudeFt ?? 0;
    const antiIce = finite(start) && start > stop ? Math.min(0.05, (start - stop) / 300000) : 0;
    return clamp(3 + winds.headwind(wind, bearing) * 0.002 + thermal + antiIce, 2.6, 3.4);
  }

  function cruisePrediction(performance, metrics, groundSpeedKt, headwind, stepFt, phase, profilePoints) {
    const gross = performance.grossWeightKg;
    const optimumFt = finite(gross) && finite(performance.costIndex) ? Math.round(clamp(
      35000 - (gross - 62000) * 0.24 + 7 * performance.costIndex, 23000, 39000) / 100) * 100 : null;
    const maxFt = optimumFt === null ? null : Math.min(41000, optimumFt + 2500);
    const fuel = performance.actualFuelWeightKg;
    const gs = groundSpeedKt > 0 ? Math.max(60, groundSpeedKt - headwind * 0.35) : null;
    const remaining = metrics?.remainingNm;
    const hours = gs && finite(remaining) ? remaining / gs : null;
    const flow = finite(gross) && finite(performance.costIndex) ? 1550 + gross * 0.012 + performance.costIndex * 2 : null;
    let predicted = null;
    if ([fuel, hours, flow].every(finite)) {
      const climbNm = Math.max(0, profilePoints?.topOfClimb?.distanceAheadNm ?? 0);
      const descentNm = profilePoints?.topOfDescent ? Math.max(0, remaining -
        Math.max(0, profilePoints.topOfDescent.distanceAheadNm)) : phase === 'DES' ? remaining : 0;
      const cruiseNm = Math.max(0, remaining - climbNm - descentNm);
      predicted = Math.max(0, Math.round(fuel - flow * (climbNm * 1.22 + cruiseNm + descentNm * 0.65) / gs));
    }
    const baseAltitude = performance.cruiseAltitudeFt;
    const savingPercent = [stepFt, optimumFt, baseAltitude].every(finite) && hours > 0
      ? clamp((Math.abs(baseAltitude - optimumFt) - Math.abs(stepFt - optimumFt)) / 1800 - 0.3, -8, 8) : null;
    const savingFuelKg = [savingPercent, flow, hours].every(finite) ? (flow * hours * savingPercent) / 100 : null;
    return { optimumFt, maxFt, predictedFuelKg: predicted, predictedHours: hours, savingPercent,
      savingFuelKg, savingMinutes: finite(savingPercent) ? savingPercent * hours * 0.09 : null,
      fuelBelowReserve: finite(predicted) && finite(performance.reserveFuelWeightKg) && predicted < performance.reserveFuelWeightKg,
      turbulenceN1: finite(gross) ? clamp(71 + (gross - 60000) / 3000, 60, 86) : null };
  }

  const usable = (perf, dbValid) => dbValid && (perf.grossWeightKg > 0 || perf.zeroFuelWeightKg > 0) &&
    finite(perf.reserveFuelWeightKg) && finite(perf.costIndex) && perf.cruiseAltitudeFt > 0;

  const api = { initial, parse, update, setMode, cruiseChange, speedRestriction, schedule, rtaPrediction,
    climbRate, descentAngle, cruisePrediction, usable };
  if (typeof module === 'object') module.exports = api;
  else root.McduVerticalPerformance = api;
})(globalThis);
