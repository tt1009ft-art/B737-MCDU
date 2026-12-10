(function (root) {
  'use strict';

  function defaultInputs() {
    return { fuelKg: 5000, fuelValid: true, actualOatC: null, tatValid: true,
      actualEngine1N1: null, actualEngine2N1: null, actualFlaps: null, actualStabilizer: null, engineOut: false };
  }

  function read(inputs) {
    const valid = inputs.fuelValid && Number.isFinite(inputs.fuelKg) && inputs.fuelKg >= 0 && inputs.fuelKg <= 300000;
    return { valid, weightKg: valid ? inputs.fuelKg : null,
      oatC: inputs.tatValid && Number.isFinite(inputs.actualOatC) ? inputs.actualOatC : null };
  }

  const api = { defaultInputs, read };
  if (typeof module === 'object') module.exports = api;
  else root.McduFqis = api;
})(globalThis);
