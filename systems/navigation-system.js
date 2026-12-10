(function (root) {
  'use strict';

  const nav = typeof module === 'object' ? require('../navigation.js') : root.McduNavigation;
  const radio = typeof module === 'object' ? require('./radio.js') : root.McduRadio;

  function withData(hardware, position, emptyStatus) {
    return { ...hardware, validity: hardware.validity && !!position, position,
      dataStatus: hardware.validity ? position ? 'VALID' : emptyStatus : hardware.dataStatus };
  }

  function solve(irs, gps, signals) {
    if (!irs) return gps
      ? { mode: 'GPS ONLY (SIM)', position: gps, uncertainty: 0.10 }
      : { mode: 'NO POSITION', position: null, uncertainty: null };
    if (gps) return { mode: 'ADIRU/GPS', position: gps, uncertainty: 0.08 };
    // Radio observations gate the availability of a synthetic fix. No proprietary fusion is modeled.
    if (signals.pair) return { mode: 'ADIRU/DME/DME', uncertainty: 0.30, offset: 0.08 };
    if (signals.dme.length && signals.vor) return { mode: 'ADIRU/DME/VOR', uncertainty: 0.65, offset: 0.15 };
    if (signals.dme.length && signals.loc) return { mode: 'ADIRU/DME/LOC', uncertainty: 0.45, offset: 0.10 };
    return { mode: 'ADIRU ONLY', position: irs, uncertainty: null };
  }

  function estimate({ aircraft, hardware, catalog, options, drift, hours, corrections }) {
    const { components } = hardware;
    const position = aircraft.position;
    const adiru = {};
    const gps = {};
    for (const side of ['L', 'R']) {
      const inertial = components['adiru' + side];
      const satellite = components['gps' + side];
      const drifted = aircraft.irs && nav.advance(aircraft.irs, side === 'L' ? 85 : 265, drift[side] * hours);
      adiru[side] = withData(inertial, inertial.validity ? drifted : null, aircraft.irsStatus);
      const enabled = satellite.validity && !options.gps && aircraft.gps;
      const fix = enabled ? nav.advance(position, side === 'L' ? 35 : 215, 0.025) : null;
      gps[side] = withData(satellite, fix, 'INHIBITED');
    }

    const signals = !gps.L.position && !gps.R.position && (adiru.L.position || adiru.R.position)
      ? radio.observe(position, catalog, components.radio, options)
      : { dme: [], vor: null, loc: null, pair: null };
    const fmc = {};
    for (const [id, side, other] of [['fmc1', 'L', 'R'], ['fmc2', 'R', 'L']]) {
      const component = components[id];
      const inertial = adiru[side].position || adiru[other].position;
      const satellite = gps[side].position || gps[other].position;
      const solution = component.validity ? solve(inertial, satellite, signals)
        : { mode: component.dataStatus, position: null, uncertainty: null };
      const rawPosition = solution.offset ? nav.advance(position, side === 'L' ? 45 : 225, solution.offset) : solution.position;
      let estimate = rawPosition;
      if (estimate && corrections[id]) {
        estimate = nav.advance(estimate, corrections[id].bearing, corrections[id].distance);
      }
      fmc[id] = {
        ...withData(component, estimate, 'NO POSITION'),
        rawPosition,
        mode: solution.mode,
        uncertainty: solution.mode === 'ADIRU ONLY'
          ? 0.18 + Math.max(drift.L, drift.R) * hours : solution.uncertainty
      };
    }
    const selected = fmc[hardware.source];
    const preferred = hardware.source === 'fmc1' ? 'L' : 'R';
    const alternate = preferred === 'L' ? 'R' : 'L';
    const selectedIrs = adiru[preferred];
    return {
      position, gps: gps[preferred].position || gps[alternate].position,
      irs: selectedIrs.position || adiru[alternate].position,
      irsStatus: selectedIrs.position || adiru[alternate].position ? 'NAV' : selectedIrs.dataStatus,
      fmc: selected.position, mode: selected.mode, uncertainty: selected.uncertainty,
      source: !selected.position ? 'NONE' : selected.mode.includes('GPS') ? 'GPS' :
        selected.mode === 'ADIRU ONLY' ? 'IRS' : 'RADIO',
      channels: { gps, adiru, fmc }, signals
    };
  }

  const api = { solve, estimate };
  if (typeof module === 'object') module.exports = api;
  else root.McduNavSystem = api;
})(globalThis);
