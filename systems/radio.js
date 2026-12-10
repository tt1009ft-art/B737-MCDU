(function (root) {
  'use strict';

  const nav = typeof module === 'object' ? require('../navigation.js') : root.McduNavigation;
  const panel = typeof module === 'object' ? require('./nav-radio') : root.McduNavRadio;
  const limits = Object.freeze({ pair: 200, vor: 25, loc: 10 });
  const receptionLimits = Object.freeze({ dme: 200, vor: 130, loc: 20 });
  const finalApproach = Object.freeze({ minimumAglFt: 200, maximumAglFt: 2500 });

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
        const [, , , bearing, [lat, lon, alt]] = threshold;
        const kHz = Math.round(Number(frequency) * 1000);
        const metadata = details.ils?.[ref + '/' + end + '/' + id + '/' + kHz];
        const coordinates = metadata?.[0] || [lat, lon];
        const gs = metadata?.[1];
        const paired = metadata?.[2];
        loc.push({ id, lat: coordinates[0], lon: coordinates[1], bearing, airportRef: ref, runway: end, threshold: { lat, lon, alt },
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

  const signedAngle = (first, second) => nav.normalizeHeading(first - second + 180) - 180;

  function observation(position, signal, type, hardware, inhibit, now, coverage, tunedBy = 'A', receiverUnit = null) {
    const station = signal.station;
    const inhibited = !!inhibit[type.toLowerCase()] ||
      !!inhibit[type === 'DME' ? 'dmeIds' : 'vorIds']?.includes(station.id) && type !== 'LOC';
    const available = !!hardware.power;
    const frequency = station.frequency ?? null;
    const frequencySsm = !available ? 'NCD' : hardware.failure || frequency === null ? 'FAIL' : 'NORMAL';
    const valid = !!hardware.validity && frequencySsm === 'NORMAL' && signal.distance <= coverage && (type !== 'LOC' ||
      signal.bearing !== null && angularDifference(station.bearing, signal.bearing) <= 12 &&
      angularDifference(position.track, station.bearing) <= 35);
    const radial = valid && type !== 'DME' ? nav.course(station, position).bearing : null;
    return { ...signal, id: [type, station.id, station.lat, station.lon, receiverUnit].join(':'),
      identifier: station.id, type, available, valid, tuned: available, tunedBy, receiverUnit,
      inhibited, usedForNavigation: false, latitude: station.lat, longitude: station.lon, frequencyMHz: frequency,
      frequencySsm, frequencyAvailable: frequency !== null, rangeNm: signal.distance, bearingDeg: signal.bearing,
      radialDeg: type === 'VOR' ? radial : null,
      deviationDeg: type === 'LOC' && radial !== null ? signedAngle(radial, station.bearing + 180) : null,
      slantRangeNm: type === 'DME' && valid ? panel.slantRange(position, station, signal.distance) : null,
      uncertaintyNm: valid ? ({ DME: 0.16, VOR: 0.45, LOC: 0.25 })[type] : null,
      ssm: !available ? 'NCD' : hardware.failure ? 'FAIL' : valid ? 'NORMAL' : 'NCD',
      lastUpdateUtc: valid ? now ?? null : null };
  }

  function parseManual(input) {
    const match = /^(?:(VOR|ILS)\/)?([A-Z0-9]{1,7})$/.exec(input);
    return match ? { type: match[1] === 'ILS' ? 'loc' : match[1] === 'VOR' ? 'vor' : null, identifier: match[2] } : null;
  }

  function receptionLimit(station, type, range) {
    if (type === 'LOC') return Math.min(range, receptionLimits.loc);
    const bound = { HI: 130, BOTH: 130, LO: 40, TERMINAL: 25 }[station.serviceClass] ?? 40;
    return Math.min(range, bound);
  }

  function receiverByFrequency(position, stations, hardware, kHz, inhibit, now, coverage, side = null) {
    const channel = panel.channel(kHz);
    if (!channel || !hardware.power) return null;
    const type = channel === 'ILS' ? 'LOC' : 'VOR';
    const stationsOfType = type === 'LOC' ? stations.loc : stations.vor;
    const range = Math.min(coverage, type === 'LOC' ? receptionLimits.loc : receptionLimits.vor);
    const matches = nearby(position, stationsOfType.filter(item =>
      item.service !== false && Math.round(item.frequency * 1000) === kHz), range);
    for (const signal of matches) {
      const measured = observation(position, signal, type, hardware, inhibit, now, receptionLimit(signal.station, type, range), 'M', side);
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

  function attachDme(receiver, position, stations, hardware, inhibit, now, coverage, side) {
    if (!receiver?.valid || !receiver.station) return receiver;
    const { station } = receiver;
    const paired = receiver.type === 'LOC' ? station.dme : station.paired ?
      stations.dme.find(item => item.id === station.id && nav.course(item, station).distance < 1) : null;
    if (!paired) return receiver;
    const signal = { station: { ...paired, frequency: paired.frequency ?? receiver.frequencyMHz },
      ...nav.course(position, paired) };
    const measured = observation(position, signal, 'DME', hardware, inhibit, now, coverage, receiver.tunedBy, side);
    return { ...receiver, dmeNm: measured.slantRangeNm,
      dmeChannel: paired.channel ?? null, pairedDme: measured };
  }

  function observe(position, stations, hardware, inhibit = {}, tuning = {}, now) {
    const coverage = 18 + 2 * Math.sqrt(Math.max(0, position.alt));
    const dmeCoverage = Math.min(receptionLimits.dme, coverage);
    const dmeUnits = Object.fromEntries(panel.sides.map(side => [side, tuning.dmes?.[side] ?? hardware]));
    const operative = panel.sides.filter(side => dmeUnits[side].validity);
    const dmeFailures = panel.sides.filter(side => dmeUnits[side].power && dmeUnits[side].failure)
      .map(side => ({ id: 'DME:FAILED:' + side, receiverUnit: side, frequencySsm: 'FAIL', valid: false }));
    const observedDme = operative.length ? nearby(position, stations.dme, dmeCoverage).slice(0, 12).map((signal, i) => {
      const side = operative[i % operative.length];
      return observation(position, signal, 'DME', dmeUnits[side], inhibit, now, dmeCoverage, 'A', side);
    }) : [];
    const vor = nearby(position, stations.vor, Math.min(coverage, receptionLimits.vor));
    const loc = nearby(position, stations.loc.filter(station => station.service !== false), receptionLimits.loc);
    const selectable = signal => signal.valid && !signal.inhibited;
    const stationSignal = station => station ? { station, ...nav.course(position, station) } : null;
    const tunedFor = (side, index, equipment) => {
      if (!equipment.power) return null;
      const frequency = tuning.frequencies?.[side];
      if (panel.channel(frequency)) return receiverByFrequency(position, stations, equipment, frequency, inhibit, now, coverage, side);
      const manual = parseManual(tuning.manual?.[side] || '');
      if (manual) {
        const selectedVor = manual.type !== 'loc' ?
          nearby(position, stations.vor.filter(item => item.id === manual.identifier), 11000)[0] : null;
        const selectedLoc = !selectedVor && manual.type !== 'vor' ?
          nearby(position, stations.loc.filter(item => item.id === manual.identifier), 11000)[0] : null;
        const selected = selectedVor || selectedLoc;
        if (selected) {
          const type = selectedLoc ? 'LOC' : 'VOR';
          return observation(position, selected, type, equipment, inhibit, now,
            receptionLimit(selected.station, type, coverage), 'M', side);
        }
      }
      const procedural = tuning.ils
        ? stations.loc.find(item => item.service !== false && item.airportRef === tuning.ils.airportRef && item.runway === tuning.ils.runway) : null;
      if (procedural) return observation(position, stationSignal(procedural), 'LOC', equipment, inhibit, now,
        receptionLimit(procedural, 'LOC', coverage), 'P', side);
      if (!tuning.enabled || !equipment.validity) return null;
      // Preview reception for the existing EFIS training view. A/P data is
      // never eligible for FMC position updates.
      const tuned = (items, type) => items.map(signal => observation(position, signal, type,
        equipment, inhibit, now, receptionLimit(signal.station, type, coverage), 'A', side)).filter(selectable);
      const localizer = index === 1 ? tuned(loc, 'LOC')[0] : null;
      const auto = tuned(vor, 'VOR');
      return localizer || auto[index] || auto[0] || null;
    };
    const receivers = Object.fromEntries(['L', 'R'].map((side, index) => {
      const equipment = tuning.receivers?.[side] ?? hardware;
      return [side, attachDme(tunedFor(side, index, equipment), position, stations, dmeUnits[side],
        inhibit, now, dmeCoverage, side)];
    }));
    const adf = Object.fromEntries(panel.sides.map(side => [side,
      observeAdf(position, stations.ndb, tuning.adfs?.[side], tuning.adfKHz?.[side])]));
    const tuned = Object.values(receivers).filter(Boolean);
    const statusById = new Map();
    const pairedDme = tuned.map(item => item.pairedDme).filter(item => item && dmeUnits[item.receiverUnit].validity);
    for (const item of [...dmeFailures, ...observedDme, ...pairedDme]) {
      if (!statusById.has(item.id)) statusById.set(item.id, item);
    }
    // Single-interrogator FMC update capacity is withheld pending D17-06 figures.
    const dme = operative.length === 2 ? observedDme.filter(item => selectable(item) &&
      item.slantRangeNm <= limits.pair).slice(0, 6) : [];
    const manual = type => tuned.filter(item => item.type === type && item.tunedBy === 'M' &&
      selectable(item) && item.rangeNm <= limits[type.toLowerCase()]);
    const localizers = tuning.onGround === false && tuning.ils ? manual('LOC').filter(item =>
      item.station.airportRef === tuning.ils.airportRef && item.station.runway === tuning.ils.runway &&
      Number.isFinite(item.station.threshold?.alt)) : [];
    return { dme, dmeStatus: [...statusById.values()], dmeUnits, vor: manual('VOR'), loc: localizers,
      receivers, adf, limits, tunedByFmc: tuning.primary ?? null };
  }

  function dmeDisplay(sensor) {
    if (!sensor || sensor.frequencySsm === 'NCD') return { identifier: '', frequency: '', small: true, highlight: false };
    if (sensor.frequencySsm === 'FAIL' || !sensor.frequencyAvailable) return { text: 'FAIL', small: true, highlight: false };
    return { identifier: sensor.identifier ?? '', frequency: sensor.frequencyMHz, small: !sensor.valid,
      highlight: !!sensor.valid && !!sensor.usedForNavigation && !!sensor.identifier };
  }

  const api = { catalog, observe, angularDifference, parseManual, dmeDisplay, limits, receptionLimits, finalApproach, receiverByFrequency };
  if (typeof module === 'object') module.exports = api;
  else root.McduRadio = api;
})(globalThis);
