(function (root) {
  'use strict';

  function create(wallTime) {
    return { wallTime, simulationTime: wallTime, rate: 1, paused: false };
  }

  function now(clock, wallTime) {
    return clock.simulationTime + (clock.paused ? 0 : Math.max(0, wallTime - clock.wallTime) * clock.rate);
  }

  function configure(clock, wallTime, options) {
    return { ...clock, simulationTime: now(clock, wallTime), wallTime, ...options };
  }

  const api = { create, now, configure };
  if (typeof module === 'object') module.exports = api;
  else root.McduClock = api;
})(globalThis);
