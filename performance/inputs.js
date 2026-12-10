(function (root) {
  'use strict';

  const altitude = text => {
    if (!/^(?:FL\d{2,3}|\d{3,5})$/.test(text)) return null;
    const ft = text.startsWith('FL') ? Number(text.slice(2)) * 100 : Number(text);
    return ft <= 45000 ? ft : null;
  };

  function temperature(text) {
    const match = /^([+-]?\d{1,3}(?:\.\d)?)([CF]?)$/.exec(text);
    if (!match) return null;
    const value = Number(match[1]);
    const celsius = match[2] === 'F' ? (value - 32) * 5 / 9 : value;
    return celsius >= -100 && celsius <= 80 ? Math.round(celsius * 10) / 10 : null;
  }

  function wind(text) {
    const match = /^(\d{3})\/(\d{1,3})$/.exec(text);
    if (!match || +match[1] > 360 || +match[2] > 250) return null;
    return { direction: +match[1] % 360, speed: +match[2] };
  }

  function displayWind(value, width = 3) {
    return value ? String(value.direction).padStart(3, '0') + '/' + String(value.speed).padStart(width, '0') : '';
  }

  function slopeHeading(text) {
    const [first, second, extra] = text.split('/');
    if (extra !== undefined || (!first && !second)) return null;
    const slope = /^[UD]\d(?:\.\d)?$/.test(first) && Number(first.slice(1)) <= 5
      ? Number(first.slice(1)) * (first[0] === 'D' ? -1 : 1) : null;
    const heading = /^\d{3}$/.test(second || '') && Number(second) <= 360 ? Number(second) : null;
    if (first && slope === null || second && heading === null) return null;
    return { slope, heading };
  }

  const speed = text => /^\d{2,3}$/.test(text) && +text >= 60 && +text <= 400 ? +text : null;
  const height = text => /^\d{3,4}$/.test(text) && +text >= 400 && +text <= 9999 ? +text : null;
  const cg = text => /^\d{1,2}(?:\.\d)?$/.test(text) && +text > 0 && +text < 100 ? +text : null;
  const costIndex = text => /^\d+(?:\.\d+)?$/.test(text) && +text <= 200 ? +text : null;
  const tolerance = text => /^\d{1,2}$/.test(text) && +text >= 5 && +text <= 30 ? +text : null;
  const flaps = text => ['1','5','10','15','25'].includes(text) ? +text : null;

  function transition(perf, route, config) {
    return perf.manualTransitionAltitudeFt ?? route?.departureTransitionAltitudeFt ?? config.transitionAltitudeFt;
  }

  function estimate(weights, cost, distance, bearing, cruiseWind) {
    if (weights.grossWeightKg === null || cost === null || !Number.isFinite(distance) || distance <= 0) {
      return { tripAltitudeFt: null, durationHours: null, fuelPredictionKg: null, econ: {} };
    }
    const econ = { CLB: Math.round(230 + cost * 0.16), CRZ: Math.round(235 + cost * 0.19), DES: Math.round(235 + cost * 0.13) };
    const tripAltitudeFt = Math.max(10000, Math.min(39000,
      Math.round((26000 + Math.min(distance, 2400) * 5 - (weights.grossWeightKg - 60000) * 0.18 + cost * 12) / 1000) * 1000));
    const component = cruiseWind && Number.isFinite(bearing)
      ? cruiseWind.speed * Math.cos((cruiseWind.direction - bearing) * Math.PI / 180) : 0;
    const durationHours = distance / Math.max(100, 370 + cost * 0.35 - component);
    const fuelPredictionKg = Math.round(durationHours * (1650 + weights.grossWeightKg * 0.012 + cost * 1.8));
    return { tripAltitudeFt, durationHours, fuelPredictionKg, econ };
  }

  const api = { altitude, temperature, wind, displayWind, slopeHeading, speed, height, cg, costIndex, tolerance, flaps, transition, estimate };
  if (typeof module === 'object') module.exports = api;
  else root.McduPerfInputs = api;
})(globalThis);
