(function (root) {
  'use strict';

  const nav = typeof module === 'object' ? require('../navigation') : root.McduNavigation;
  const sides = ['L', 'R'];
  const wrap = (n, size) => (n % size + size) % size;
  const within = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
  const clamp = (n, max) => Math.max(-max, Math.min(max, n));
  const difference = (a, b) => nav.normalizeHeading(a - b + 180) - 180;
  const radians = Math.PI / 180;

  function channel(kHz) {
    if (!Number.isInteger(kHz) || !within(kHz, 108000, 117950) || kHz % 50) return null;
    return kHz < 112000 && Math.floor(kHz / 100) % 2 === 1 ? 'ILS' : 'VOR';
  }

  const initial = () => ({ L: { activeKHz: 113000, standbyKHz: 110300, manual: false, courseDeg: null },
    R: { activeKHz: 114000, standbyKHz: 115800, manual: false, courseDeg: null } });

  function preferences(saved) {
    const state = initial();
    for (const side of sides) {
      const item = saved?.[side];
      if (channel(item?.activeKHz)) state[side].activeKHz = item.activeKHz;
      if (channel(item?.standbyKHz)) state[side].standbyKHz = item.standbyKHz;
      state[side].manual = item?.manual === true && !!channel(item?.activeKHz);
      state[side].courseDeg = within(item?.courseDeg, 0, 360) ? nav.normalizeHeading(item.courseDeg) : null;
    }
    return state;
  }

  function tuneStandby(record, ring, delta, panel) {
    if (!panel?.validity || !['outer', 'inner'].includes(ring) || !Number.isInteger(delta)) return false;
    const value = record.standbyKHz - 108000;
    const mhz = Math.floor(value / 1000);
    const fraction = value % 1000 / 50;
    record.standbyKHz = 108000 + (ring === 'outer' ? wrap(mhz + delta, 10) : mhz) * 1000 +
      (ring === 'inner' ? wrap(fraction + delta, 20) : fraction) * 50;
    return true;
  }

  function transfer(record, panel) {
    if (!panel?.validity || !channel(record.standbyKHz) || !channel(record.activeKHz)) return false;
    [record.activeKHz, record.standbyKHz] = [record.standbyKHz, record.activeKHz];
    record.manual = true;
    return true;
  }

  const mhz = kHz => channel(kHz) ? (kHz / 1000).toFixed(2) : '';
  const runtime = () => ({ tests: { L: null, R: null }, dimAt: null });

  function startTest(control, side, record, panel, now, signal) {
    if (!panel?.validity || !sides.includes(side) || !Number.isFinite(now)) return false;
    const type = channel(record.activeKHz);
    if (!type) return false;
    control.tests[side] = { type, at: now, pairedDme: !!signal?.pairedDme && Math.round(signal.frequencyMHz * 1000) === record.activeKHz };
    return true;
  }

  function testAt(command, now) {
    const seconds = command ? (now - command.at) / 1000 : -1;
    if (seconds < 0) return null;
    const ils = command.type === 'ILS';
    const fail = ils ? 2 : 1;
    const ncd = ils ? 4 : 2;
    const end = ils ? 10 : 4;
    if (seconds >= end) return null;
    const state = seconds < fail ? 'FAIL' : seconds < ncd ? 'NCD' : 'VALID';
    const deflection = ils ? seconds < 7 ? -1 : 1 : 0;
    return { type: command.type, state, lateral: state === 'VALID' ? deflection : null,
      vertical: ils && state === 'VALID' ? deflection : null,
      dme: command.pairedDme ? state === 'FAIL' ? 'FAIL' : state === 'NCD' ? 'NCD' : 'TEST' : null };
  }

  function windows(record, panel, dimAt, now) {
    if (!panel?.power) return ['', ''];
    if (panel.failure) return ['FAIL', 'FAIL'];
    if (Number.isFinite(dimAt) && now >= dimAt) {
      return Math.floor((now - dimAt) / 1000) % 3 < 2 ? ['188.88', '188.88'] : ['', ''];
    }
    return [mhz(record.activeKHz), mhz(record.standbyKHz)];
  }

  function slantRange(position, station, horizontal) {
    return Number.isFinite(station?.elevationFt) && Number.isFinite(position.alt) ?
      Math.hypot(horizontal, (position.alt - station.elevationFt) / 6076.12) : horizontal;
  }

  function instruments(receiver, position, course) {
    if (!receiver) return { state: 'NCD' };
    const station = receiver.station;
    const state = receiver.ssm === 'FAIL' ? 'FAIL' : receiver.valid ? 'VALID' : 'NCD';
    if (state !== 'VALID' || !station) return { state };
    if (receiver.type === 'VOR') {
      if (!Number.isFinite(course) || !Number.isFinite(receiver.bearingDeg)) return { state: 'NCD' };
      let angle = difference(receiver.bearingDeg, course);
      const to = Math.abs(angle) <= 90;
      if (!to) angle = difference(angle + 180, 0);
      return { state, courseDeg: course, lateral: clamp(angle / 2, 2.5), toFrom: to ? 'TO' : 'FROM' };
    }
    if (!Number.isFinite(station.bearing)) return { state: 'NCD' };
    const path = nav.advance(station, station.bearing + 180, 1);
    const cross = nav.crossTrack(path, station, position);
    const lateral = cross === null ? null :
      clamp(-Math.atan2(cross, Math.max(receiver.rangeNm, 0.05)) / radians / 1.25, 2.5);
    const gs = station.gs;
    const range = gs && nav.course(position, gs)?.distance;
    const angle = range > 0.1 && range <= 10 && Number.isFinite(position.alt)
      ? Math.atan2(position.alt - gs.elevationFt, range * 6076.12) / radians : null;
    return { state, courseDeg: station.bearing, lateral, vertical: angle === null ? null : clamp((angle - gs.angle) / 0.35, 2.5) };
  }

  const api = { sides, initial, preferences, channel, tuneStandby, transfer, mhz, runtime, startTest, testAt, windows, slantRange, instruments };
  if (typeof module === 'object') module.exports = api;
  else root.McduNavRadio = api;
})(globalThis);
