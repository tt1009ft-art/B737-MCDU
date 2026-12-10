(function (root) {
  'use strict';

  const nav = typeof module === 'object' ? require('../navigation.js') : root.McduNavigation;

  function angularDifference(first, second) {
    return Math.abs((first - second + 540) % 360 - 180);
  }

  function catalog(points, terminal, airports) {
    const dme = [];
    const vor = [];
    for (const [id, lat, lon, type] of points) {
      const station = { id, lat, lon };
      if (/DME|TAC/.test(type)) dme.push(station);
      if (type.startsWith('VOR')) vor.push(station);
    }
    const loc = [];
    for (const airport of airports) {
      const [, , , , , , ref] = airport;
      const [runways, localizers] = terminal[ref] || [[], []];
      for (const [end, id] of localizers) {
        const threshold = runways.find(runway => runway[0] === end);
        if (!threshold || !Number.isFinite(threshold[3]) || !threshold[4]) continue;
        const [, , , bearing, [lat, lon]] = threshold;
        loc.push({ id, lat, lon, bearing });
      }
    }
    return { dme, vor, loc };
  }

  function received(position, stations, range, filter = () => true) {
    return stations
      .filter(station => Math.abs(position.lat - station.lat) * 59 < range)
      .map(station => ({ station, ...nav.course(position, station) }))
      .filter(signal => signal.distance <= range && filter(signal))
      .sort((a, b) => a.distance - b.distance);
  }

  function observe(position, stations, hardware, inhibit) {
    if (!hardware.validity) return { dme: [], vor: null, loc: null, pair: null };
    const range = Math.min(130, 18 + 1.2 * Math.sqrt(Math.max(0, position.alt)));
    const dme = inhibit.dme ? [] : received(position, stations.dme, range);
    const vor = inhibit.vor ? null : received(position, stations.vor, range)[0] || null;
    const loc = inhibit.loc ? null : received(position, stations.loc, 18, ({ station, bearing }) =>
      bearing !== null && angularDifference(station.bearing, bearing) <= 12 &&
      angularDifference(position.track, station.bearing) <= 35)[0] || null;
    let pair = null;
    for (const [i, first] of dme.slice(0, 12).entries()) {
      const second = dme.slice(i + 1, 12).find(candidate => {
        if (first.bearing == null || candidate.bearing == null) return false;
        const angle = angularDifference(first.bearing, candidate.bearing);
        return angle >= 25 && angle <= 155;
      });
      if (second) {
        pair = [first, second];
        break;
      }
    }
    return { dme: dme.slice(0, 2), vor, loc, pair };
  }

  const api = { catalog, observe, angularDifference };
  if (typeof module === 'object') module.exports = api;
  else root.McduRadio = api;
})(globalThis);
