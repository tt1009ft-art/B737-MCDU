const assert = require('node:assert/strict');
const test = require('node:test');
const efis = require('../systems/efis-state');
const panel = require('../systems/nav-radio');
const radio = require('../systems/radio');
const nd = require('../display/nd/symbology');
const projection = require('../display/nd/projection');

const powered = { power: true, validity: true };
const failed = { power: true, validity: false, failure: true };
const noPower = { power: false, validity: false };

test('EFIS minimums modes retain separate values, and RST affects their own reference', () => {
  const state = efis.initial();
  Object.assign(state, efis.adjustMinimum(state, 3), { radioAlert: 'AMBER' });
  Object.assign(state, efis.resetMinimum(state, 123));
  assert.equal(state.radioMinimumsFt, 30);
  assert.equal(state.radioAlert, 'WHITE');
  assert.equal(state.radioResetAt, 123);
  state.minimumsReference = 'BARO';
  Object.assign(state, efis.adjustMinimum(state, 50));
  assert.equal(state.baroMinimumsFt, 500);
  assert.equal(state.baroBugVisible, true);
  Object.assign(state, efis.resetMinimum(state, 456));
  assert.equal(state.baroBugVisible, false);
  assert.equal(state.baroResetAt, 456);
  assert.equal(state.radioMinimumsFt, 30);
  assert.equal(efis.initial('FO').radioMinimumsFt, null);
});

test('EFIS BARO uses canonical hPa, STD and metric/FPV requests stay independent of aircraft inputs', () => {
  const state = efis.initial();
  Object.assign(state, efis.adjustPressure(state, 5));
  const pressure = state.baroCorrectionHpa;
  for (let i = 0; i < 40; i++) {
    state.baroUnit = 'HPA';
    assert.equal(efis.readout(state), '1015');
    state.baroUnit = 'IN';
    assert.equal(efis.readout(state), '29.97');
  }
  const actual = { actualAltitudeFt: 3000, selectedAltitudeFt: 6000, actualPressureHpa: 1005 };
  assert.equal(state.baroCorrectionHpa, pressure);
  Object.assign(state, { standardSelected: true, metersSelected: true, fpvSelected: true });
  assert.equal(efis.readout(state), '29.92');
  state.baroUnit = 'HPA';
  assert.equal(efis.readout(state), '1013');
  const display = efis.displayState(state, actual);
  assert.equal(display.horizonHeading, true);
  assert.equal(display.altitudeMeters, 914);
  assert.equal(display.selectedAltitudeMeters, 1829);
  assert.equal(display.correctedAltitudeFt, 3222.75);
  assert.equal(actual.actualPressureHpa, 1005);
  Object.assign(state, efis.adjustPressure(state, 1));
  assert.equal(state.standardSelected, false);
  assert.equal(state.baroCorrectionHpa, 1014);
});

test('ND speed, wind, and weather display rules at their thresholds', () => {
  assert.deepEqual([0, 29.49, 29.5, 300, null].map(nd.groundSpeed), ['00', '29', '030', '300', '---']);
  assert.deepEqual([100.99, 101, 112].map(nd.trueAirspeed), ['---', '101', '112']);
  const frame = { wind: { direction: 190, speed: 12 }, variationDeg: 10, orientationTrue: 90, mode: 'MAP', tasKt: 101 };
  assert.deepEqual(nd.windData(frame), { direction: 180, speed: 12, arrow: 280 });
  assert.equal(nd.windData({ ...frame, tasKt: 100.99 }), null);
  assert.equal(nd.windData({ ...frame, mode: 'PLAN' }).arrow, null);
  for (const mode of ['APP', 'VOR', 'MAP', 'PLAN']) {
    assert.equal(efis.weatherAllowed({ mode, rangeNm: 320, mapFormat: 'EXPANDED' }), mode !== 'PLAN');
    assert.equal(efis.weatherAllowed({ mode, rangeNm: 320, mapFormat: 'CENTERED' }), mode === 'MAP');
    assert.equal(efis.weatherAllowed({ mode, rangeNm: 640, mapFormat: 'EXPANDED' }), false);
  }
});

test('ND separates preflight inhibition, expected NCD and a vertical transmission fault', () => {
  const state = { flightPhase: 'DESCENT', distanceToTodNm: 0, profile: { valid: true, verticalDeviationFt: -800 } };
  assert.equal(nd.vertical(state, false, false, true).draw, true);
  assert.equal(nd.vertical({ ...state, distanceToTodNm: 0.5 }, false, false, true).status, 'INHIBITED');
  assert.equal(nd.vertical({ ...state, flightPhase: 'PREFLIGHT' }, true, false, true).flag, false);
  assert.equal(nd.vertical(state, false, false, false).status, 'NCD');
  assert.equal(nd.vertical(state, true, true, true).status, 'INVALID');
});

test('POS merges close GPS symbols by side without merging IRS, and STA uses published classifications', () => {
  const sensor = (x, valid = true) => ({ valid, position: { x, y: 5 } });
  const channels = { gps: { L: sensor(6), R: sensor(20) }, adiru: { L: sensor(0), R: sensor(0) } };
  const marks = side => nd.positionSymbols(channels, side, value => value).map(item => item.type + item.side);
  assert.deepEqual(marks('R'), ['adiruL', 'adiruR', 'gpsR']);
  channels.gps.R.position.x = 21;
  assert.deepEqual(marks('L'), ['adiruL', 'adiruR', 'gpsL', 'gpsR']);
  channels.adiru.R.valid = false;
  assert.deepEqual(marks('L'), ['adiruL', 'gpsL', 'gpsR']);
  const rows = [['HI', 0, 0.01, 'VOR-DME'], ['LO', 0, -0.01, 'VORTAC'], ['UNKNOWN', 0, 0.03, 'VOR']];
  const index = projection.makeIndex({ airports: [], navaids: rows, waypoints: [] },
    { stations: [[...rows[0], 'HI'], [...rows[1], 'LO']] });
  const query = (range, manual = new Set()) => projection.query(index, 'STA', { lat: 0, lon: 0 }, range,
    undefined, undefined, point => nd.stationEligible(point, range, manual)).map(record => record.name);
  assert.deepEqual(query(40).sort(), ['HI', 'LO']);
  assert.deepEqual(query(80), ['HI']);
  assert.deepEqual(query(80, new Set(['0.00000/0.01000'])), []);
});

test('NAV concentric tuning wraps by ring and swaps only an operative selected panel', () => {
  const state = panel.initial();
  assert.equal(panel.channel(108000), 'VOR');
  assert.equal(panel.channel(108100), 'ILS');
  assert.equal(panel.channel(111950), 'ILS');
  assert.equal(panel.channel(112100), 'VOR');
  assert.equal(panel.channel(117950), 'VOR');
  for (const value of [117951, 117954, 118000, 107950, 108, null]) assert.equal(panel.channel(value), null);
  assert.equal(panel.tuneStandby(state.L, 'outer', -3, powered), true);
  assert.equal(state.L.standbyKHz, 117300);
  assert.equal(panel.tuneStandby(state.L, 'inner', -7, powered), true);
  assert.equal(state.L.standbyKHz, 117950);
  assert.equal(state.L.activeKHz, 113000);
  assert.equal(panel.transfer(state.L, failed), false);
  assert.equal(panel.transfer(state.L, powered), true);
  assert.deepEqual(panel.windows(state.L, powered, null, 0), ['117.95', '113.00']);
  assert.deepEqual(panel.windows(state.L, failed, 0, 600), ['FAIL', 'FAIL']);
  assert.deepEqual(panel.windows(state.L, noPower, 0, 600), ['', '']);
  assert.deepEqual(panel.preferences(JSON.parse(JSON.stringify(state))), state);
  assert.deepEqual(panel.windows(state.R, powered, null, 0), ['114.00', '115.80']);
});

test('NAV receivers select in-range published frequencies and independent DME, preserving AUTO and procedure tuning', () => {
  const approach = { id: 'ILOC', lat: 0, lon: 0, bearing: 90, airportRef: 1, runway: '09',
    frequency: 110.30, gs: { lat: 0, lon: 0, elevationFt: 10, angle: 3 },
    dme: { lat: 0, lon: 0, elevationFt: 50, id: 'ILOC', channel: '40X' } };
  const points = { loc: [approach], ndb: [{ id: 'NDB', lat: 0, lon: 0.05, kHz: 360 }], dme: [{ id: 'NEAR', lat: 0, lon: -0.01, frequency: 1200, elevationFt: 50 }],
    vor: [{ id: 'DISTANT', lat: 42, lon: 18, frequency: 113 }, { id: 'NEAR', lat: 0, lon: -0.01, frequency: 113, paired: true }] };
  const position = { lat: 0, lon: -0.035, track: 90, alt: 700 };
  const from = (args = {}) => radio.observe(position, points, powered, {}, { enabled: true, ...args }, 0).receivers;
  assert.equal(from().L.tunedBy, 'A');
  assert.equal(from({ ils: { airportRef: 1, runway: '09' } }).R.tunedBy, 'P');
  const frequencies = { L: 113000, R: 110300 };
  const tuned = from({ frequencies });
  assert.equal(tuned.L.identifier, 'NEAR');
  assert.equal(tuned.L.tunedBy, 'M');
  assert.ok(tuned.L.dmeNm > tuned.L.rangeNm);
  assert.equal(tuned.R.identifier, 'ILOC');
  assert.equal(tuned.R.dmeChannel, '40X');
  assert.equal(panel.instruments(tuned.L, position, 90).toFrom, 'TO');
  assert.equal(panel.instruments(tuned.L, position, 270).toFrom, 'FROM');
  assert.ok(Math.abs(panel.instruments(tuned.R, position, null).lateral) < 1e-9);
  assert.ok(Number.isFinite(panel.instruments(tuned.R, position, null).vertical));
  const withoutDme = from({ frequencies, dmes: { L: failed, R: powered } });
  assert.equal(withoutDme.L.valid, true);
  assert.equal(withoutDme.L.dmeNm, null);
  assert.equal(withoutDme.L.pairedDme.ssm, 'FAIL');
  assert.equal(withoutDme.R.valid, true);
  const noSignal = from({ frequencies: { L: 108100, R: 113000 }, receivers: { L: powered, R: failed } });
  assert.equal(noSignal.L.identifier, null);
  assert.equal(noSignal.L.ssm, 'NCD');
  assert.equal(noSignal.R.ssm, 'FAIL');
  assert.equal(from({ frequencies: { L: 116750 } }).L.bearingDeg, null);
  const adfTuning = { frequencies, adfs: { L: powered, R: failed }, adfKHz: { L: 360, R: 360 } };
  const bearings = radio.observe(position, points, powered, {}, adfTuning, 0).adf;
  assert.equal(bearings.L.identifier, 'NDB');
  assert.equal(bearings.L.bearingDeg, 90);
  assert.equal(bearings.R, null);
  adfTuning.adfKHz.L = 361;
  assert.equal(radio.observe(position, points, powered, {}, adfTuning, 0).adf.L.bearingDeg, null);
  assert.equal(radio.observe({ ...position, track: 273 }, points, powered, {}, { frequencies }, 0).receivers.R.valid, false);
});

test('NAV test preserves tuning, follows ILS and synthetic VOR timelines, and master test blinks independently', () => {
  const records = panel.initial();
  const controls = panel.runtime();
  panel.transfer(records.L, powered);
  const reference = JSON.stringify(records);
  const when = 10000;
  assert.equal(panel.startTest(controls, 'L', records.L, failed, when, null), false);
  assert.equal(panel.startTest(controls, 'L', records.L, powered, when, { pairedDme: {}, frequencyMHz: 110.3 }), true);
  assert.equal(panel.startTest(controls, 'R', records.R, powered, when, null), true);
  const ils = time => panel.testAt(controls.tests.L, when + time);
  assert.equal(ils(1999).state, 'FAIL');
  assert.equal(ils(2000).state, 'NCD');
  assert.deepEqual(ils(4000), { state: 'VALID', lateral: -1, vertical: -1, type: 'ILS', dme: 'TEST' });
  assert.equal(ils(6999).vertical, -1);
  assert.equal(ils(7000).vertical, 1);
  assert.equal(ils(9999).lateral, 1);
  assert.equal(ils(10000), null);
  const vor = time => panel.testAt(controls.tests.R, when + time);
  assert.equal(vor(999).state, 'FAIL');
  assert.equal(vor(1000).state, 'NCD');
  assert.equal(vor(2000).lateral, 0);
  assert.equal(vor(4000), null);
  for (const delta of [0, 1999, 3000]) assert.deepEqual(panel.windows(records.L, powered, when, when + delta), ['188.88', '188.88']);
  assert.deepEqual(panel.windows(records.L, powered, when, when + 2000), ['', '']);
  assert.equal(JSON.stringify(records), reference);
});
