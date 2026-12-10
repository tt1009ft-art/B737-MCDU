const assert = require('node:assert/strict');
const test = require('node:test');
const messages = require('../core/message-manager');
const pad = require('../systems/scratchpad');
const approach = require('../performance/approach');
const reference = require('../navigation/reference-data');
const data = require('../systems/nav-database');
const holding = require('../guidance/holding-guidance');
const guidance = require('../systems/guidance');
const fix = require('../navigation/fix-reference');
const plan = require('../systems/flight-plan');
const acars = require('../systems/acars');
const flightCompletion = require('../core/flight-completion');
const nav = require('../navigation');

const a = { lat: 0, lon: 0 };
const b = { lat: 0, lon: 2 };
const center = { lat: 1, lon: 1 };
const route = { origin: a, destination: b, waypoints: [{ name: 'SKY', point: b }, { name: 'DEST', point: { lat: 0, lon: 3 } }] };
const now = Date.UTC(2026, 11, 10, 23, 59);
const modelData = () => data.build({ points: [
  ['ORIG', 0, 0, 'APT', 'ORIG', 'ORG', 1, null, [14]],
  ['DEST', 0, 3, 'APT', 'DEST', 'DST', 2, null, [50]],
  ['ABC', 0, 1, 'NDB', '', '', null, null, [2, -4, 350]]
] }, { airports: {
  2: [[['04L', 12000, 'ASP', 42, [0, 3, 42]]], [['04L', 'IDST', 110.3, 34, 'ILS']], [], []]
} }, { fixes: [['SKY', 0, 2, 'FIX']], airways: {} });

test('approach uses the activated runway, real localizer metadata and an isolated training landing speed', () => {
  const database = modelData();
  const state = approach.initial();
  const performance = { grossWeightKg: 60000, zeroFuelWeightKg: 54000 };
  const active = { origin: 'ORIG', dest: 'DEST', arrRwy: '04L', app: 'ILS OR LOC RWY 04L', legs: [] };
  const read = options => approach.read(state, {
    performance, route: active, resolved: database.resolveRoute(active), database, perfValid: true,
    prediction: { fuelKg: 3000 }, ...options
  });
  const result = read();
  assert.equal(result.runwayLengthFt, 12000);
  assert.equal(Math.round(result.runwayLengthM), 3658);
  assert.equal(result.ils.localizer, 'IDST');
  assert.equal(result.ils.frequencyMHz, 110.3);
  assert.equal(result.ils.frontCourseDeg, 34);
  assert.equal(result.landingDistanceAvailableFt, null);
  assert.equal(result.windCorrectionKt, 5);
  assert.equal(result.glideslopeEnabled, true);
  assert.equal(result.glideslopeActive, false);
  assert.equal(result.predictedLandingWeightKg, 57000);
  assert.equal(result.candidates.find(item => item.flapSetting === 30).source, 'TRAINING_DATA');
  assert.equal(read({ perfValid: false }).candidates[0].vrefKt, null);
  assert.equal(read({ route: { ...active, app: 'RNAV (GPS) RWY 04L' } }).ils, null);
  assert.equal(read({ route: { ...active, app: 'ILS RWY 04R' } }).ils.frequencyMHz, null);
  state.manualWeightKg = approach.parse('weight', '65.0', 'KG');
  state.selected = approach.parse('speed', '30/135');
  assert.equal(read().referenceGrossWeightKg, 65000);
  assert.equal(read().currentCalculatedGrossWeightKg, 60000);
  assert.equal(read().correctedSpeedKt, 140);
  for (const [value, expected] of [['0', 0], ['20', 20], ['21', null], ['-1', null]]) {
    assert.equal(approach.parse('wind', value), expected);
  }
  state.completedRunway = approach.runwayKey(active);
  assert.equal(read().runwayLengthFt, null);
  assert.equal(read({ route: { ...active, app: 'ILS RWY 04L', arrRwy: '' } }).runwayLengthFt, null);
});

test('reference layers preserve permanent records, share capacity, and validate an entire uplink before applying', () => {
  const database = modelData();
  const layers = reference.initial();
  assert.equal(reference.find(layers, database, 'AIRPORT', 'DST', a).elevationFt, 50);
  assert.equal(reference.find(layers, database, 'NAVAID', 'ABC', a).frequency, 350);
  assert.equal(reference.frequencyUnit('NDB'), 'KHZ');
  assert.equal(reference.find(layers, database, 'WAYPOINT', 'SKY', a).layer, 'permanent');
  assert.equal(reference.find(layers, database, 'RUNWAY', 'RW04L/DST', a).elevationFt, 42);
  assert.equal(reference.find(layers, database, 'RUNWAY', 'RW04L/DST', a).lengthFt, 12000);
  assert.equal(reference.find(layers, database, 'WAYPOINT', 'QNONE', a), null);
  assert.equal(reference.date('20260230'), null);
  assert.equal(reference.date('20261212'), '2026-12-12');
  for (let i = 0; i < 20; i++) {
    assert.equal(reference.store(layers, i % 2 ? 'temporary' : 'supplemental',
      { type: 'WAYPOINT', name: 'TEST' + i, lat: 1, lon: 1 }, database, false), '');
  }
  const newFix = { type: 'WAYPOINT', name: 'NEW', lat: 0, lon: 0 };
  assert.equal(reference.store(layers, 'temporary', newFix, database, false), 'NAV STORAGE FULL (SIM)');
  assert.equal(reference.store(layers, 'temporary', newFix, database, true), '');
  assert.equal(reference.store(layers, 'supplemental', { ...newFix, name: 'TEST0' }, database, false), '');
  assert.equal(reference.store(layers, 'temporary', { ...newFix, name: 'TEST0' }, database, true), 'DUPLICATE IDENT (SIM)');
  assert.equal(reference.store(layers, 'temporary', { ...newFix, name: 'SKY' }, database, true), 'PERMANENT IDENT (SIM)');
  assert.equal(reference.find(layers, database, 'WAYPOINT', 'TEST0', a), null);
  assert.equal(reference.point(layers, 'TEST1').type, 'FIX');
  const payload = {
    effectiveDate: '20261212', source: 'TRAINING', dataSource: 'test fixture',
    records: [{ ...newFix, name: 'TEST0' }, { ...newFix, lat: 91 }]
  };
  const before = structuredClone(layers);
  assert.equal(reference.importSupplement(layers, payload, database, true), 'INVALID NAV DATA (SIM)');
  assert.deepEqual(layers, before);
  payload.records.pop();
  assert.equal(reference.importSupplement(layers, payload, database, true), '');
  assert.equal(reference.find(layers, database, 'WAYPOINT', 'TEST0', a).layer, 'supplemental');
  assert.equal(reference.limit('NAVAID', true), 40);
  assert.equal(reference.limit('AIRPORT', true), 6);
  assert.equal(reference.limit('WAYPOINT', true), 40);
  assert.equal(reference.limit('RUNWAY', true), null);
  for (const [type, limit] of [['AIRPORT', 6], ['NAVAID', 40], ['WAYPOINT', 40]]) {
    const bank = reference.initial();
    for (let i = 0; i < limit; i++) {
      assert.equal(reference.store(bank, i % 2 ? 'temporary' : 'supplemental',
        { ...newFix, type, name: 'LOCL' + i, classification: 'VOR' }, database, true), '');
    }
    assert.equal(reference.usage(bank, type), limit);
    assert.equal(reference.store(bank, 'supplemental', { ...newFix, type, classification: 'VOR' }, database, true), 'NAV STORAGE FULL (SIM)');
  }
  assert.equal(reference.parse('frequency', '369', {classification: 'NDB'}), 369);
  assert.equal(reference.parse('frequency', '369', {classification: 'VOR'}), null);
});

test('Flight Complete archives the passage and clears only scoped route, temporary and approach data', () => {
  const state = { initial: { flt: 'SK40' }, active: { flt: 'SK41', origin: 'ORIG', dest: 'DEST', arrRwy: '04L' },
    draft: { flt: 'SK42' }, approach: approach.initial(), waypointHistory: [{ waypointId: 'ABC', passedAtUtc: now - 1 }],
    navLayers: { temporary: [{}], supplemental: [{ name: 'DEF' }], supplementalEffectiveDate: '2026-12-10' },
    customer: { acars: false }, history: ['U1'], settings: { some: true } };
  flightCompletion.complete(state, now);
  assert.equal(state.lastFlight.flightNumber, 'SK41');
  assert.equal(state.lastFlight.completedAtUtc, now);
  assert.equal(state.lastFlight.waypointHistory[0].waypointId, 'ABC');
  assert.deepEqual(state.waypointHistory, []);
  assert.equal(state.active.flt, undefined);
  assert.equal(state.draft.flt, undefined);
  assert.equal(state.initial.flt, undefined);
  assert.equal(state.approach.completedRunway, 'DEST/04L');
  assert.deepEqual(state.navLayers.temporary, []);
  assert.equal(state.navLayers.supplemental[0].name, 'DEF');
  assert.equal(state.navLayers.supplementalEffectiveDate, '2026-12-10');
  assert.equal(state.customer.acars, false);
  assert.deepEqual(state.history, ['U1']);
  assert.equal(state.settings.some, true);
});

test('hold commits through shared EXEC, traverses both turns, and resumes only at the fix after exit EXEC', () => {
  assert.equal(holding.defaultTime(13999), 1);
  assert.equal(holding.defaultTime(14000), 1);
  assert.equal(holding.defaultTime(14001), 1.5);
  const published = holding.definition({ ...route.waypoints[0], hold: { inboundCourseDeg: 30, turnDirection: 'LEFT',
    courseReference: 'TRUE', legTimeMin: 1.5 } }, 0, 4, { altitude: 10000, bearing: 90, id: 2 });
  assert.equal(published.courseSource, 'DATABASE');
  assert.equal(published.legSource, 'DATABASE');
  const hold = holding.definition(route.waypoints[0], 0, 4, { altitude: 10000, bearing: 90, id: 1 });
  assert.deepEqual(holding.parse('quad', 'NW/270', now), { quadrant: 'NW', radialDeg: 270 });
  Object.assign(hold, holding.parse('course', '090/L', now), holding.parse('distance', '4.5', now),
    holding.parse('target', '180/FL150', now), holding.parse('efc', '0005', now));
  assert.equal(hold.legTimeMin, 1);
  assert.equal(hold.courseSource, 'MANUAL');
  assert.equal(hold.legMode, 'DISTANCE');
  assert.equal(new Date(hold.efcTimeUtc).getUTCDate(), 11);
  assert.equal(hold.targetAltitudeFt, 15000);
  const state = holding.initial();
  const db = { active: { legs: [] }, pending: {}, draft: null };
  plan.stage(db, 'hold', hold);
  assert.deepEqual(plan.transactionList(db), ['HOLD_MODIFICATION']);
  assert.equal(holding.status(state, db.pending.hold, false), 'MODIFIED');
  const tick = position => holding.tick(state, { route, revision: 4, sequence: 0, position, speed: 180,
    now: hold.efcTimeUtc + 1000, eligible: true });
  assert.equal(tick(b), null);
  assert.equal(holding.validate(hold, route, 5, 0), 'HOLD ROUTE CHANGED (SIM)');
  assert.equal(holding.validate(hold, route, 4, 1), 'HOLD FIX NOT AHEAD (SIM)');
  assert.equal(plan.commit(db, { validate: pending => holding.validate(pending.hold, route, 4, 0),
    apply: pending => state.entries.push(pending.hold) }), '');
  assert.equal(holding.status(state), 'ENTRY_PENDING');
  assert.equal(tick(b), 'ENTRY');
  const path = state.flying.path;
  assert.ok(path.length > 10);
  assert.deepEqual(path[0], path.at(-1));
  assert.ok(nav.course(path[0], path[1]).distance > 0.3);
  assert.equal(typeof holding.reference(state, b, 4).desiredTrack, 'number');
  plan.stage(db, 'holdExit', hold.id);
  assert.deepEqual(plan.transactionList(db), ['HOLD_EXIT']);
  assert.equal(holding.status(state, null, true), 'EXIT_ARMED_PENDING_EXEC');
  for (const point of path.slice(1)) tick(point);
  assert.equal(state.flying.status, 'ACTIVE');
  assert.equal(plan.commit(db, { validate: () => '', apply: () => { state.flying.status = 'EXIT_COMMITTED'; } }), '');
  for (const point of path.slice(1, -1)) tick(point);
  assert.equal(state.flying.status, 'EXIT_AT_FIX');
  assert.deepEqual(tick(path.at(-1)), { event: 'EXIT', resume: 1, ppos: false });
  assert.equal(holding.status(state), 'COMPLETED');
  assert.equal(holding.available({ fuelKg: 4000, reserveKg: 1500, tripFuelKg: 1500, flowKgHour: 2000 }), 30);
  assert.equal(holding.bestSpeed(60000, 18000, 15, 0), 205);
  assert.equal(holding.bestSpeed(60000, 18000, 15, 15), null);
  assert.equal(guidance.evaluate({ lnav: 'ACTIVE' }, { lnav: true }, {
    progress: { next: { point: b }, direct: { distance: 1 }, course: 90, crossTrack: 0 },
    fmcPosition: a, speed: 100, offsetReference: { desiredTrack: 120 }, holdReference: { desiredTrack: 270 }
  }).desiredTrack, 270);
});

test('FIX uses spherical intersections, supports antimeridian, and stores transferred geometry in the MOD route', () => {
  const context = { position: a, route, sequence: 0, speed: 300, now, altitudeAt: () => 22000 };
  const radial = fix.predict(center, fix.parse('180'), context);
  assert.equal(fix.current({ ...a, variationDeg: -5 }, b).fromFixMagneticDeg, 95);
  assert.equal(fix.current(a, b).fromFixTrueDeg, 90);
  assert.equal(fix.current(a, b).toFixTrueDeg, 270);
  assert.ok(Math.abs(radial.lon - 1) < 1e-5);
  assert.ok(radial.etaUtc > now);
  assert.equal(radial.altitudeFt, 22000);
  const ring = fix.predict(center, fix.parse('/65'), context);
  assert.ok(ring.dtg < radial.dtg);
  assert.equal(fix.predict(center, fix.parse('000'), context), null);
  assert.equal(fix.predict(center, fix.parse('/30'), context), null);
  const beam = fix.predict(center, { abeam: true }, context);
  assert.ok(Math.abs(beam.lon - 1) < 1e-5);
  const antimeridian = fix.onSegment({ lat: 0, lon: 179 }, { lat: 0, lon: -179 },
    { lat: 1, lon: 180 }, fix.parse('180'));
  assert.ok(Math.abs(Math.abs(antimeridian.lon) - 180) < 1e-6);
  for (const waypoint of [{ kind: 'discontinuity' }, { pathType: 'HEADING', point: b }]) {
    assert.equal(fix.predict(center, fix.parse('180'), { ...context, route: { waypoints: [waypoint, ...route.waypoints] } }), null);
  }
  const selected = { ...fix.initial(), fix: { ...center, name: 'TEST' }, entries: [fix.parse('180'), fix.parse('/65'), null] };
  assert.equal(fix.overlays(selected).length, 3);
  const database = modelData();
  const active = { origin: 'ORIG', dest: 'DEST', legs: [] };
  const db = { active, pending: {}, sim: { sequence: 0 } };
  const generated = { name: 'XF0001', lat: radial.lat, lon: radial.lon, originalFix: 'TEST' };
  assert.equal(plan.edit(db, { obj: 'leg', key: 0 }, generated.name, false, generated), true);
  assert.equal(db.active.legs.length, 0);
  assert.deepEqual(database.resolveRoute(db.draft, a).waypoints[0].point, generated);
  assert.equal(plan.commit(db, { position: a, validate: () => '', apply: () => {} }), '');
  assert.deepEqual(database.resolveRoute(db.active, a).waypoints[0].point, generated);
  assert.deepEqual(fix.overlays(fix.initial()), []);
});

test('ACARS flight-plan and winds validators require resolved data and local review', () => {
  const database = modelData();
  const state = acars.initial();
  assert.equal(acars.request(state, 'flightPlan', false), 'ACARS NOT AVAILABLE');
  assert.equal(acars.request(state, 'flightPlan', true), '');
  assert.equal(acars.request(state, 'flightPlan', true), 'REQUEST ALREADY OPEN');
  const firstRequest = state.flightPlan.id;
  const payload = acars.routeUplink({ origin: 'ORIG', dest: 'DEST', flt: 'SIM101', legs: ['SKY'] }, database, a, {});
  assert.equal(payload.legs[0].name, 'SKY');
  assert.equal(acars.routeUplink({ origin: 'ORIG', dest: 'DEST', legs: ['MISSING'] }, database, a, {}), null);
  assert.equal(acars.receive(state, 'flightPlan', payload), '');
  assert.equal(acars.finish(state, 'flightPlan', true), 'NO UPLINK DATA');
  assert.equal(acars.review(state, 'flightPlan'), '');
  assert.equal(acars.finish(state, 'flightPlan', false), '');
  assert.equal(state.flightPlan.status, 'REJECTED');
  assert.equal(acars.request(state, 'flightPlan', true), '');
  assert.notEqual(state.flightPlan.id, firstRequest);
  assert.equal(acars.fail(state, 'flightPlan'), '');
  assert.equal(state.flightPlan.status, 'FAILED');
  const winds = [{ waypoint: 'SKY', altitudeFt: 34000, directionDeg: 212, speedKt: 30, forecastUtc: now,
    validFromUtc: now - 500, validUntilUtc: now + 500 }];
  assert.deepEqual(acars.windsUplink(winds, route), winds);
  assert.equal(acars.windsUplink([...winds, ...winds], route), null);
  assert.equal(acars.windsUplink([{ ...winds[0], forecastUtc: now + 501 }], route), null);
});

test('shared queue preserves priority, FIFO, fault conditions, and separate acknowledgements across CDU views', () => {
  const manager = messages.create();
  const left = pad.create(manager, 'cdu');
  const right = pad.create(manager, 'cdu2');
  pad.data(left, 'ABC');
  messages.add(manager, { text: 'LINK READY', category: 'ACARS_STATUS', createdAtUtc: now });
  assert.equal(messages.displayState(manager, 'cdu').msg, false);
  messages.add(manager, { text: 'ADVISORY A', category: 'ADVISORY', createdAtUtc: now });
  messages.add(manager, { text: 'ADVISORY B', category: 'ADVISORY', createdAtUtc: now, clearableByPageChange: true });
  assert.deepEqual(messages.displayState(manager, 'cdu'), { msg: true, warning: false });
  messages.add(manager, { text: 'ALERT', category: 'ALERTING', createdAtUtc: now, conditionId: 'alert-a' });
  pad.message(left, 'BAD ENTRY');
  assert.equal(pad.display(left), 'BAD ENTRY');
  assert.equal(pad.display(right), 'ALERT');
  pad.press(left, 'A');
  assert.equal(left.entry.text, 'ABC');
  pad.press(left, 'CLR');
  assert.equal(pad.display(left), 'ALERT');
  pad.press(left, 'CLR');
  assert.equal(pad.display(left), 'ADVISORY A');
  assert.deepEqual(messages.displayState(manager, 'cdu'), { msg: true, warning: true });
  assert.equal(pad.display(right), 'ALERT');
  messages.resolve(manager, 'alert-a');
  assert.equal(pad.display(right), 'ADVISORY A');
  assert.deepEqual(messages.displayState(manager, 'cdu'), { msg: true, warning: false });
  pad.press(left, 'CLR');
  assert.equal(pad.display(left), 'ADVISORY B');
  messages.pageChange(manager, 'cdu');
  assert.equal(pad.display(left), 'LINK READY');
  assert.equal(messages.displayState(manager, 'cdu').msg, false);
  pad.press(left, 'CLR');
  assert.equal(pad.display(left), 'ABC');
  const pinned = { text: 'PROGRAM PIN ERROR', category: 'ALERTING', conditionId: 'pin' };
  assert.equal(messages.add(manager, pinned).id, messages.add(manager, pinned).id);
  pad.press(right, 'CLR');
  messages.pageChange(manager, 'cdu2');
  assert.equal(pad.display(right), 'PROGRAM PIN ERROR');
  messages.resolve(manager, 'pin');
  assert.equal(pad.display(right), 'ADVISORY A');
});
