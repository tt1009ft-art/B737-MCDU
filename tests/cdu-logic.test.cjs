const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const spec = require('../config/cdu-page-spec.json');
const registry = require('../systems/page-registry');
const lsk = require('../systems/cdu-lsk');
const pad = require('../systems/scratchpad');
const preflight = require('../systems/preflight');
const ident = require('../systems/fmc-ident');
const fmcDatabase = require('../systems/fmc-database');
const hardware = require('../systems/hardware');
const plan = require('../systems/flight-plan');

test('the reference index represents all 32 supplied topics and every runtime page reserves 12 keys', () => {
  assert.equal(Object.keys(spec.references).length, 32);
  assert.equal(spec.references['D18-02'].type, 'PREFLIGHT_STATE_MANAGER');
  assert.equal(spec.references['D18-32'].type, 'SHARED_MESSAGE_MANAGER');
  const variants = {
    IDENT: ['1','2'], PROGRESS: ['1','2','3','4'], 'N1 LIMIT': ['GROUND','AIR'], 'TAKEOFF REF': ['1','2'],
    CLB: ['ECON','MAX ANGLE','MAX RATE','MANUAL SPD','RTA','ENG OUT','CRZ'],
    CRZ: ['ECON','LRC','MANUAL SPD','RTA','ENG OUT'],
    DES: ['PATH','SPD','MANUAL SPD','RTA','CRZ'], 'VERT MODES': ['CLB','CRZ','DES'], 'FIX INFO': ['1','2']
  };
  const expectedPages = Object.keys(registry.definitions).flatMap(name =>
    variants[name] ? variants[name].map(variant => name + '#' + variant) : [name]);
  const acarsVariants = Object.keys(require('../display/pages/acars').variants);
  assert.deepEqual(Object.keys(spec.pages).sort(), [...expectedPages, ...acarsVariants].sort());
  assert.equal(spec.pages['DES#PATH'].lsk['6L'].nextPage, 'DES FORECASTS');
  assert.equal(spec.pages['CLB#CRZ'].lsk['3R'].verification, 'DOCUMENTED');
  assert.equal(spec.pages['CRZ#LRC'].lsk['2L'].verification, 'UNVERIFIED');
  for (const page of Object.values(spec.pages)) {
    assert.deepEqual(Object.keys(page.lsk), lsk.keys);
    for (const key of lsk.keys) {
      const definition = page.lsk[key];
      assert.equal(definition.key, key);
      for (const property of ['label','value','visibleWhen','enabledWhen','inputFormat','validation',
        'onSelect','onEntry','onDelete','nextPage','stateMutation','requiresExec','message','source','verification']) {
        assert.ok(Object.hasOwn(definition, property));
      }
    }
  }
  assert.equal(spec.pages['INIT/REF INDEX'].lsk['2R'].enabledWhen, 'NEVER');
  assert.equal(spec.pages['IDENT#1'].lsk['4R'].implementation, 'RESERVED');
  assert.ok(lsk.keys.filter(key => key.endsWith('R')).every(key => spec.pages.MENU.lsk[key].enabledWhen === 'NEVER'));
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(require.resolve('../config/cdu-page-spec.js'), 'utf8'), sandbox);
  assert.equal(JSON.stringify(sandbox.window.MCDU_PAGE_SPEC), JSON.stringify(spec));
});

test('LSK uses address visibility and distinguishes format, condition, copy, entry and deletion', () => {
  const field = { obj: 'pos', key: 'ref', blank: '□□□□', type: 'airport' };
  const keys = lsk.bind(spec, 'POS INIT', [[], [field, null]], true);
  const effects = [];
  const ctx = {
    dismissMessage: () => false, value: () => 'HND', copy: data => effects.push(data),
    valid: (_, input) => input === 'JFK', write: (_, input, deleting) => {
      effects.push(deleting ? 'DEL' : 'WRITE ' + input);
      return true;
    },
    error: (...value) => effects.push(value)
  };
  lsk.operate(keys['2R'], { kind: 'EMPTY', text: '' }, ctx);
  lsk.operate(keys['2L'], { kind: 'EMPTY', text: '' }, ctx);
  lsk.operate(keys['2L'], { kind: 'DATA_ENTRY', text: 'A0' }, ctx);
  lsk.operate(keys['2L'], { kind: 'DATA_ENTRY', text: 'JFK' }, ctx);
  lsk.operate(keys['2L'], { kind: 'DELETE_REQUEST', text: '' }, ctx);
  assert.deepEqual(effects, ['HND', ['INVALID ENTRY','FORMAT'], 'WRITE JFK', '', 'DEL', '']);
  const status = lsk.bind(spec, 'MENU', [[null, { action: 'fake' }]], true);
  assert.equal(status['1R'].enabled, false);
  const sipart = lsk.bind(spec, 'IDENT#1', [[], [], [], [], [{ obj: 'ident', visible: false, acceptWhileBlank: true }]], true);
  assert.equal(sipart['5L'].visible, false);
  assert.equal(sipart['5L'].enabled, true);
});

test('scratchpad keeps data, DEL, advisory, system and errors independently', () => {
  const state = pad.create();
  assert.equal(state.entry.kind, 'EMPTY');
  for (const key of 'ABC') pad.press(state, key);
  pad.message(state, 'SINGLE FMC OPERATION', 'ADVISORY');
  pad.message(state, 'OP PROGRAM INVALID', 'SYSTEM');
  pad.message(state, 'INVALID ENTRY');
  for (const text of ['INVALID ENTRY', 'OP PROGRAM INVALID', 'SINGLE FMC OPERATION']) {
    assert.equal(pad.display(state), text);
    pad.press(state, 'CLR');
  }
  assert.equal(pad.display(state), 'ABC');
  pad.press(state, 'DEL');
  assert.equal(state.entry.kind, 'DELETE_REQUEST');
  pad.press(state, 'X');
  assert.equal(pad.display(state), 'X');
});

test('preflight completion is advisory; REF AIRPORT and GATE validate actual database membership', () => {
  const airport = { airportRef: 1 };
  const gates = new Map([[1, new Map([['A12', { lat: 1, lon: 2 }]])]]);
  const findAirport = id => id === 'HND' ? airport : null;
  assert.equal(preflight.setPositionEntry({ key: 'ref', input: 'HND', findAirport }).airport, airport);
  assert.equal(preflight.setPositionEntry({ key: 'ref', input: 'QQQQ', findAirport }).category, 'DATABASE');
  assert.equal(preflight.setPositionEntry({ key: 'gate', input: 'A12', gates }).error, 'ENTER REF AIRPORT');
  assert.deepEqual(preflight.setPositionEntry({ key: 'gate', input: 'A12', reference: airport, gates }).gate, { lat: 1, lon: 2 });
  assert.equal(preflight.setPositionEntry({ key: 'gate', input: 'A12', reference: airport, gates: new Map() }).error, 'GATE NOT IN DB');
  const db = { pos: { irs: 'SET' }, active: { origin: 'HND', dest: 'JFK' }, perf: { gw: '67', alt: 'FL330' } };
  assert.ok(preflight.completion(db, { position: {}, navigationReady: true, performanceReady: true }).complete);
  assert.equal(preflight.completion(db, { position: {}, navigationReady: false, performanceReady: true }).complete, false);
});

test('INIT/REF 6R follows the 20 kt boundary and air mode independently', () => {
  for (const speed of [0, 19.9]) assert.equal(preflight.nextIndex(true, speed), 'MAINT INDEX');
  for (const speed of [20, 40]) assert.equal(preflight.nextIndex(true, speed), null);
  assert.equal(preflight.nextIndex(false, 0), 'NAV STATUS');
});

test('IDENT model parity, database availability, validity, swaps, and explicit BITE outcomes', () => {
  assert.equal(ident.modelVisible(() => false), true);
  for (const fault of ['airframePin', 'enginePin', 'performanceDatabase', 'pinPerformanceMismatch']) {
    assert.equal(ident.modelVisible(id => id === fault), false);
  }
  const start = fmcDatabase.effectiveTime('0901Z  11/26/26');
  const stop = fmcDatabase.effectiveTime('0901Z  12/24/26');
  const banks = { world: { from: null, until: null }, faa: { from: start, until: stop } };
  assert.equal(ident.validity(null, start), 'MISSING');
  assert.equal(ident.validity(banks.world, start), 'UNSPECIFIED');
  assert.equal(ident.validity(banks.faa, start - 1), 'OUTDATED');
  assert.equal(ident.validity(banks.faa, start), 'VALID');
  assert.equal(ident.validity(banks.faa, stop), 'OUTDATED');
  const active = ident.bankState();
  assert.equal(ident.swap(active, false, banks, false), 'DB SWAP INHIBITED');
  assert.equal(active.active, 'world');
  assert.equal(ident.swap(active, true, banks, true), 'NAV DATA NOT AVAILABLE');
  assert.equal(ident.swap(active, true, banks, false), '');
  assert.deepEqual(active, { active: 'faa', inactive: 'world' });
  const flags = ident.bite(id => ['navCrossCompare','ofpCrossCompare','airframePin'].includes(id),
    { activeBank: banks.faa, cdu: true, ownFmc: true, otherFmc: false });
  assert.deepEqual(Object.values(flags), ['FAIL','FAIL','PASS','FAIL','FAIL (SIM)','PASS']);
  const invalid = hardware.read({ power: true, boot: false, faults: { fmc1Ofp: true }, selector: 'NORMAL', cdu: 'cdu', legacy: 'normal' });
  assert.equal(invalid.components.fmc1.dataStatus, 'OP PROGRAM INVALID');
  assert.equal(invalid.components.fmc2.validity, true);
  assert.equal(invalid.components.cdu.validity, true);
});

test('FMC time can fall back to its own UTC clock and keeps the aircraft clock separate', () => {
  const now = Date.UTC(2026, 11, 10, 4, 0);
  assert.equal(ident.timeEntry('2460', now), null);
  const internal = ident.timeEntry('1530', now);
  const adjusted = ident.fmcTime(now + 60000, false, internal);
  assert.equal(adjusted.utc, Date.UTC(2026, 11, 10, 15, 31));
  assert.equal(adjusted.source, 'INTERNAL');
  assert.equal(ident.fmcTime(now, true, internal).utc, now);
  assert.equal(ident.fmcTime(now, true, internal).source, 'GPS');
});

test('transaction registry reports route, procedure and supplemental changes without exposing them to ACT', () => {
  const active = { origin: 'HND', dest: 'JFK', legs: [], sid: 'TEST' };
  const db = { active, draft: null, pending: {} };
  plan.edit(db, { obj: 'route', key: 'sid' }, 'DIFFERENT', false);
  plan.stage(db, 'offset', 'R1');
  plan.stage(db, 'posShift', { value: 'N3500.0E13900.0', fmc: 'fmc1' });
  assert.deepEqual(plan.transactionList(db), ['ROUTE_MODIFICATION', 'PROCEDURE_CHANGE', 'OFFSET_MODIFICATION', 'POSITION_SHIFT']);
  assert.equal(db.active.sid, 'TEST');
  assert.equal(plan.transactionTypes.DIRECT_TO, null);
  plan.erase(db);
  assert.deepEqual(plan.transactionList(db), []);
});

test('INDEX binds all defined LSK destinations and the reserved 2R at runtime', () => {
  const sandbox = {
    McduNavigation: require('../navigation'),
    McduIdent: ident,
    McduPreflight: preflight
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../systems/preflight-pages.js'), 'utf8'), sandbox);
  const helpers = { L: (v, to) => ({ v, to }), P: (...rows) => rows };
  const config = { ground: true, snapshot: { position: { speed: 0 } }, configuredAcars: true };
  const resolver = inputs => {
    const { rows } = sandbox.McduPreflightPages.render('INIT/REF INDEX', inputs, helpers);
    return lsk.bind(spec, 'INIT/REF INDEX', rows, true);
  };
  const slots = resolver(config);
  const found = Object.fromEntries(Object.entries(slots).map(([key, entry]) => [key, entry.nextPage]));
  assert.deepEqual(found, {
    '1L':'IDENT','1R':'NAVIGATION REFERENCE','2L':'POS INIT','2R':null,
    '3L':'PERF INIT','3R':'ALTERNATE DESTINATION','4L':'TAKEOFF REF','4R':'ACARS',
    '5L':'APPROACH REF','5R':'SELECTABLE CONFIGURATION','6L':'LATERAL OFFSET','6R':'MAINT INDEX'
  });
  assert.equal(resolver({ ...config, ground: false })['6R'].nextPage, 'NAV STATUS');
  assert.equal(resolver({ ...config, configuredAcars: false })['4R'].visible, false);
});
