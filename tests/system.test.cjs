const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const clock = require('../systems/clock');
const hardware = require('../systems/hardware');
const radio = require('../systems/radio');
const navSystem = require('../systems/navigation-system');
const flight = require('../flight');
const plan = require('../systems/flight-plan');
const guidance = require('../systems/guidance');
const performance = require('../systems/performance');
const maintenance = require('../systems/maintenance');
const database = require('../systems/nav-database');
const registry = require('../systems/page-registry');

const state = options => hardware.read({
  power: true, boot: false, faults: {}, selector: 'NORMAL', cdu: 'cdu', legacy: 'normal', ground: true, ...options
});

test('power up, dual/single FMC and CDU, source select and independent bus fault', () => {
  const off = state({ power: false });
  assert.equal(off.components.fmc1.dataStatus, 'OFF');
  assert.equal(state({ boot: true }).components.cdu.dataStatus, 'TEST');
  const dual = state({ cdu: 'cdu2' });
  assert.equal(dual.source, 'fmc1');
  assert.equal(dual.components.fmc1.validity && dual.components.fmc2.validity, true);
  const side = state({ faults: { fmc1: true, cdu2: true }, selector: 'BOTH ON R' });
  assert.equal(side.source, 'fmc2');
  assert.equal(side.components.fmc1.failure, true);
  assert.equal(side.components.fmc2.validity, true);
  assert.equal(side.components.cdu.validity, true);
  assert.equal(side.components.cdu2.failure, true);
  const bus = state({ faults: { busL: true } });
  assert.equal(bus.components.adiruL.power, false);
  assert.equal(bus.components.adiruR.power, true);
});

test('simulation time pauses and accelerates without discontinuity; track and vertical speed drive motion', () => {
  const start = clock.create(100);
  const paused = clock.configure(start, 1100, { paused: true });
  assert.equal(clock.now(paused, 2100), 1100);
  const resumed = clock.configure(paused, 2100, { paused: false, rate: 5 });
  assert.equal(clock.now(resumed, 2300), 2100);
  const truth = flight.initialFlight(0);
  const changed = flight.setAircraft(truth, { lat: 0, lon: 0, alt: 5000, heading: 0, track: 90, speed: 60, verticalSpeed: -60 }, true, 0);
  assert.ok(changed);
  const { position } = flight.readFlight(truth, 3600000, { powered: true, fmcAvailable: true });
  assert.equal(position.alt, 1400);
  assert.ok(Math.abs(position.lat) < 0.001 && Math.abs(position.lon - 1) < 0.01);
  assert.equal(position.heading, 0);
  assert.equal(position.track, 90);
});

test('GPS/ADIRU position estimates, radio ranges and the five modes', () => {
  const position = { lat: 0, lon: 0, alt: 6500, speed: 200, track: 90 };
  const inertial = { lat: 0.05, lon: 0 };
  const first = { id: 'A', lat: 0, lon: 1, frequency: 110.5 };
  const second = { id: 'B', lat: 1, lon: 0, frequency: 112.5 };
  const vor = { id: 'V', lat: 0.3, lon: 0, frequency: 113 };
  const loc = { id: 'LOC', lat: 0, lon: 0.1, bearing: 90, frequency: 110.5 };
  const run = (options = {}, faults = {}, dme = [first, second], corrections = {}) => navSystem.estimate({
    aircraft: { position, gps: position, irs: inertial, irsStatus: 'NAV' },
    hardware: state({ faults }), catalog: { dme, vor: [vor], loc: [loc] },
    options, drift: { L: 1, R: 0 }, hours: 2, corrections, tuning: { manual: { L: 'VOR/V' } }
  });
  const both = run();
  assert.equal(both.mode, 'ADIRU/GPS');
  assert.notDeepEqual(both.channels.gps.L.position, both.channels.gps.R.position);
  assert.notDeepEqual(both.fmc, position);
  assert.equal(run({}, { gpsL: true }).mode, 'ADIRU/GPS');
  assert.equal(run({}, { gpsL: true }).channels.gps.L.dataStatus, 'FAIL');
  assert.equal(run({ gps: true }).mode, 'ADIRU/DME/DME');
  const nearby = { id: 'C', lat: 0.08, lon: 0.04, frequency: 112.5 };
  assert.equal(run({ gps: true }, {}, [first]).mode, 'ADIRU ONLY');
  assert.equal(run({ gps: true, loc: true }, {}, [nearby]).mode, 'ADIRU/DME/VOR');
  assert.equal(run({ gps: true }, {}, [nearby]).mode, 'ADIRU/DME/VOR');
  const only = run({}, { gpsL: true, gpsR: true, radio: true });
  assert.equal(only.mode, 'ADIRU ONLY');
  assert.ok(only.uncertainty > 2);
  assert.notDeepEqual(only.channels.adiru.L.position, only.channels.adiru.R.position);
  assert.equal(run({ gps: true }, { adiruL: true, adiruR: true }).mode, 'NO POSITION');
  const shifted = run({}, {}, [], { fmc1: { distance: 2, bearing: 90 } });
  assert.notDeepEqual(shifted.fmc, shifted.channels.fmc.fmc1.rawPosition);
  assert.deepEqual(shifted.position, position);
  const distant = radio.observe({ ...position, alt: 0 }, { dme: [first, second], vor: [], loc: [] },
    state().components.radio, {});
  assert.equal(distant.dme.length, 0);
});

test('ACTIVATE, EXEC and ERASE isolate route and non-route transactions', () => {
  const model = { initial: { origin: 'RJTT', dest: 'KJFK', legs: [] }, active: null, draft: null, pending: {}, sim: { sequence: 6 } };
  assert.equal(plan.activate(model), '');
  assert.equal(plan.pending(model), true);
  assert.equal(model.active, null);
  const applied = [];
  const commit = () => plan.commit(model, {
    position: { lat: 1, lon: 2 }, validate: pending => pending.alternate === 'BAD' ? 'INVALID' : '',
    apply: values => applied.push({ ...values })
  });
  assert.equal(commit(), '');
  assert.equal(model.sim.sequence, 0);
  assert.equal(model.active.dest, 'KJFK');
  assert.equal(plan.edit(model, { obj: 'route', key: 'dest' }, 'KSFO', false), true);
  plan.stage(model, 'alternate', 'BAD');
  assert.equal(commit(), 'INVALID');
  assert.equal(model.active.dest, 'KJFK');
  plan.erase(model);
  assert.equal(plan.pending(model), false);
  assert.equal(model.active.dest, 'KJFK');
  plan.stage(model, 'offset', 'R2');
  assert.equal(commit(), '');
  assert.deepEqual(applied.at(-1), { offset: 'R2' });
});

test('sequencing stops at a route discontinuity, and LNAV suspends on loss of eligibility', () => {
  const db = { sim: { sequence: 0 } };
  const route = { waypoints: [{ point: { lat: 0, lon: 1 } }, { kind: 'discontinuity' }, { point: { lat: 0, lon: 2 } }] };
  assert.equal(plan.sequence(db, route, true), 'ROUTE DISCONTINUITY');
  assert.equal(db.sim.sequence, 1);
  assert.equal(plan.sequence(db, route), 'ROUTE DISCONTINUITY');
  assert.equal(db.sim.sequence, 1);
  const perf = performance.read({ CRZspd: '250', CRZlim: '240', alt: 'FL350' }, 'CRZ', { constraint: '230/FL250A' });
  assert.equal(perf.speedTarget, 230);
  assert.equal(perf.verticalConstraint, 25000);
  const input = { progress: { next: route.waypoints[0], direct: { distance: 30, bearing: 90 }, crossTrack: 5 },
    fmcPosition: { lat: 0, lon: 0 }, performance: perf, speed: 225, offset: 2 };
  const modes = guidance.evaluate({}, { lnav: true, vnav: true }, input);
  assert.equal(modes.lnav, 'ACTIVE');
  assert.equal(modes.vnav, 'OFF'); // No vertical inputs supplied to this lateral-guidance fixture.
  assert.equal(modes.crossTrack, 3);
  const failed = guidance.evaluate(modes, { lnav: true, vnav: true }, { ...input, fmcPosition: null });
  assert.equal(failed.lnav, 'SUSPENDED');
  const failedFcc = guidance.evaluate(modes, { lnav: true, vnav: true }, { ...input, fccAvailable: false });
  assert.equal(failedFcc.lnav, 'SUSPENDED');
  assert.equal(failedFcc.crossTrack, modes.crossTrack);
});

test('typed database, registry and maintenance access', () => {
  const context = vm.createContext({ window: {} });
  for (const path of ['nav-data', 'terminal-data', 'enroute-data', 'approach-data']) {
    vm.runInContext(fs.readFileSync(require.resolve('../data/' + path + '.js'), 'utf8'), context);
  }
  const { MCDU_NAV_DATA, MCDU_TERMINAL_DATA, MCDU_ENROUTE_DATA, MCDU_APPROACH_DATA } = context.window;
  const db = database.build(MCDU_NAV_DATA, MCDU_TERMINAL_DATA, MCDU_ENROUTE_DATA, MCDU_APPROACH_DATA);
  assert.ok(db.initialPosition('HND', '04', null)?.track);
  assert.equal(db.initialPosition('HND', '99', null), null);
  assert.equal(db.find('AAALL', null).type, 'FIX');
  assert.ok(db.indexAirway('V1').length);
  assert.equal(db.indexAirway('NOTREAL').length, 0);
  assert.ok(db.catalog.approaches.KJFK.includes('ILS OR LOC RWY 04L'));
  assert.equal(db.catalog.approaches.RJTT, undefined);
  assert.equal(registry.definitions['POS SHIFT'].access, 'FMC');
  assert.equal(registry.definitions['GROUND TESTS'].access, 'MAINT');
  assert.equal(registry.definitions['FIX INFO'].pagination, true);
  assert.equal(maintenance.result('DEU SELF-TEST', () => false, false), 'TEST INHIBITED');
  assert.equal(maintenance.result('DEU SELF-TEST', id => id === 'deu', true), 'FAIL (SIM)');
});
