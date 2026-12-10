const assert = require('node:assert/strict');
const test = require('node:test');
const weight = require('../performance/weight');
const inputs = require('../performance/inputs');
const state = require('../performance/state');
const takeoff = require('../performance/takeoff');
const engine = require('../performance/engine-model');
const fqis = require('../systems/fqis');
const acars = require('../systems/acars');
const perf = require('../systems/performance');

function fixture() {
  const p = state.initial();
  const env = { onGround: true, fqis: { weightKg: 5400, valid: true, oatC: 21 }, page: 'PERF INIT', config: { weightUnit: 'KG' },
    runway: { id: '04L', airport: 'KJFK', heading: 31 }, altitudeFt: 20 };
  const model = (phase = 'CRZ', leg) => perf.read(p, phase, leg, env);
  const set = (key, value, del = false) => perf.entry(p, key, value, del, model(), env);
  return { p, env, model, set };
}

test('GW and ZFW authority recalculate in kg; PLAN overrides FQIS without changing fuel or reserves', () => {
  const { p, env, model, set } = fixture();
  assert.equal(set('zfw', '60'), '');
  assert.equal(model().grossWeightKg, 65400);
  assert.deepEqual(model().weightSources, { gross:'CALCULATED', zfw:'MANUAL', actualFuel:'FQIS', effectiveFuel:'FQIS' });
  assert.equal(set('plan', '6.7'), '');
  assert.equal(model().grossWeightKg, 66700);
  assert.equal(env.fqis.weightKg, 5400);
  assert.equal(set('reserve', '0'), '');
  assert.equal(model().reserveFuelWeightKg, 0);
  assert.equal(set('gwcg', '67.4/24.5'), '');
  assert.equal(p.plannedFuelWeightKg, null);
  assert.equal(model().zeroFuelWeightKg, 62000);
  assert.equal(model().cruiseCgPercentMac, 24.5);
  assert.equal(model().weightSources.zfw, 'CALCULATED');
  assert.equal(p.takeoffCgPercentMac, null);
  assert.equal(set('gwcg', '4.0'), 'WEIGHT BELOW FUEL');
  env.fqis = fqis.read({ ...fqis.defaultInputs(), fuelValid: false });
  assert.equal(model().zeroFuelWeightKg, null);
  assert.equal(model().grossWeightKg, 67400);
});

test('unit switching preserves kg and migration stops the old synthetic inverse calculation from persisting', () => {
  const old = state.migrate({ gw: '67.0', zfw: '62.0', cg: '23', alt: 'FL330', ci: '0', v1:'120' });
  const context = { fqis: { weightKg: 4200, valid: true, oatC: null } };
  const before = perf.read(old, 'CRZ', null, { ...context, config: { weightUnit: 'KG' } });
  const pounds = perf.read(old, 'CRZ', null, { ...context, config: { weightUnit: 'LB' } });
  const after = perf.read(old, 'CRZ', null, { ...context, config: { weightUnit: 'KG' } });
  assert.equal(before.zeroFuelWeightKg, 62800);
  assert.equal(weight.display(pounds.grossWeightKg, 'LB'), '147.7');
  assert.equal(after.grossWeightKg, before.grossWeightKg);
  assert.equal(after.v1, 120);
  assert.equal(after.costIndex, 0);
  assert.equal(after.takeoffCgPercentMac, 23);
  assert.equal(weight.enter('147.7', 'LB'), 66996);
  assert.equal(weight.enter('-5', 'KG'), null);
});

test('planned fuel clear events and flight completion clear only their respective fields', () => {
  const { p, env, model, set } = fixture();
  assert.equal(set('zfw', '61'), '');
  assert.equal(set('plan', '7'), '');
  state.environmentEvent(p, 'ENGINE_START', true);
  assert.equal(p.plannedFuelWeightKg, null);
  assert.equal(model().grossWeightKg, 66400);
  assert.equal(set('plan', '7'), '');
  env.onGround = false;
  state.environmentEvent(p, 'AIR_GROUND', false);
  assert.equal(p.plannedFuelWeightKg, null);
  assert.equal(set('plan', '7'), 'PLAN INHIBITED');
  assert.equal(set('ci', '200'), '');
  assert.equal(set('crzAlt', 'FL330'), '');
  assert.equal(set('crzWind', '090/80'), '');
  assert.equal(set('tcOat', '-40F'), '');
  assert.equal(set('reserve', '2.0'), '');
  assert.equal(set('takeoffCg', '22'), '');
  state.environmentEvent(p, 'FLIGHT_COMPLETE', false);
  assert.equal(model().grossWeightKg, null);
  assert.equal(p.cruiseAltitudeFt, null);
  assert.equal(p.cruiseWind, null);
  assert.equal(p.topOfClimbOatC, null);
  assert.equal(p.reserveFuelWeightKg, null);
  assert.equal(p.costIndex, 200);
  assert.equal(p.takeoffCgPercentMac, 22);
});

test('PERF INIT inputs feed the synthetic profile only after prerequisites, and altitude is shared', () => {
  const { env, model, set } = fixture();
  assert.equal(inputs.displayWind({ direction: 0, speed: 0 }), '000/000');
  assert.equal(model().tripAltitudeFt, null);
  assert.equal(set('ci','0'), '');
  assert.equal(set('ci','200'), '');
  assert.equal(set('ci','201'), 'INVALID ENTRY');
  assert.equal(set('gwcg','67.4'), '');
  assert.equal(model().tripAltitudeFt, null);
  env.route = { origin: 'JFK', dest: 'SFO' };
  env.routeDistance = 2000;
  env.routeBearing = 270;
  assert.ok(model().tripAltitudeFt > 0);
  assert.ok(model().fuelPredictionKg > 0);
  assert.equal(set('crzAlt','FL350'), '');
  assert.equal(model('CLB').verticalConstraint, 35000);
  assert.equal(model('CRZ').cruiseAltitudeFt, 35000);
  assert.equal(model('DES', { constraint:'230/FL270A' }).verticalConstraint, 27000);
  assert.equal(set('tcOat','-20C'), '');
  assert.equal(model().topOfClimbOatC, -20);
  assert.equal(set('tcOat','-22F'), '');
  assert.equal(model().topOfClimbOatC, -30);
  assert.equal(model().outsideAirTemperatureC, 21);
  assert.equal(model().transitionAltitudeFt, 14000);
  env.route.departureTransitionAltitudeFt = 6000;
  assert.equal(model().transitionAltitudeFt, 6000);
  assert.equal(set('transAlt','7000'), '');
  assert.equal(model().transitionAltitudeFt, 7000);
  assert.equal(set('transAlt','',true), '');
  assert.equal(model().transitionAltitudeFt, 6000);
});

test('RTA range and per-phase speed bands do not alter real aircraft speed', () => {
  const { p, model, set } = fixture();
  assert.equal(p.rtaTolerance, 30);
  assert.equal(set('rta', '5'), '');
  assert.equal(set('rta', '30'), '');
  for (const value of ['4','31']) assert.equal(set('rta', value), 'INVALID ENTRY');
  for (const phase of ['CLB','CRZ','DES']) {
    assert.equal(set('phase-'+phase+'-min','200'), '');
    assert.equal(set('phase-'+phase+'-max','250'), '');
    assert.equal(set('phase-'+phase+'-max','199'), 'MIN SPD ABOVE MAX');
    assert.equal(set('phase-'+phase+'-target','260'), '');
    assert.equal(model(phase).speedTarget, 250);
    assert.equal(model(phase, { constraint:'190/FL210' }).speedTarget, null);
  }
});

test('thrust selections, same-condition comparable value, and rating isolation', () => {
  const { p, env, model, set } = fixture();
  assert.equal(model().activeN1Limit, null);
  assert.equal(perf.selectThrust(p, 'takeoff', 'TO-B', model().config), 'THRUST NOT AVAILABLE');
  env.config.allowBump = true;
  for (const mode of ['TO','TO-1','TO-2','TO-B']) {
    assert.equal(perf.selectThrust(p, 'takeoff', mode, model().config), '');
    assert.equal(model().takeoffThrustMode, mode);
  }
  assert.equal(set('selOat','45/30C'), '');
  assert.equal(model().assumedTemperatureC, 45);
  assert.equal(model().outsideAirTemperatureC, 30);
  assert.equal(model().actualOatC, 21);
  for (const [mode,n1,force] of [['TO-B',96,100],['CLB',85,110],['CLB-1',90,95],['CLB-2',92,85]]) {
    assert.equal(perf.trainN1(p, mode, n1, force, model()), '');
  }
  assert.equal(model().takeoffN1Limit, 96);
  assert.equal(model().climbThrustMode, 'CLB-1');
  for (const mode of engine.climbModes) {
    assert.equal(perf.selectThrust(p, 'climb', mode, model().config), '');
    assert.equal(model().climbThrustMode, mode);
  }
  env.onGround = false;
  assert.equal(model().activeThrustMode, 'CRZ');
  for (const mode of engine.airModes) {
    assert.equal(perf.selectThrust(p, 'air', mode, model().config), '');
    assert.equal(model().activeThrustMode, mode === 'AUTO' ? 'CRZ' : mode);
  }
  assert.equal(engine.automaticClimb({ thrust: 100, conditions:'warm' },
    [{ mode: 'CLB', valid: true, thrust: 80, conditions:'cold' }]), null);
});

test('takeoff revisions, individual candidate confirmation and reference TOW', () => {
  const { p, model, set } = fixture();
  for (const value of ['1','5','10','15','25']) assert.equal(set('flaps',value), '');
  assert.equal(set('flaps','2'), 'INVALID ENTRY');
  assert.equal(model().trim.status, 'INPUT_INCOMPLETE');
  assert.equal(set('gwcg','68'), '');
  assert.equal(set('takeoffCg','24'), '');
  assert.equal(model().trim.status, 'NOT_AVAILABLE');
  for (const [name, speed] of Object.entries({ v1:120, vr:125, v2:130 })) takeoff.entry(p, name, speed, 'FMC', 68000, false);
  assert.equal(model().speeds.vr.status, 'CANDIDATE');
  assert.equal(takeoff.confirmSpeed(p, 'vr'), '');
  assert.equal(model().vr, 125);
  assert.equal(model().v1, null);
  assert.equal(model().tow, 68000);
  p.qrhMode = true;
  assert.equal(model().vr, null);
  p.qrhMode = false;
  assert.equal(model().vr, 125);
  assert.equal(set('gwcg','69'), '');
  assert.equal(model().tow, 68000);
  assert.equal(model().speeds.vr.status, 'STALE');
  assert.equal(model().vr, null);
  assert.equal(set('v1','122'), '');
  assert.equal(model().tow, 'MIXED');
  assert.equal(model().v1, 122);
});

test('runway metadata, slope and acceleration height limits are separate fields', () => {
  const { p, env, model, set } = fixture();
  assert.equal(set('takeoffWind','270/11'), '');
  assert.equal(inputs.displayWind(p.takeoffWind,1), '270/11');
  assert.equal(set('slope','U0.5/033'), 'HEADING FROM NAV DB');
  assert.equal(set('slope','U0.5'), '');
  assert.equal(p.runwaySlope, 0.5);
  assert.equal(model().runwayHeading, 31);
  env.runway.heading = null;
  assert.equal(set('slope','D1.0/034'), '');
  assert.equal(model().runwayHeading, 34);
  for (const field of ['acceleration','engineOutAcceleration']) {
    assert.equal(set(field,'400'), '');
    assert.equal(set(field,'9999'), '');
    for (const invalid of ['399','10000']) assert.equal(set(field,invalid), 'INVALID ENTRY');
  }
  assert.equal(set('engineOutAcceleration','600'), '');
  assert.equal(p.accelerationHeightFt, 9999);
  assert.equal(p.engineOutAccelerationHeightFt, 600);
  env.engineOut = true;
  assert.equal(model().accelerationHeightReferenceFt, 600);
});

test('local ACARS separates request, receipt, review, accept, reject and reports', () => {
  const session = acars.initial();
  const { p, env, model, set } = fixture();
  assert.equal(acars.request(session,'takeoff',false), 'ACARS NOT AVAILABLE');
  assert.equal(set('vr','130'), '');
  assert.equal(acars.request(session,'takeoff',true), '');
  assert.equal(acars.finish(session,'takeoff',true), 'NO UPLINK DATA');
  assert.equal(acars.receive(session,'takeoff',{ vr:132 },p.takeoffRevision), '');
  assert.equal(session.takeoff.status, 'UPLINK_RECEIVED');
  assert.equal(acars.review(session,'takeoff'), '');
  assert.equal(model().vr, 130);
  assert.equal(acars.finish(session,'takeoff',false), '');
  assert.equal(model().vr, 130);
  const data = { vr:132, takeoffFlaps:5, towKg:68000, takeoffN1Limit:97 };
  assert.equal(perf.loadUplink('takeoff',p,data,'CRZ',null,env), '');
  assert.equal(model().vr, 132);
  assert.equal(model().takeoffN1Limit, 97);
  assert.equal(model().tow, 68000);
  assert.equal(model().speeds.vr.source, 'ACARS');
  assert.equal(perf.validateUplink('takeoff',{ vr:999 }), false);
  const pristine = JSON.stringify(p);
  assert.equal(perf.loadUplink('init',p,{ grossWeightKg:68000, zeroFuelWeightKg:65000 },'CRZ',null,env), 'UPLINK WEIGHT CONFLICT');
  assert.equal(JSON.stringify(p), pristine);
  assert.equal(perf.loadUplink('init',p,{ grossWeightKg:68000, zeroFuelWeightKg:62600, costIndex:20, cruiseAltitudeFt:35000 },'CRZ',null,env), '');
  assert.equal(model().perfInitComplete, true);
  assert.equal(model().weightSources.gross, 'ACARS');
  env.route = { origin: 'HND', dest: 'JFK' };
  env.routeDistance = 1500;
  assert.equal(perf.loadUplink('init',p,{ tripAltitudeFt:34000 },'CRZ',null,env), '');
  assert.equal(model().tripAltitudeSource, 'ACARS');
  assert.equal(model().tripAltitudeFt, 34000);
  env.route = { origin: 'HND', dest: 'SFO' };
  assert.equal(model().tripAltitudeSource, 'SIMULATED');
  assert.equal(acars.report(session,true,p.phaseLimits,0), '');
  assert.equal(session.report.status, 'RECORDED LOCALLY');
});
