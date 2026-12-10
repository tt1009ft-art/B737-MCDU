const assert = require('node:assert/strict');
const test = require('node:test');
const perf = require('../performance/vertical');
const wind = require('../navigation/wind-profile');
const phase = require('../guidance/flight-phase');
const profile = require('../guidance/vertical-profile');
const vnav = require('../guidance/vnav');
const core = require('../systems/vertical-navigation');
const performance = require('../systems/performance');
const interfaces = require('../systems/interfaces');

const now = Date.UTC(2026, 11, 10, 12);
const origin = { name: 'ORIG', lat: 0, lon: 0 };
const destination = { name: 'DEST', lat: 0, lon: 4 };
const point = { name: 'FIX', point: { lat: 0, lon: 2 }, constraint: '210/FL190A' };
const route = { origin, destination, waypoints: [point, { name: 'DEST', point: destination, destination: true }] };
const position = { lat: 0.2, lon: 1 };
const metrics = profile.routeMetrics(route, 0, position);
const model = { grossWeightKg: 65000, zeroFuelWeightKg: 60000, costIndex: 70, cruiseAltitudeFt: 35000,
  actualFuelWeightKg: 11000, reserveFuelWeightKg: 2000, outsideAirTemperatureC: 5, n1Limit: 93, n1Target: 88 };
const near = (actual, expected, accuracy = 0.1) => assert.ok(Math.abs(actual - expected) <= accuracy, `${actual} != ${expected}`);
const build = options => profile.build({
  metrics, now, groundSpeedKt: 300, altitudeFt: 18000, cruiseFt: 35000, endFt: 100, angle: 3,
  climbRate: 1600, stepFt: 37000, flightPhase: 'CLIMB', routeRevision: 2, performanceRevision: 9,
  constraint: performance.constraint, ...options
});

test('climb, cruise and descent modes are independent and use verified simulator targets', () => {
  const plan = perf.initial();
  assert.deepEqual(plan.selected, { CLB: 'ECON', CRZ: 'ECON', DES: 'ECON' });
  const schedule = (page, altitude = 17000, limits = {}, leg = {}, rta = { speedCorrectionKt: 0 }) =>
    perf.schedule(plan, page, model, altitude, limits, leg, rta);
  const climb = schedule('CLB').ias;
  perf.setMode(plan, 'CLB', 'MAX ANGLE');
  const angle = schedule('CLB').ias;
  perf.setMode(plan, 'CLB', 'MAX RATE');
  const rate = schedule('CLB').ias;
  assert.equal(new Set([climb, angle, rate]).size, 3);
  assert.ok(perf.climbRate('MAX RATE', 65000, 15000, 93) > perf.climbRate('MAX ANGLE', 65000, 15000, 93));
  const econ = schedule('CRZ', 32000).mach;
  perf.setMode(plan, 'CRZ', 'LRC');
  assert.notEqual(schedule('CRZ', 32000).mach, econ);
  perf.update(plan, 'spd-CRZ', perf.parse('spd-CRZ', 'M.77'));
  assert.deepEqual([schedule('CRZ', 35000).mode, schedule('CRZ', 35000).ias, schedule('CRZ', 35000).mach],
    ['MANUAL SPD', null, 0.77]);
  perf.update(plan, 'spd-DES', perf.parse('spd-DES', '275'));
  assert.equal(schedule('DES', 9999).ias, 240);
  assert.equal(schedule('DES', 10000).ias, 275);
  assert.equal(schedule('DES', 9999, {}, { speed: 220 }).ias, 220);
  assert.equal(schedule('DES', 9999, { min: 260 }).limitation, 'SPD LIMIT CONFLICT');
  assert.equal(schedule('CLB', 9999).restriction, null);
  assert.equal(plan.descentStrategy, 'PATH');
  assert.equal(perf.parse('spd-CRZ', 'M.98'), null);
  assert.equal(perf.cruiseChange(35000, 37000), 'CLB');
  assert.equal(perf.cruiseChange(35000, 32000), 'DES');
  assert.equal(perf.cruiseChange(35000, 35000), 'CRZ');
  assert.deepEqual(perf.initial({ CLB: 250 }).manual.CLB, { ias: 250, mach: null });
});

test('one RTA target uses PERF LIMITS tolerance and prevents UTC rollover drift', () => {
  const plan = perf.initial();
  perf.update(plan, 'rta', perf.parse('rta', 'FIX/120930'), now);
  assert.equal(plan.rta.utc, now + 570000);
  const late = perf.rtaPrediction(plan.rta, metrics, now, 300, 5);
  assert.equal(late.status, 'LATE');
  assert.equal(late.speedCorrectionKt, 15);
  const within = perf.rtaPrediction({ waypoint:'FIX', utc: late.etaUtc + 10000 }, metrics, now, 300, 30);
  assert.equal(within.status, 'WITHIN TOL');
  assert.equal(perf.rtaPrediction(plan.rta, metrics, now, 0, 30).status, 'UNAVAILABLE');
  assert.equal(perf.rtaPrediction({ ...plan.rta, waypoint: 'ABSENT' }, metrics, now, 300, 30).status, 'UNAVAILABLE');
  perf.update(plan, 'rta', perf.parse('rta', 'FIX/1155'), now);
  assert.equal(plan.rta.utc, Date.UTC(2026, 11, 11, 11, 55));
  assert.equal(perf.parse('rta','FIX/246000'), null);
});

test('descent forecasts retain independent values and interpolate directions as vectors', () => {
  const plan = perf.initial();
  const fields = { transitionLevel: ['FL180',180], cabinDescentRateFpm: ['500',500],
    taiOnAltitudeFt: ['FL230',23000], taiOffAltitudeFt: ['9000',9000], isaDeviationC: ['-5',-5], qnhHpa: ['1004',1004] };
  for (const [key, [text,value]] of Object.entries(fields)) {
    assert.equal(perf.update(plan, key, perf.parse(key, text)), '');
    assert.equal(plan.forecast[key], value);
  }
  for (const [key, text] of [['wind-1', 'FL100/350/40'], ['wind-2', 'FL200/010/40']]) {
    assert.equal(perf.update(plan,key,perf.parse(key,text)), '');
  }
  const midpoint = wind.atAltitude(plan.forecast.windLayers, 15000);
  near(Math.min(midpoint.direction, 360 - midpoint.direction), 0);
  near(midpoint.speed, 39.39);
  assert.ok(perf.update(plan, 'wind-3', perf.parse('wind-3','FL100/100/05')));
  assert.equal(perf.parse('qnhHpa', '1513'), null);
  assert.equal(perf.parse('wind-1', 'FL100/550/50'), null);
  perf.update(plan,'wind-1',null);
  assert.equal(wind.atAltitude(plan.forecast.windLayers, 10000).direction, 10);
});

test('profile projects along the route, predicts T/C T/D E/D and never bridges a discontinuity', () => {
  near(metrics.positionNm, 60.04);
  near(metrics.remainingNm, 180.12);
  const result = build({ predictedFuelKg: 6000, currentFuelKg: 11000 });
  assert.equal(result.valid, true);
  near(result.topOfClimb.distanceAheadNm, 53.125);
  near(result.endOfDescent.alongTrackDistanceNm - result.topOfDescent.alongTrackDistanceNm,
    34900 / (6076.12 * Math.tan(Math.PI / 60)));
  assert.equal(result.endOfDescent.altitudeFt, 100);
  assert.equal(result.endOfDescent.predictedFuelKg, 6000);
  assert.equal(result.topOfDescent.calculationSource, 'SIMULATED GEOMETRIC');
  assert.equal(result.constraints.length, 2);
  assert.equal(result.constraints[0].qualifier, 'A');
  assert.ok(result.stepPoint.predictedTimeUtc > now);
  assert.equal(result.verticalDeviationFt, -17000);
  assert.equal(profile.isCurrent(result, 2, 9), true);
  assert.equal(profile.isCurrent(result, 2, 10), false);
  assert.equal(profile.isCurrent(result, 3, 9), false);
  const gap = { ...route, waypoints: [point, { name: 'DISCO', kind: 'discontinuity' }, route.waypoints[1]] };
  assert.equal(profile.routeMetrics(gap, 0, position), null);
  assert.equal(build({ endFt: null }).valid, false);
  assert.equal(build({ groundSpeedKt: 0 }).topOfDescent.predictedTimeUtc, null);
  assert.equal(profile.requiredVs(16000, 10000, 30, 300), -1000);
  assert.ok(profile.verticalBearing(16000, 10000, 30) < 0);
  assert.equal(profile.verticalBearing(10, 0, 0), null);
  assert.equal(profile.requiredVs(10, 0, 1, 0), null);
  assert.equal(profile.requiredVs(null, 0, 1, 300), null);
  const cruise = perf.cruisePrediction(model, metrics, 300, 15, 37000, 'CRZ', result);
  assert.ok(cruise.maxFt > cruise.optimumFt);
  assert.ok(cruise.predictedFuelKg < model.actualFuelWeightKg);
  assert.ok(Number.isFinite(cruise.savingPercent) && Number.isFinite(cruise.turbulenceN1));
  assert.equal(model.actualFuelWeightKg, 11000);
});

test('all VNAV eligibility gates retain separate reasons and preserve active guidance through advisory display', () => {
  const fit = { onGround: false, adiruNav: true, adiruValid: true, performanceValid: true, speedValid: true,
    glideslope: false, goAround: false, armed: true, operative: true, endValid: true, advisorySelected: false,
    alreadyActive: false, pathDescent: true, lnavValid: true };
  assert.deepEqual(vnav.eligibility(fit), { eligible: true, reasons: [] });
  for (const [key, reason] of [
    ['onGround','AIRCRAFT_ON_GROUND'], ['adiruNav','ADIRU_NOT_NAV'], ['adiruValid','ADIRU_DATA_INVALID'],
    ['performanceValid','PERFORMANCE_DATA_INVALID'], ['speedValid','PERFORMANCE_DATA_INVALID'],
    ['glideslope','GLIDESLOPE_ACTIVE'], ['goAround','GO_AROUND_ACTIVE'], ['armed','VNAV_NOT_ARMED_OR_OPERATIVE'],
    ['operative','VNAV_NOT_ARMED_OR_OPERATIVE'], ['endValid','END_OF_DESCENT_INVALID'],
    ['advisorySelected','ENG_OUT_ADVISORY'], ['lnavValid','LNAV_INVALID_FOR_PATH_DESCENT']
  ]) assert.deepEqual(vnav.eligibility({ ...fit, [key]: !fit[key] }).reasons, [reason]);
  assert.equal(vnav.eligibility({ ...fit, advisorySelected: true, alreadyActive: true }).eligible, true);
  for (const key of ['reserveFuelWeightKg','costIndex','cruiseAltitudeFt']) {
    assert.equal(perf.usable({ ...model, [key]: null }, true), false);
  }
  assert.equal(perf.usable({ ...model, grossWeightKg:null, zeroFuelWeightKg:null }, true), false);
  assert.equal(perf.usable(model, false), false);
});

test('VNAV mode requests, MCP altitude, early rate, capture and interface validity are independent', () => {
  const base = { model: {
    flightPhase: 'CLIMB', strategy: 'PATH', profile: build({}), performancePlanValid: true,
    speed: { ias: 260, mach:null }, effectiveCruiseFt: 35000, requestAltitudeFt:null,
    climbRateFpm: 1450, pathCapture: 'INACTIVE', routeRevision: 2, performanceRevision: 9, distanceToTodNm: -5
  }, mcp: { altitudeFt: 33000, operative:true, glideslope:false, goAround:false },
  actual: { onGround:false, altitudeFt:18000, verticalSpeedFpm:900, groundSpeedKt:300, adiruNav:true, adiruValid:true },
  armed: true, fmcValid: true, constraint: { altitude: 21000, qualifier: 'A' } };
  const previous = { vnav: 'OFF' };
  const evaluate = (overrides = {}, modelOverrides = {}, lnav = 'ACTIVE', requested = true, state = previous) =>
    vnav.evaluate(state, requested, { ...base, ...overrides, model: { ...base.model, ...modelOverrides } }, lnav, true);
  assert.equal(evaluate({}, {}, 'ACTIVE', false).state, 'OFF');
  const climbing = evaluate();
  assert.equal(climbing.guidanceMode,'SPD');
  assert.equal(climbing.targetAltitudeFt, 33000);
  assert.equal(climbing.targetVerticalSpeedFpm, 1450);
  const cruise = evaluate({ actual: { ...base.actual, altitudeFt: 35000, verticalSpeedFpm: 0 },
    mcp: { ...base.mcp, altitudeFt: null } }, { flightPhase: 'CRUISE' });
  assert.equal(cruise.guidanceMode, 'PATH');
  assert.equal(cruise.targetVerticalSpeedFpm, 0);
  assert.equal(evaluate({ mcp: { ...base.mcp, altitudeFt: null } }).targetAltitudeFt, null);
  const descentModel = { flightPhase: 'DESCENT' };
  const descending = { ...base.actual, verticalSpeedFpm: -500 };
  const early = evaluate({ earlyDescentRequested:true, actual:descending, mcp:{ ...base.mcp, altitudeFt: 4000 },
    constraint:{ altitude:null } }, descentModel);
  assert.equal(early.capture, 'PATH_CAPTURE_PENDING');
  assert.equal(early.targetVerticalSpeedFpm, -1000);
  const captured = evaluate({ earlyDescentRequested:true, actual:descending, mcp:{ ...base.mcp, altitudeFt: 4000 },
    constraint:{ altitude:null } }, { ...descentModel, profile:{ ...base.model.profile, extendedDeviationFt: 45 } });
  assert.equal(captured.capture, 'PATH_CAPTURED');
  assert.notEqual(captured.targetVerticalSpeedFpm, -1000);
  assert.equal(evaluate({}, descentModel, 'ARMED').guidanceMode, 'NONE');
  const speedDescent = evaluate({ actual: descending, mcp: { ...base.mcp, altitudeFt: 4000 }, constraint:{ altitude:null } },
    { flightPhase:'DESCENT', strategy:'SPD' }, 'ARMED');
  assert.equal(speedDescent.guidanceMode, 'SPD');
  const hardware = { source: 'fmc1', components: { fmc1: { power: true, validity:true }, cds: { power:true } } };
  for (const flightPhase of ['TAKEOFF', 'APPROACH', 'GO_AROUND']) {
    const vertical = evaluate({}, { flightPhase });
    const output = interfaces.read(hardware, { vertical, vnav:vertical.state, lateralEligible:true }, model);
    assert.equal(output.dfcs.airspeedTarget, null);
    assert.equal(output.autothrottle.speedTarget, null);
    assert.equal(output.autothrottle.n1Target, 88);
    assert.equal(output.autothrottle.modeCommand, 'N1');
  }
  assert.equal(interfaces.read(hardware, { vertical:climbing }, model).dfcs.airspeedTarget, 260);
});

test('flight phases apply synthetic events, MCP altitude intervention gates, and route/weight revisions', () => {
  const p = { onGround:true, altitudeFt:0, groundSpeedKt:0, verticalSpeedFpm:0, cruiseAltitudeFt:35000 };
  assert.equal(phase.evaluate(null,p), 'PREFLIGHT');
  assert.equal(phase.evaluate('PREFLIGHT', { ...p, groundSpeedKt:50 }), 'TAKEOFF');
  assert.equal(phase.evaluate('DESCENT', p), 'FLIGHT_COMPLETE');
  assert.equal(phase.evaluate('CRUISE', { ...p, onGround:false, altitudeFt:35000, goAround:true }), 'GO_AROUND');
  assert.equal(phase.evaluate('CRUISE', { ...p,onGround:false, altitudeFt:35000, approach:true }), 'APPROACH');
  assert.equal(phase.evaluate('CLIMB', { ...p,onGround:false, altitudeFt:35000 }), 'CRUISE');
  assert.equal(phase.evaluate('CRUISE', {
    ...p,onGround:false, altitudeFt:35000, intervention:true, requestedCruiseAltitudeFt:37000
  }), 'CRUISE_CLIMB');
  const verticalPlan = perf.initial();
  const runtime = core.runtime();
  const aircraft = { onGround:false, altitudeFt:35000, groundSpeedKt:400, verticalSpeedFpm:0 };
  const mcp = { ...core.initialMcp(), altitudeFt: 37000 };
  verticalPlan.requestedCruiseAltitudeFt = 37000;
  verticalPlan.endAltitudeFt = 250;
  const prepare = options => core.prepare({ plan:verticalPlan, runtime, mcp, aircraft, route, sequence:0,
    position, activeCruiseFt:35000, ...options });
  assert.equal(prepare().flightPhase, 'CRUISE');
  runtime.intervention = true;
  assert.equal(prepare().flightPhase, 'CRUISE_CLIMB');
  assert.equal(prepare({ mcp:{ ...mcp, altitudeFt:0 } }).intervention, false);
  const before = prepare();
  const read = options => core.read({ preparation:before, flightRuntime: runtime, plan:verticalPlan,
    activePerf:model, storedPerf:{ phaseLimits:{ CLB:{}, CRZ:{}, DES:{} } }, aircraft, mcp, now,
    routeRevision: 2, constraint:performance.constraint, adiru:{mode:'NAV',valid:true}, fmcValid:true,
    perfDatabaseValid:true, armed:true, ...options }).model;
  const first = read();
  const drafts = read({ modified: { metrics:null } });
  assert.equal(drafts.profile.valid, true);
  assert.equal(drafts.modifiedProfile.valid, false);
  assert.equal(drafts.profile.routeRevision, 2);
  assert.equal(drafts.performanceRevision, first.performanceRevision);
  const changed = read({ activePerf:{ ...model, grossWeightKg: 66000 } });
  assert.ok(changed.performanceRevision > first.performanceRevision);
  assert.equal(profile.isCurrent(first.profile, 2, changed.performanceRevision), false);
});
