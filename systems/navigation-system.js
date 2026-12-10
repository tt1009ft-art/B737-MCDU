(function (root) {
  'use strict';

  const nav = typeof module === 'object' ? require('../navigation.js') : root.McduNavigation;
  const radio = typeof module === 'object' ? require('./radio.js') : root.McduRadio;

  function withData(hardware, position, emptyStatus) {
    return { ...hardware, validity: hardware.validity && !!position, position,
      dataStatus: hardware.validity ? position ? 'VALID' : emptyStatus : hardware.dataStatus };
  }

  function solve(irs, gps, signals, drift = 0, preferredMode = null) {
    if (!irs) return gps
      ? { mode: 'GPS ONLY (SIM)', position: gps.position || gps, uncertainty: 0.10, ids: [gps.id] }
      : { mode: 'NO POSITION', position: null, uncertainty: null, ids: [] };
    const position = irs.position || irs;
    const gpsPosition = gps?.position || gps;
    const candidates = [{ mode: 'ADIRU ONLY', position, uncertainty: 0.42 + drift, ids: [irs.id] }];
    const add = (mode, uncertainty, sensors, fix) => {
      candidates.push({ mode: 'ADIRU/' + mode, position: fix, uncertainty, ids: [irs.id, ...sensors.map(sensor => sensor.id)] });
    };
    if (gpsPosition) {
      const adjustment = nav.course(gpsPosition, position);
      const blended = adjustment?.bearing == null ? gpsPosition :
        nav.advance(gpsPosition, adjustment.bearing, Math.min(0.03, adjustment.distance * 0.02));
      add('GPS', 0.07 + (gps.uncertaintyNm ?? 0.01), [gps], { ...blended,
        alt: Number.isFinite(position.alt) ? position.alt * 0.1 + (gpsPosition.alt ?? position.alt) * 0.9 : gpsPosition.alt });
    }
    const bounded = range => signals.dme.find(item => item.distance <= range);
    if (signals.pair && signals.pair.every(item => item.distance <= radio.limits.pair)) {
      const [first, second] = signals.pair;
      const angle = radio.angularDifference(first.bearing, second.bearing);
      add('DME/DME', 0.18 + 0.085 / Math.sin(angle * Math.PI / 180) +
        (first.distance + second.distance) * 0.00045, signals.pair);
    }
    const vorDme = bounded(radio.limits.vor);
    if (signals.vor && signals.vor.distance <= radio.limits.vor && vorDme) add('DME/VOR', 0.34 + signals.vor.distance * 0.004, [vorDme, signals.vor]);
    const locDme = bounded(radio.limits.loc);
    if (signals.loc && signals.loc.distance <= radio.limits.loc && locDme) add('DME/LOC', 0.23 + signals.loc.distance * 0.004, [locDme, signals.loc]);
    return candidates.find(item => item.mode === preferredMode) || candidates.reduce((best, item) => item.uncertainty < best.uncertainty ? item : best);
  }

  function channel(hardware, type, id, position, emptyStatus, inhibited, now, uncertaintyNm) {
    const data = withData(hardware, position, emptyStatus);
    return { ...data, id, identifier: id, type, available: hardware.power, valid: data.validity,
      inhibited, usedForNavigation: false, latitude: position?.lat ?? null, longitude: position?.lon ?? null,
      frequencyMHz: null, rangeNm: null, bearingDeg: null, uncertaintyNm: position ? uncertaintyNm : null,
      ssm: hardware.failure ? 'FAIL' : position ? 'NORMAL' : 'NCD', lastUpdateUtc: position ? now ?? null : null };
  }

  function estimate({ aircraft, hardware, catalog, options, drift, hours, corrections, tuning, now }) {
    const { components } = hardware;
    const position = aircraft.position;
    const adiru = {};
    const gps = {};
    for (const side of ['L', 'R']) {
      const inertial = components['adiru' + side];
      const satellite = components['gps' + side];
      const driftNm = (drift[side] || 0) * hours;
      const drifted = aircraft.irsStatus === 'NAV' && aircraft.irs
        ? { ...nav.advance(aircraft.irs, side === 'L' ? 85 : 265, driftNm),
          alt: position.alt + (side === 'L' ? 1 : -1) * (25 + driftNm * 12) } : null;
      adiru[side] = channel(inertial, 'ADIRU', 'ADIRU ' + side, inertial.validity ? drifted : null,
        aircraft.irsStatus, false, now, 0.42 + (drift[side] || 0) * hours);
      const fix = satellite.validity && aircraft.gps ? { ...nav.advance(position, side === 'L' ? 35 : 215, tuning?.gpsBias?.[side] ? 2 : 0.025),
        alt: position.alt + (side === 'L' ? 8 : -8) } : null;
      gps[side] = channel(satellite, 'GPS', 'GPS ' + side, fix, 'OFFLINE', !!options.gps, now, 0.01);
    }
    const primary = hardware.navigationPrimary ?? hardware.source;
    const signals = radio.observe(position, catalog, components.radio, options, {
      ...tuning, receivers: { L: components.navReceiverL, R: components.navReceiverR },
      dmes: { L: components.dmeReceiverL, R: components.dmeReceiverR },
      adfs: { L: components.adfReceiverL, R: components.adfReceiverR }, primary, enabled: components[primary].validity
    }, now);
    const fmc = {};
    const choose = (channels, side, other) => [channels[side], channels[other]].find(item => item.valid && !item.inhibited);
    const solutionFor = (id, side, other, mode) => {
      if (!components[id].validity) return { mode: components[id].dataStatus, position: null, uncertainty: null, ids: [] };
      const inertial = choose(adiru, side, other);
      const satellite = choose(gps, side, other);
      return solve(inertial, satellite, signals, inertial ? inertial.uncertaintyNm - 0.42 : 0, mode);
    };
    const firstSide = primary === 'fmc1' ? 'L' : 'R';
    const otherSide = firstSide === 'L' ? 'R' : 'L';
    const otherFmc = primary === 'fmc1' ? 'fmc2' : 'fmc1';
    const master = solutionFor(primary, firstSide, otherSide);
    const solutions = { [primary]: master, [otherFmc]: solutionFor(otherFmc, otherSide, firstSide, master.mode) };
    for (const [id, side] of [['fmc1', 'L'], ['fmc2', 'R']]) {
      const decision = solutions[id];
      const radioFix = !decision.position && decision.ids.length > 0;
      const raw = radioFix ? nav.advance(position, side === 'L' ? 45 : 225, decision.uncertainty * 0.22) : decision.position;
      const rawPosition = raw ? { ...raw, alt: raw.alt ?? position.alt + (side === 'L' ? 20 : -20) } : null;
      const adjustment = corrections[id];
      const estimate = rawPosition && adjustment ? { ...nav.advance(rawPosition, adjustment.bearing, adjustment.distance),
        alt: rawPosition.alt } : rawPosition;
      fmc[id] = { ...withData(components[id], estimate, 'NO POSITION'), rawPosition, mode: decision.mode,
        uncertainty: decision.uncertainty, verticalUncertaintyFt: estimate ? 55 + decision.uncertainty * 70 : null,
        used: decision.ids };
    }
    const selected = fmc[hardware.source];
    const preferred = hardware.source === 'fmc1' ? 'L' : 'R';
    const alternate = preferred === 'L' ? 'R' : 'L';
    const selectedIrs = adiru[preferred];
    for (const sensor of [...Object.values(gps), ...Object.values(adiru), ...signals.dmeStatus,
      signals.vor, signals.loc, ...Object.values(signals.receivers)].filter(Boolean)) {
      sensor.usedForNavigation = selected.used.includes(sensor.id);
    }
    return {
      position, gps: choose(gps, preferred, alternate)?.position ?? null,
      irs: selectedIrs.position || adiru[alternate].position,
      irsStatus: selectedIrs.position || adiru[alternate].position ? 'NAV' : selectedIrs.dataStatus,
      fmc: selected.position, mode: selected.mode, uncertainty: selected.uncertainty,
      verticalUncertaintyFt: selected.verticalUncertaintyFt, gpsLTrack: gps.L.valid ? position.track : null,
      primaryMode: fmc[primary].mode, source: !selected.position ? 'NONE' : selected.mode.includes('GPS') ? 'GPS' :
        selected.mode === 'ADIRU ONLY' ? 'IRS' : 'RADIO',
      channels: { gps, adiru, fmc }, signals
    };
  }

  const api = { solve, estimate };
  if (typeof module === 'object') module.exports = api;
  else root.McduNavSystem = api;
})(globalThis);
