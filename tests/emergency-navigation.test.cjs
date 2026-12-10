const assert = require('node:assert/strict');
const test = require('node:test');
const nav = require('../navigation');
const hardware = require('../systems/hardware');
const interfaces = require('../systems/interfaces');
const radios = require('../systems/radio');
const navigation = require('../systems/navigation-system');
const radioFix = require('../navigation/radio-fix');
const performance = require('../navigation/navigation-performance');

const aircraftPosition = { lat: 0, lon: 0, alt: 1200, track: 90, heading: 90, speed: 180 };
const irsPosition = { lat: 0.012, lon: -0.012 };
const station = (id, bearing, distance, frequency) => ({ id,
  ...nav.advance(aircraftPosition, bearing, distance), frequency, elevationFt: 0 });
const dme1 = station('D1', 45, 5, 114.5);
const dme2 = station('D2', 135, 8, 115.5);
const vor = { ...station('V1', 0, 18, 113), serviceClass: 'HI' };
const loc = { ...station('I1', 90, 6, 110.3), bearing: 90, airportRef: 10, runway: '09',
  threshold: { ...nav.advance(aircraftPosition, 90, 3), alt: 0 } };
const catalog = { dme: [dme1, dme2], vor: [vor], loc: [loc] };
const power = (options = {}) => hardware.read({ power: true, boot: false, faults: {}, selector: 'NORMAL',
  cdu: 'cdu', ground: false, ...options });
const estimate = ({ faults = {}, options = { gps: true }, stations = catalog, tuning = {}, position = aircraftPosition,
  irsStatus = 'NAV' } = {}) => navigation.estimate({ aircraft: { position, gps: position, irs: irsPosition, irsStatus },
  hardware: power({ faults }), catalog: stations, options, drift: { L: 1, R: 0 }, hours: 1,
  corrections: {}, tuning, now: 0 });
const near = (a, b, distance) => assert.ok(nav.course(a, b).distance < distance, JSON.stringify({ a, b, distance }));

test('HOTFIX-002 source switch, physical peer health, and independent interface routing', () => {
  for (const [selector, primary] of [['NORMAL', 'fmc1'], ['BOTH ON L', 'fmc1'], ['BOTH ON R', 'fmc2']]) {
    for (const cdu of ['cdu', 'cdu2']) {
      const state = power({ selector, cdu });
      assert.equal(state.source, primary);
      assert.equal(state.navigationPrimary, primary);
      const peer = state.navigationSecondary;
      assert.notEqual(peer, primary);
      const single = power({ selector, cdu, faults: { [peer]: true } });
      assert.equal(single.singleFmc, true);
      assert.equal(single.fmcWarning, selector === 'NORMAL');
      const lostPrimary = power({ selector, cdu, faults: { [primary]: true } });
      assert.equal(lostPrimary.source, primary);
      assert.equal(lostPrimary.singleFmc, false);
      assert.equal(lostPrimary.fmcWarning, true);
      assert.equal(power({ selector, cdu, faults: { cdu2: true } }).source, primary);
      const links = interfaces.read(state, { lateralEligible: true }, { n1Target: null, n1Limit: null }, null, 'FO');
      assert.equal(links.cds.sourceFmc, selector === 'NORMAL' ? 'fmc2' : primary);
      assert.equal(links.dfcs.sourceFmc, primary);
      assert.equal(links.autothrottle.sourceFmc, primary);
    }
  }
});

test('HOTFIX-007 explicit power feeds, legacy bus IDs and DME power independent of failure', () => {
  assert.equal(hardware.powerSources.fmc1, 'AC_STANDBY');
  assert.equal(hardware.powerSources.cdu, 'AC_STANDBY');
  assert.equal(hardware.powerSources.fmc2, 'AC_TRANSFER_2');
  assert.equal(hardware.powerSources.cdu2, 'AC_TRANSFER_2');
  for (const side of ['L', 'R']) {
    const state = power({ faults: { ['bus' + side]: true } });
    const own = side === 'L' ? ['fmc1', 'cdu'] : ['fmc2', 'cdu2'];
    const opposite = side === 'L' ? ['fmc2', 'cdu2'] : ['fmc1', 'cdu'];
    assert.ok(own.every(id => !state.components[id].power));
    assert.ok(opposite.every(id => state.components[id].power));
    assert.equal(state.components.cds.power, true);
  }
  const state = power({ faults: { dmeReceiverDcL: true } });
  assert.equal(state.components.dmeReceiverL.power, false);
  assert.equal(state.components.dmeReceiverL.failure, false);
  assert.equal(state.components.dmeReceiverR.validity, true);
  assert.equal(state.components.navReceiverL.validity, true);
});

test('HOTFIX-003 independent DME eligibility and NAV STATUS source agreement', () => {
  const normal = estimate();
  assert.equal(normal.mode, 'ADIRU/DME/DME');
  const used = normal.signals.dmeStatus.filter(item => item.usedForNavigation);
  assert.equal(used.length, 2);
  assert.equal(new Set(used.map(item => item.receiverUnit)).size, 2);
  assert.ok(used.every(item => radios.dmeDisplay(item).highlight));
  for (const faults of [{ dmeReceiverL: true }, { dmeReceiverR: true },
    { dmeReceiverL: true, dmeReceiverR: true }, { dmeReceiverDcR: true }]) {
    const degraded = estimate({ faults, tuning: { manual: { L: 'V1', R: 'ILS/I1' },
      onGround: false, ils: { airportRef: 10, runway: '09' } } });
    assert.equal(degraded.mode, 'ADIRU ONLY');
    assert.equal(degraded.signals.dme.length, 0);
    assert.ok(degraded.signals.dmeStatus.every(item => !item.usedForNavigation));
    const failed = Object.keys(faults).filter(id => !id.includes('Dc'));
    assert.equal(degraded.signals.dmeStatus.filter(item => radios.dmeDisplay(item).text === 'FAIL').length, failed.length);
  }
});

test('HOTFIX-004 detected degradation changes estimated ANP, undetected bias changes position independently', () => {
  const options = {};
  const noIrs = { irsStatus: 'OFF', options };
  const base = estimate(noIrs);
  const biased = estimate({ ...noIrs, faults: { gpsBiasL: true } });
  assert.equal(base.mode, 'GPS ONLY (SIM)');
  assert.equal(base.channels.fmc.fmc1.trainingFallback, true);
  assert.equal(biased.channels.gps.L.integrity, 'NORMAL');
  assert.equal(biased.uncertainty, base.uncertainty);
  assert.ok(nav.course(aircraftPosition, biased.fmc).distance > 1.9);
  assert.ok(nav.course(aircraftPosition, base.fmc).distance < 0.03);
  const healthyPeer = estimate({ ...noIrs, faults: { gpsDegradedL: true } });
  assert.equal(healthyPeer.channels.gps.L.integrity, 'DETECTED_DEGRADATION');
  assert.equal(healthyPeer.channels.gps.R.usedForNavigation, true);
  const degraded = estimate({ ...noIrs, faults: { gpsDegradedL: true, gpsDegradedR: true } });
  assert.ok(degraded.uncertainty > base.uncertainty);
  assert.equal(performance.read(base, 'APPROACH', { rnp: 0.3 }).exceeded, false);
  assert.equal(performance.read(biased, 'APPROACH', { rnp: 0.3 }).exceeded, false);
  assert.equal(performance.read(degraded, 'APPROACH', { rnp: 0.3 }).exceeded, true);
  const lost = estimate({ ...noIrs, faults: { gpsL: true, gpsDegradedL: true, gpsBiasL: true } });
  assert.equal(lost.channels.gps.L.integrity, 'SIGNAL_FAIL');
  assert.equal(lost.channels.gps.L.detectedDegradation, true);
  assert.equal(lost.channels.gps.L.undetectedBias, true);
  assert.equal(lost.channels.gps.L.valid, false);
  assert.equal(lost.channels.gps.R.usedForNavigation, true);
});

test('HOTFIX-005 measured DME intersection, correction, invalid and ambiguous geometry', () => {
  const result = estimate();
  const fmc = result.channels.fmc.fmc1;
  const prior = result.channels.adiru.L.position;
  near(fmc.measurementFix, aircraftPosition, 0.02);
  assert.ok(nav.course(fmc.position, fmc.measurementFix).distance < nav.course(prior, fmc.measurementFix).distance);
  assert.notDeepEqual(fmc.position, aircraftPosition);
  const [first, second] = result.signals.dme;
  const altered = radioFix.circles({ ...first, slantRangeNm: first.slantRangeNm + 0.5 }, second, prior);
  assert.ok(nav.course(altered, fmc.measurementFix).distance > 0.3);
  assert.equal(radioFix.circles(first, first, prior), null);
  assert.equal(radioFix.circles({ ...first, slantRangeNm: 100 }, second, prior), null);
  assert.equal(radioFix.rangeAndRadial(first, vor, 0, prior, 25), null);
  const dateLine = { lat: 0.2, lon: 179.99, alt: 0 };
  const make = (bearing, distance) => ({ station: { ...nav.advance(dateLine, bearing, distance), elevationFt: 0 }, slantRangeNm: distance });
  near(radioFix.circles(make(45, 10), make(135, 12), dateLine), dateLine, 0.001);
});

test('HOTFIX-006 only manually tuned VOR qualifies for DME/VOR; reception and update range are separate', () => {
  const stations = { ...catalog, dme: [dme1] };
  const auto = estimate({ stations });
  assert.equal(auto.signals.receivers.L.tunedBy, 'A');
  assert.equal(auto.signals.vor.length, 0);
  assert.equal(auto.mode, 'ADIRU ONLY');
  const manual = estimate({ stations, tuning: { frequencies: { L: 113000 } } });
  assert.equal(manual.mode, 'ADIRU/DME/VOR');
  assert.equal(manual.signals.receivers.L.usedForNavigation, true);
  near(manual.channels.fmc.fmc1.measurementFix, aircraftPosition, 0.02);
  const distant = { ...stations, vor: [{ ...station('V2', 0, 30, 114), serviceClass: 'HI' }] };
  const out = estimate({ stations: distant, tuning: { frequencies: { L: 114000 } } });
  assert.equal(out.signals.receivers.L.valid, true);
  assert.equal(out.mode, 'ADIRU ONLY');
});

test('HOTFIX-006 localizer update requires manual tuning, selected arrival and final approach gate', () => {
  const stations = { ...catalog, dme: [dme1], vor: [] };
  const arrival = { onGround: false, ils: { airportRef: 10, runway: '09' } };
  const manual = { ...arrival, frequencies: { L: 110300 } };
  const active = estimate({ stations, tuning: manual });
  assert.equal(active.mode, 'ADIRU/DME/LOC');
  assert.equal(active.signals.receivers.L.usedForNavigation, true);
  near(active.channels.fmc.fmc1.measurementFix, aircraftPosition, 0.02);
  for (const tuning of [arrival, { ...manual, onGround: true }, { ...manual, ils: { airportRef: 99, runway: '09' } }]) {
    assert.equal(estimate({ stations, tuning }).mode, 'ADIRU ONLY');
  }
  for (const position of [{ ...aircraftPosition, alt: 6000 }, { ...aircraftPosition, alt: 20 }, { ...aircraftPosition, track: 270 }]) {
    assert.equal(estimate({ stations, tuning: manual, position }).mode, 'ADIRU ONLY');
  }
  const distant = { ...aircraftPosition, ...nav.advance(aircraftPosition, 270, 9) };
  const out = estimate({ stations, tuning: manual, position: distant });
  assert.equal(out.signals.receivers.L.valid, true);
  assert.equal(out.mode, 'ADIRU ONLY');
});
