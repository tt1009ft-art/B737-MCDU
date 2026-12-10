(function (root) {
  'use strict';

  function defaultInputs() {
    return { fuelKg: 5000, fuelFlowKgPerHour: 0, fuelValid: true, actualOatC: null, tatValid: true,
      actualEngine1N1: null, actualEngine2N1: null, actualFlaps: null, actualStabilizer: null, engineOut: false };
  }

  function read(inputs) {
    const valid = inputs.fuelValid && Number.isFinite(inputs.fuelKg) && inputs.fuelKg >= 0 && inputs.fuelKg <= 300000;
    return { valid, weightKg: valid ? inputs.fuelKg : null,
      oatC: inputs.tatValid && Number.isFinite(inputs.actualOatC) ? inputs.actualOatC : null };
  }

  function consume(inputs, elapsedMs) {
    if (!(elapsedMs > 0) || !(inputs.fuelKg > 0) ||
        !Number.isFinite(inputs.fuelFlowKgPerHour) || inputs.fuelFlowKgPerHour <= 0) return false;
    inputs.fuelKg = Math.max(0, inputs.fuelKg - inputs.fuelFlowKgPerHour * elapsedMs / 3600000);
    return true;
  }
  const api = { defaultInputs, read, consume };
  if (typeof module === 'object') module.exports = api;
  else root.McduFqis = api;
})(globalThis);
