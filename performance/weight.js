(function (root) {
  'use strict';

  const poundInKg = 0.45359237;
  const validMass = value => Number.isFinite(value) && value >= 0 && value <= 300000;
  const effectiveFuel = (perf, fqis) => perf.plannedFuelWeightKg ?? fqis.weightKg;

  function enter(text, unit) {
    if (!/^\d+(?:\.\d+)?$/.test(text)) return null;
    const kg = Number(text) * 1000 * (unit === 'LB' ? poundInKg : 1);
    return validMass(kg) ? Math.round(kg) : null;
  }

  function display(kg, unit) {
    return validMass(kg) ? (kg / (unit === 'LB' ? poundInKg : 1) / 1000).toFixed(1) : '';
  }

  function resolve(perf, fqis) {
    const fuel = effectiveFuel(perf, fqis);
    const { field, value, source } = perf.weightAnchor || {};
    let gross = null;
    let zero = null;
    if (field === 'gross' && validMass(value)) {
      gross = value;
      if (fuel !== null && validMass(value - fuel)) zero = value - fuel;
    }
    if (field === 'zfw' && validMass(value)) {
      zero = value;
      if (fuel !== null && validMass(value + fuel)) gross = value + fuel;
    }
    return {
      grossWeightKg: gross, zeroFuelWeightKg: zero,
      actualFuelWeightKg: fqis.weightKg, plannedFuelWeightKg: perf.plannedFuelWeightKg,
      effectiveFuelWeightKg: fuel, reserveFuelWeightKg: perf.reserveFuelWeightKg,
      weightSources: {
        gross: gross === null ? 'UNAVAILABLE' : field === 'gross' ? source : 'CALCULATED',
        zfw: zero === null ? 'UNAVAILABLE' : field === 'zfw' ? source : 'CALCULATED',
        actualFuel: fqis.valid ? 'FQIS' : 'UNAVAILABLE',
        effectiveFuel: perf.plannedFuelWeightKg !== null ? perf.sources.plannedFuelWeightKg : fqis.valid ? 'FQIS' : 'UNAVAILABLE'
      }
    };
  }

  function setAnchor(perf, field, value, source) {
    if (field === 'gross' && value !== null) perf.plannedFuelWeightKg = null;
    if (value !== null) perf.weightAnchor = { field, value, source };
    else if (perf.weightAnchor?.field === field) perf.weightAnchor = null;
  }

  const api = { validMass, enter, display, resolve, setAnchor, effectiveFuel };
  if (typeof module === 'object') module.exports = api;
  else root.McduWeight = api;
})(globalThis);
