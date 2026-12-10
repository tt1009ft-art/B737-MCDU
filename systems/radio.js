(function (root) {
  'use strict';

  const nav = typeof module === 'object' ? require('../navigation.js') : root.McduNavigation;
  const limits = Object.freeze({ pair: 200, vor: 25, loc: 20 });

  function angularDifference(first, second) {
    return Math.abs((first - second + 540) % 360 - 180);
  }

  function catalog(points, terminal, airports) {
    const dme = [];
    const vor = [];
    for (const [id, lat, lon, type, , , , frequencies] of points) {
      if (/DME|TAC/.test(type)) dme.push({ id, lat, lon, frequency: frequencies?.[1] ?? null });
      if (type.startsWith('VOR')) vor.push({ id, lat, lon, frequency: frequencies?.[0] ?? null });
    }
    const loc = [];
    for (const airport of airports) {
      const [, , , , , , ref] = airport;
      const [runways, localizers] = terminal[ref] || [[], []];
      for (const [end, id, frequency] of localizers) {
        const threshold = runways.find(runway => runway[0] === end);
        if (!threshold || !Number.isFinite(threshold[3]) || !threshold[4]) continue;
        const [, , , bearing, [lat, lon]] = threshold;
        loc.push({ id, lat, lon, bearing, airportRef: ref, runway: end,
          frequency: frequency && Number.isFinite(Number(frequency)) ? Number(frequency) : null });
      }
    }
    return { dme, vor, loc };
  }

  function nearby(position, stations, range) {
    return stations.filter(station => Math.abs(position.lat - station.lat) * 59 <= range)
      .map(station => ({ station, ...nav.course(position, station) }))
      .filter(signal => signal.distance <= range)
      .sort((a, b) => a.distance - b.distance);
  }

  function observation(position, signal, type, hardware, inhibit, now, coverage, tunedBy = 'A') {
    const station = signal.station;
    const inhibited = !!inhibit[type.toLowerCase()] ||
      !!inhibit[type === 'DME' ? 'dmeIds' : 'vorIds']?.includes(station.id) && type !== 'LOC';
    const available = !!hardware.power;
    const frequency = station.frequency ?? null;
    const frequencySsm = !available ? 'NCD' : hardware.failure || frequency === null ? 'FAIL' : 'NORMAL';
    const valid = !!hardware.validity && signal.distance <= coverage && (type !== 'LOC' ||
      signal.bearing !== null && angularDifference(station.bearing, signal.bearing) <= 12 &&
      angularDifference(position.track, station.bearing) <= 35);
    return { ...signal, id: type + ':' + station.id + ':' + station.lat + ':' + station.lon, identifier: station.id, type, available, valid, tuned: available, tunedBy,
      inhibited, usedForNavigation: false, latitude: station.lat, longitude: station.lon, frequencyMHz: frequency,
      frequencySsm, frequencyAvailable: frequency !== null, rangeNm: signal.distance, bearingDeg: signal.bearing,
      uncertaintyNm: valid ? ({ DME: 0.16, VOR: 0.45, LOC: 0.25 })[type] : null,
      ssm: !available ? 'NCD' : hardware.failure ? 'FAIL' : valid ? 'NORMAL' : 'NCD',
      lastUpdateUtc: valid ? now ?? null : null };
  }

  function parseManual(input) {
    const match = /^(?:(VOR|ILS)\/)?([A-Z0-9]{1,7})$/.exec(input);
    return match ? { type: match[1] === 'ILS' ? 'loc' : match[1] === 'VOR' ? 'vor' : null, identifier: match[2] } : null;
  }

  function observe(position, stations, hardware, inhibit = {}, tuning = {}, now) {
    const coverage = Math.min(limits.pair, 18 + 2 * Math.sqrt(Math.max(0, position.alt)));
    const receivedDme = nearby(position, stations.dme, limits.pair);
    const observedDme = receivedDme.map(signal => observation(position, signal, 'DME', hardware, inhibit, now, coverage));
    const eligible = observedDme.filter(item => item.valid && !item.inhibited).slice(0, 12);
    let pair = null;
    for (const [index, first] of eligible.entries()) {
      const second = eligible.slice(index + 1).find(candidate => first.bearing != null && candidate.bearing != null &&
        angularDifference(first.bearing, candidate.bearing) >= 25 &&
        angularDifference(first.bearing, candidate.bearing) <= 155);
      if (second) {
        pair = [first, second];
        break;
      }
    }
    const vor = nearby(position, stations.vor, limits.vor).map(signal =>
      observation(position, signal, 'VOR', hardware, inhibit, now, Math.min(coverage, limits.vor)));
    const loc = nearby(position, stations.loc, limits.loc).map(signal =>
      observation(position, signal, 'LOC', hardware, inhibit, now, limits.loc));
    const choose = list => list.find(item => item.valid && !item.inhibited) ?? null;
    const stationSignal = station => station ? { station, ...nav.course(position, station) } : null;
    const receivers = Object.fromEntries(['L', 'R'].map((side, index) => {
      const manual = parseManual(tuning.manual?.[side] || '');
      if (manual) {
        const selectedVor = manual.type !== 'loc' ?
          nearby(position, stations.vor.filter(item => item.id === manual.identifier), 11000)[0] : null;
        const selectedLoc = !selectedVor && manual.type !== 'vor' ?
          nearby(position, stations.loc.filter(item => item.id === manual.identifier), 11000)[0] : null;
        const selected = selectedVor || selectedLoc;
        if (selected) return [side, observation(position, selected, selectedLoc ? 'LOC' : 'VOR',
          hardware, inhibit, now, selectedLoc ? limits.loc : limits.vor, 'M')];
      }
      const procedural = tuning.ils
        ? stations.loc.find(item => item.airportRef === tuning.ils.airportRef && item.runway === tuning.ils.runway) : null;
      if (procedural) return [side, observation(position, stationSignal(procedural), 'LOC', hardware, inhibit, now, limits.loc, 'P')];
      const auto = vor.filter(item => !item.inhibited);
      const localizer = index === 1 ? choose(loc) : null;
      return [side, tuning.enabled ? localizer || auto[index] || auto[0] || null : null];
    }));
    let dme = [];
    if (hardware.validity && !inhibit.dme) dme = eligible.slice(0, 6);
    const tuned = Object.values(receivers).filter(Boolean);
    return { dme, dmeStatus: [...new Set([...(pair || []), ...observedDme])].slice(0, 6),
      vor: choose(tuned.filter(item => item.type === 'VOR')), loc: choose(tuned.filter(item => item.type === 'LOC')),
      pair, receivers, limits, tunedByFmc: tuning.primary ?? null };
  }

  function dmeDisplay(sensor) {
    if (!sensor || sensor.frequencySsm === 'NCD') return { identifier: '', frequency: '', small: true, highlight: false };
    if (sensor.frequencySsm === 'FAIL' || !sensor.frequencyAvailable) return { text: 'FAIL', small: true, highlight: false };
    return { identifier: sensor.identifier ?? '', frequency: sensor.frequencyMHz, small: !sensor.valid,
      highlight: !!sensor.valid && !!sensor.usedForNavigation && !!sensor.identifier };
  }

  const api = { catalog, observe, angularDifference, parseManual, dmeDisplay, limits };
  if (typeof module === 'object') module.exports = api;
  else root.McduRadio = api;
})(globalThis);
