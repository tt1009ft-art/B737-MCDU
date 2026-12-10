(function (root) {
  'use strict';

  const radians = Math.PI / 180;

  function atAltitude(layers, altitudeFt) {
    if (!Number.isFinite(altitudeFt)) return null;
    const ordered = Object.values(layers).filter(layer => layer?.valid &&
      [layer.altitudeFt, layer.direction, layer.speed].every(Number.isFinite))
      .sort((a, b) => a.altitudeFt - b.altitudeFt);
    if (!ordered.length) return null;
    const upperIndex = ordered.findIndex(layer => layer.altitudeFt >= altitudeFt);
    if (upperIndex === -1) return ordered.at(-1);
    if (upperIndex === 0) return ordered[0];
    const lower = ordered[upperIndex - 1];
    const upper = ordered[upperIndex];
    const fraction = (altitudeFt - lower.altitudeFt) / (upper.altitudeFt - lower.altitudeFt);
    const component = fn => lower.speed * fn(lower.direction * radians) * (1 - fraction) +
      upper.speed * fn(upper.direction * radians) * fraction;
    const north = component(Math.cos);
    const east = component(Math.sin);
    const speed = Math.hypot(north, east);
    return { altitudeFt, direction: speed < 1e-8 ? 0 : (Math.atan2(east, north) / radians + 360) % 360,
      speed: speed < 1e-8 ? 0 : speed, source: 'SIMULATED INTERPOLATION', valid: true };
  }

  function headwind(wind, bearing) {
    if (!wind || !Number.isFinite(bearing)) return 0;
    return wind.speed * Math.cos((wind.direction - bearing) * radians);
  }

  const api = { atAltitude, headwind };
  if (typeof module === 'object') module.exports = api;
  else root.McduWindProfile = api;
})(globalThis);
