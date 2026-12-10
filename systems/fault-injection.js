(function (root) {
  'use strict';

  function enabled(faults, id, legacy) {
    return !!id && (!!faults[id] || legacy === id);
  }

  function driftRate(value, previous) {
    return Number.isFinite(value) && value >= 0 && value <= 20 ? value : previous;
  }

  const api = { enabled, driftRate };
  if (typeof module === 'object') module.exports = api;
  else root.McduFaultInjection = api;
})(globalThis);
