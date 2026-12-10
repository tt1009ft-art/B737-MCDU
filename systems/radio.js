(function (root) {
  'use strict';

  const nav = typeof module === 'object' ? require('../navigation.js') : root.McduNavigation;
  const panel = typeof module === 'object' ? require('./nav-radio') : root.McduNavRadio;
  const limits = Object.freeze({ pair: 200, vor: 25, loc: 20 });

  function angularDifference(first, second) {
    return Math.abs((first - second + 540) % 360 - 180);
  }

  function catalog(points, terminal, airports, details = {}) {
    const dme = [];
    const vor = [];
    const ndb = [];
    const stationKey = (id, lat, lon, type) => [id, lat, lon, type].join('/');
    const classes = new Map((details.stations ?? []).map(([id, lat, lon, type, serviceClass]) =>
      [stationKey(id, lat, lon, type), serviceClass]));
    for (const [id, lat, lon, type, , , , frequencies, metadata] of points) {
      if (type.startsWith('NDB') && Number.isFinite(metadata?.[2])) ndb.push({ id, lat, lon, kHz: metadata[2] });
      if (/DME|TAC/.test(type)) dme.push({ id, lat, lon, frequency: frequencies?.[1] ?? null, elevationFt: metadata?.[0] ?? null });
      if (type.startsWith('VOR')) vor.push({ id, lat, lon, frequency: frequencies?.[0] ?? null,
        serviceClass: classes.get(stationKey(id, lat, lon, type)), paired: /DME|TAC/.test(type) });
    }
    const loc = [];
    for (const airport of airports) {
      const [, , , , , , ref] = airport;
      const [runways, localizers] = terminal[ref] || [[], []];
      for (const [end, id, frequency] of localizers) {
        const threshold = runways.find(runway => runway[0] === end);
        if (!threshold || !Number.isFinite(threshold[3]) || !threshold[4]) continue;
        const [, , , bearing, [lat, lon]] = threshold;
        const kHz = Math.round(Number(frequency) * 1000);
        const metadata = details.ils?.[ref + '/' + end + '/' + id + '/' + kHz];
        const coordinates = metadata?.[0] || [lat, lon];
        const gs = metadata?.[1];
        const paired = metadata?.[2];
        loc.push({ id, lat: coordinates[0], lon: coordinates[1], bearing, airportRef: ref, runway: end,
          frequency: Number.isFinite(kHz) && kHz > 0 ? kHz / 1000 : null, service: metadata?.[3] !== false,
          gs: gs && { lat: gs[0], lon: gs[1], elevationFt: gs[2], angle: gs[3] },
          dme: paired && { lat: paired[0], lon: paired[1], elevationFt: paired[2], channel: paired[3], id } });
      }
    }
    return { dme, vor, loc, ndb };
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

  function receptionLimit(station, type, range) {
    if (type === 'LOC') return Math.min(range, limits.loc);
    const bound = { HI: 130, BOTH: 130, LO: 40, TERMINAL: 25 }[station.serviceClass] ?? limits.vor;
    return Math.min(range, bound);
  }

  function receiverByFrequency(position, stations, hardware, kHz, inhibit, now, coverage) {
    const channel = panel.channel(kHz);
    if (!channel || !hardware.power) return null;
    const type = channel === 'ILS' ? 'LOC' : 'VOR';
    const stationsOfType = type === 'LOC' ? stations.loc : stations.vor;
    const range = type === 'LOC' ? Math.min(coverage, limits.loc) : Math.min(coverage, 130);
    const matches = nearby(position, stationsOfType.filter(item =>
      item.service !== false && Math.round(item.frequency * 1000) === kHz), range);
    for (const signal of matches) {
      const measured = observation(position, signal, type, hardware, inhibit, now, receptionLimit(signal.station, type, range), 'M');
      if (measured.valid) return measured;
    }
    return { type, frequencyMHz: kHz / 1000, tuned: true, tunedBy: 'M', valid: false,
      ssm: hardware.failure ? 'FAIL' : 'NCD', identifier: null, bearingDeg: null, rangeNm: null };
  }

  function observeAdf(position, stations, hardware, kHz) {
    if (!hardware?.validity || !Number.isFinite(kHz)) return null;
    const signal = nearby(position, (stations ?? []).filter(station => station.kHz === kHz), 40)[0];
    return { type: 'ADF', frequencyKHz: kHz, identifier: signal?.station.id ?? null,
      bearingDeg: signal?.bearing ?? null, valid: signal?.bearing != null };
  }

  function attachDme(receiver, position, stations, hardware, inhibit, now, coverage) {
    if (!receiver?.valid || !receiver.station) return receiver;
    const { station } = receiver;
    const paired = receiver.type === 'LOC' ? station.dme : station.paired ?
      stations.dme.find(item => item.id === station.id && nav.course(item, station).distance < 1) : null;
    if (!paired) return receiver;
    const signal = { station: { ...paired, frequency: paired.frequency ?? receiver.frequencyMHz },
      ...nav.course(position, paired) };
    const measured = observation(position, signal, 'DME', hardware, inhibit, now, coverage, receiver.tunedBy);
    return { ...receiver, dmeNm: measured.valid ? panel.slantRange(position, paired, signal.distance) : null,
      dmeChannel: paired.channel ?? null, pairedDme: measured };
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
    const loc = nearby(position, stations.loc.filter(station => station.service !== false), limits.loc).map(signal =>
      observation(position, signal, 'LOC', hardware, inhibit, now, limits.loc));
    const choose = list => list.find(item => item.valid && !item.inhibited) ?? null;
    const stationSignal = station => station ? { station, ...nav.course(position, station) } : null;
    const tunedFor = (side, index, equipment) => {
      if (!equipment.power) return null;
      const frequency = tuning.frequencies?.[side];
      if (panel.channel(frequency)) return receiverByFrequency(position, stations, equipment, frequency, inhibit, now, coverage);
      const manual = parseManual(tuning.manual?.[side] || '');
      if (manual) {
        const selectedVor = manual.type !== 'loc' ?
          nearby(position, stations.vor.filter(item => item.id === manual.identifier), 11000)[0] : null;
        const selectedLoc = !selectedVor && manual.type !== 'vor' ?
          nearby(position, stations.loc.filter(item => item.id === manual.identifier), 11000)[0] : null;
        const selected = selectedVor || selectedLoc;
        if (selected) return observation(position, selected, selectedLoc ? 'LOC' : 'VOR',
          equipment, inhibit, now, selectedLoc ? limits.loc : limits.vor, 'M');
      }
      const procedural = tuning.ils
        ? stations.loc.find(item => item.service !== false && item.airportRef === tuning.ils.airportRef && item.runway === tuning.ils.runway) : null;
      if (procedural) return observation(position, stationSignal(procedural), 'LOC', equipment, inhibit, now, limits.loc, 'P');
      const auto = vor.filter(item => !item.inhibited);
      const localizer = index === 1 ? choose(loc) : null;
      return tuning.enabled && equipment.validity ? localizer || auto[index] || auto[0] || null : null;
    };
    const receivers = Object.fromEntries(['L', 'R'].map((side, index) => {
      const equipment = tuning.receivers?.[side] ?? hardware;
      return [side, attachDme(tunedFor(side, index, equipment), position, stations, tuning.dmes?.[side] ?? hardware,
        inhibit, now, coverage)];
    }));
    const adf = Object.fromEntries(panel.sides.map(side => [side,
      observeAdf(position, stations.ndb, tuning.adfs?.[side], tuning.adfKHz?.[side])]));
    let dme = [];
    if (hardware.validity && !inhibit.dme) dme = eligible.slice(0, 6);
    const tuned = Object.values(receivers).filter(Boolean);
    const dmeStatus = new Map();
    for (const item of [...tuned.map(item => item.pairedDme).filter(Boolean), ...(pair || []), ...observedDme]) {
      if (!dmeStatus.has(item.id)) dmeStatus.set(item.id, item);
    }
    return { dme, dmeStatus: [...dmeStatus.values()].slice(0, 6),
      vor: choose(tuned.filter(item => item.type === 'VOR')), loc: choose(tuned.filter(item => item.type === 'LOC')),
      pair, receivers, adf, limits, tunedByFmc: tuning.primary ?? null };
  }

  function dmeDisplay(sensor) {
    if (!sensor || sensor.frequencySsm === 'NCD') return { identifier: '', frequency: '', small: true, highlight: false };
    if (sensor.frequencySsm === 'FAIL' || !sensor.frequencyAvailable) return { text: 'FAIL', small: true, highlight: false };
    return { identifier: sensor.identifier ?? '', frequency: sensor.frequencyMHz, small: !sensor.valid,
      highlight: !!sensor.valid && !!sensor.usedForNavigation && !!sensor.identifier };
  }

  const api = { catalog, observe, angularDifference, parseManual, dmeDisplay, limits, receiverByFrequency };
  if (typeof module === 'object') module.exports = api;
  else root.McduRadio = api;
})(globalThis);
