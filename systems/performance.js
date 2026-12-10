(function (root) {
  'use strict';

  function constraint(value = '') {
    const [speed, text] = value.split('/');
    const altitude = /^FL/.test(text || '') ? parseInt(text.slice(2), 10) * 100 : parseInt(text, 10);
    return { speed: Number(speed) || null, altitude: Number.isFinite(altitude) ? altitude : null,
      qualifier: /[AB]$/.test(text || '') ? text.slice(-1) : '' };
  }

  function read(perf, mode, leg) {
    const next = constraint(leg?.constraint);
    const target = Number(perf[mode + 'spd']) || null;
    const limit = Number(perf[mode + 'lim']) || null;
    const cap = Math.min(limit ?? Infinity, next.speed ?? Infinity);
    return {
      mode, grossWeight: Number(perf.gw) || null,
      speedTarget: target === null ? null : Math.min(target, cap),
      speedLimit: Number.isFinite(cap) ? cap : null,
      n1Target: Number(perf.n1Target) || null, n1Limit: Number(perf.n1Limit) || null,
      verticalConstraint: next.altitude === null ? constraint('/' + (perf.alt || '')).altitude : next.altitude
    };
  }

  const api = { read, constraint };
  if (typeof module === 'object') module.exports = api;
  else root.McduPerformance = api;
})(globalThis);
