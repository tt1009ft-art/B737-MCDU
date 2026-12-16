const assert = require('node:assert/strict');
const test = require('node:test');
const { init, dispatch, advance, snapshot } = require('../modules/hydraulic-power/model.js');
const store = require('../modules/hydraulic-power/session.js');

const input = (s, values) => dispatch(s, { type: 'inputs', values });
const fault = (s, values) => dispatch(s, { type: 'faults', values });
const select = (s, id, value) => dispatch(s, { type: 'switch', id, value });
const qty = (s, side, percent) => dispatch(s, { type: 'quantity', side, percent });
const chain = (s, ...ops) => ops.reduce((next, [id, value]) => select(next, id, value), s);
const arm = s => chain(s, ['guardAlt', true], ['alt', true]);
const manual = s => chain(s, ['guardA', true], ['fltA', 'STBY RUD']);

test('ATA29 A01–A03 initial state, EDP depressurization DC and Fire Shutoff', () => {
  let d = snapshot(init());
  assert.deepEqual([d.a.psi, d.b.psi, d.standby.psi, d.standby.request], [3000, 3000, 0, false]);
  assert.ok(Object.values(d.lamps).every(value => value === false));
  for (const [side, eng, dc, fire] of [['a', 'eng1', 'dc2', 'fire1'], ['b', 'eng2', 'dc1', 'fire2']]) {
    let s = select(init(), eng, false);
    d = snapshot(s);
    assert.deepEqual([d[side].edp.psi, d[side].psi, d[side].edp.rotation, d[side].edp.caseDrain], [0, 3000, true, true]);
    assert.equal(snapshot(input(s, { [dc]: false }))[side].edp.psi, 3000);
    s = input(init(), { [fire]: true });
    d = snapshot(s);
    assert.deepEqual([d[side].edp.shutoff, d[side].edp.caseDrain, d[side].electric.psi, d.lamps[eng + 'Low']], [false, false, 3000, false]);
    assert.equal(snapshot(input(s, { [fire]: false }))[side].edp.psi, 3000);
  }
});

test('ATA29 A04 A05 D04 D06 electrically driven pumps, separate cart path and low manifold pressure', () => {
  let s = input(init(), { engine1: false, engine2: false });
  for (const [side, ac, dc, electric, otherAc] of [['a', 'ac2', 'dc2', 'elec2', 'ac1'], ['b', 'ac1', 'dc1', 'elec1', 'ac2']]) {
    assert.equal(snapshot(input(s, { [ac]: false }))[side].electric.psi, 0);
    assert.equal(snapshot(input(s, { [dc]: false }))[side].electric.psi, 0);
    assert.equal(snapshot(input(s, { [otherAc]: false }))[side].electric.psi, 3000);
    assert.equal(snapshot(fault(s, { [electric + 'Trip']: true }))[side].electric.psi, 0);
  }
  s = chain(s, ['elec1', false], ['elec2', false], ['eng1', false], ['eng2', false]);
  assert.deepEqual([snapshot(s).a.psi, snapshot(s).b.psi], [47.5, 47.5]);
  const d = snapshot(input(s, { cartA: 3100 }));
  assert.deepEqual([d.a.psi, d.b.psi, d.standby.psi, d.a.edp.psi, d.a.electric.psi, d.users.leftTr.normalPsi], [3100, 47.5, 0, 0, 0, 0]);
  assert.equal(d.lamps.eng1Low, true);
  assert.equal(snapshot(input(init(), { fuel1Lb: 1200, fuel2Lb: 800 })).a.electric.psi, 3000);
});

test('ATA29 A06 A07 A08 D02 all pump hysteresis, Standby quantity and independent heat sensors', () => {
  for (const id of ['eng1', 'elec2', 'elec1', 'eng2', 'standby']) {
    let s = id === 'standby' ? arm(init()) : init();
    for (const [psi, expected] of [[1700,false],[1300,true],[1450,true],[1600,false],[1450,false]]) {
      s = input(s, { [id + 'Psi']: psi });
      assert.equal(snapshot(s).lamps[id + 'Low'], expected, id);
    }
  }
  assert.equal(snapshot(input(init(), { standbyPsi: 0 })).lamps.standbyLow, false);
  let s = qty(init(), 'standby', 51);
  assert.equal(snapshot(s).lamps.standbyQty, false);
  s = qty(s, 'standby', 50);
  assert.equal(snapshot(s).lamps.standbyQty, true);
  assert.equal(snapshot(arm(s)).lamps.standbyQty, true);
  assert.equal(snapshot(input(s, { lamps: false })).lamps.standbyQty, false);
  s = input(init(), { elec2FluidF: 224, elec2MotorF: 234 });
  assert.equal(snapshot(s).lamps.elec2Hot, false);
  s = input(s, { elec2FluidF: 225 });
  assert.equal(snapshot(s).p7.hyd, true);
  s = input(s, { elec2MotorF: 235 });
  s = input(s, { elec2FluidF: 185, elec2MotorF: 200 });
  assert.deepEqual([snapshot(s).lamps.elec2Hot, snapshot(s).lamps.elec1Hot, snapshot(s).a.electric.psi], [true, false, 3000]);
  assert.equal(snapshot(input(s, { elec2MotorF: 185 })).lamps.elec2Hot, false);
});

test('ATA29 A09 A10 D01 D03 D08 RF profiles, per-value invalidity, power and SYS routing', () => {
  let s = qty(qty(select(init(), 'sys', true), 'a', 75), 'b', 77);
  let d = snapshot(s);
  assert.deepEqual([d.sys.a.rf, d.sys.b.rf, d.sys.destination], [true, false, 'LOWER']);
  assert.equal(d.sys.a.aomRf, false);
  assert.equal(snapshot(input(s, { postLandingTaxi: true })).sys.a.aomRf, true);
  assert.equal(snapshot(input(qty(s, 'a', 76), { postLandingTaxi: true })).sys.a.aomRf, false);
  assert.equal(snapshot(qty(s, 'a', 76)).sys.a.rf, true);
  assert.equal(snapshot(input(s, { air: true })).sys.a.rf, false);
  assert.equal(snapshot(input(s, { teUp: false, engine1: false, engine2: false })).sys.a.rf, true);
  d = snapshot(input(s, { aPressureValid: false, bQuantityValid: false }));
  assert.deepEqual([d.sys.a.psi, d.sys.b.psi, d.sys.b.quantity, d.a.psi, d.lamps.eng1Low], [null, 3000, null, 3000, false]);
  d = snapshot(input(s, { deu1: false }));
  assert.ok(d.sys.a.quantity !== null && d.sys.b.quantity !== null && d.sys.a.psi === null);
  assert.equal(snapshot(fault(s, { eng1Switch: 'LOW' })).lamps.eng1Low, true);
  s = input(s, { inboard: true });
  assert.equal(snapshot(s).sys.destination, 'INBOARD');
  assert.equal(snapshot(select(s, 'sys', false)).sys.destination, null);
  assert.equal(snapshot(input(s, { duPower: false })).sys.destination, null);
});

test('ATA29 A11 A12 leaks, hold-up, independent air and liquid servicing', () => {
  let s = advance(fault(init(), { aEdpLeak: true }), 30000);
  let d = snapshot(s);
  assert.deepEqual([d.a.edp.fluid, d.a.electric.fluid, d.a.psi, d.users.leftTr.normalPsi], [false, true, 3000, 0]);
  assert.equal(snapshot(dispatch(s, { type: 'clear-faults' })).a.gallons, d.a.gallons);
  d = snapshot(advance(fault(init(), { aCommonLeak: true }), 30000));
  assert.equal(d.a.gallons, 0);
  d = snapshot(advance(fault(init(), { bMainLeak: true }), 30000));
  assert.deepEqual([d.b.electric.fluid, d.ptu.fluid, d.standby.gallons], [false, true, 3.6]);
  s = advance(fault(init(), { standbyLeak: true }), 40000);
  d = snapshot(s);
  assert.deepEqual([d.standby.gallons, d.lamps.standbyQty, d.b.psi], [0, true, 3000]);
  assert.ok(d.b.gallons < 8.2);
  assert.equal(d.b.quantity, 72); // Training scale at the B Fill & Balance connection.
  s = input(s, { bleed1: false, bleed2: false });
  assert.equal(snapshot(s).a.headPsi, 47.5);
  s = input(s, { groundAir: 50 });
  assert.equal(snapshot(s).b.headPsi, 50);
  s = dispatch(select(s, 'fill', 'B'), { type: 'fill', gallons: 0.25 });
  assert.ok(snapshot(s).standby.gallons > 0);
});

test('ATA29 B01 B02 B05 P03 P04 separate guards, standby command/actual, sustained K3 and power', () => {
  const initial = init();
  assert.equal(select(initial, 'fltA', 'STBY RUD'), initial);
  assert.equal(snapshot(select(initial, 'guardA', true)).standby.request, false);
  const s = manual(initial);
  assert.deepEqual([snapshot(s).standby.rudderActual, snapshot(s).lamps.fltALow, snapshot(s).standby.leActual], [true, false, false]);
  const stuck = snapshot(fault(s, { rudderValve: 'CLOSED' }));
  assert.deepEqual([stuck.standby.rudderCommand, stuck.standby.rudderActual, stuck.lamps.fltALow], [true, false, true]);
  const withoutAC = snapshot(input(s, { ac2: false }));
  assert.deepEqual([withoutAC.standby.request, withoutAC.standby.rudderCommand, withoutAC.standby.rotation, withoutAC.lamps.standbyLow], [true, true, false, true]);
  let a = arm(initial);
  assert.deepEqual([snapshot(a).standby.rotation, snapshot(a).standby.leActual], [true, false]);
  a = select(a, 'position', 'DOWN');
  assert.equal(snapshot(a).standby.teMotion, 'DOWN');
  a = advance(select(a, 'position', 'OFF'), 1000);
  assert.ok(a.memory.flap > 0 && a.memory.k3 && snapshot(a).standby.teMotion === 'OFF');
  a = advance(select(a, 'position', 'UP'), 400);
  const flap = a.memory.flap;
  a = advance(select(a, 'alt', false), 100);
  assert.deepEqual([a.memory.flap, a.memory.k3, snapshot(a).standby.psi], [flap, false, 0]);
  a = select(arm(s), 'alt', false);
  assert.equal(snapshot(a).standby.request, true);
});

test('ATA29 B03 B04 normal automatic and FFM continuously timed without accepting invalid samples', () => {
  const s = input(init(), { teUp: false, wheel: 59, branchAPsi: 1200, groundSpeed: 100 });
  assert.equal(snapshot(s).automatic, false);
  assert.equal(snapshot(input(s, { wheel: 61 })).automatic, true);
  assert.equal(snapshot(input(s, { air: true })).automatic, true);
  assert.equal(snapshot(input(s, { wheel: 61, teUp: true })).automatic, false);
  let f = input(init(), { ffmPsi: -3700 });
  f = advance(f, 4999);
  assert.equal(f.memory.ffmTrip, false);
  assert.equal(advance(input(f, { ffmValid: null }), 2000).memory.ffmTrip, false);
  assert.equal(advance(input(f, { ffmPsi: 0 }), 2000).memory.ffmMs, 0);
  f = advance(f, 2);
  assert.equal(snapshot(input(f, { ffmPsi: 0 })).standby.ffm, true);
  f = chain(f, ['guardA', true], ['guardB', true], ['fltA', 'OFF'], ['fltB', 'OFF']);
  assert.equal(snapshot(f).standby.ffm, false);
});

test('ATA29 B06 B07 B08 PTU timing, abort, hold and isolation across mechanical paths', () => {
  const fixture = input(init(), { air: true, teUp: false, eng2Psi: 2300 });
  let s = advance(fixture, 490);
  assert.equal(snapshot(s).ptu.actual, false);
  assert.equal(snapshot(advance(input(s, { eng2Psi: 2400 }), 10)).ptu.actual, false);
  s = advance(s, 10);
  assert.equal(snapshot(s).ptu.actual, true);
  assert.equal(snapshot(s).b.psi, 3000);
  assert.equal(snapshot(input(s, { eng2Psi: 2500 })).ptu.actual, true);
  assert.equal(snapshot(input(s, { air: false })).ptu.actual, false);
  assert.equal(snapshot(input(s, { teUp: true })).ptu.actual, false);
  assert.equal(snapshot(select(arm(s), 'position', 'DOWN')).ptu.actual, false);
  const noA = snapshot(input(s, { engine1: false, ac2: false }));
  assert.deepEqual([noA.ptu.command, noA.ptu.driven, noA.ptu.psi], [true, false, 0]);
  assert.equal(snapshot(qty(s, 'b', 0)).ptu.psi, 0);
  const only = snapshot(advance(input(fixture, { eng2Psi: 0, ac1: false }), 500));
  assert.deepEqual([only.ptu.fluidTransferGal, only.users.autoslats.psi, only.users.normalBrake.available, only.users.te.available], [0, 3000, false, false]);
  assert.equal(snapshot(advance(input(fixture, { ptuStartCb: false }), 1000)).ptu.command, true);
});

test('ATA29 B09–B12 C12 alternate gear and steering, differential shuttles and unknown conditions', () => {
  const flight = input(init(), { air: true, gear: 'UP', leftN2: 49 });
  assert.equal(snapshot(flight).altGear, true);
  assert.equal(snapshot(input(flight, { gear: 'OFF' })).gearRetractCommand, false);
  assert.equal(snapshot(input(flight, { leftN2: null })).altGear, null);
  assert.equal(snapshot(input(flight, { air: false, leftN2: null })).altGear, false);
  for (const values of [{ gear: 'DOWN' }, { leftN2: 51 }, { leftGearUp: true, rightGearUp: true }, { engine2: false, ac1: false }]) {
    assert.equal(snapshot(input(flight, values)).altGear, false);
  }
  let s = input(qty(init(), 'b', 22), { steering: 'ALT' });
  assert.equal(snapshot(s).altSteering, true);
  s = qty(s, 'b', 20);
  assert.equal(snapshot(s).altSteering, false);
  s = qty(s, 'b', 22);
  assert.equal(snapshot(s).altSteering, false);
  assert.equal(snapshot(input(input(s, { steering: 'NORM' }), { steering: 'ALT' })).altSteering, true);
  s = input(manual(init()), { eng1Psi: 2800 });
  assert.deepEqual([snapshot(s).users.leftTr.source, snapshot(s).users.rightTr.source], ['STANDBY', 'B']);
  assert.equal(snapshot(input(s, { eng1Psi: 3125 })).users.leftTr.source, 'STANDBY');
  assert.equal(snapshot(input(s, { eng1Psi: 3200 })).users.leftTr.source, 'A EDP');
  const failed = snapshot(input(manual(init()), { engine1: false, engine2: false, ac1: false }));
  assert.equal(failed.users.rudderStandby.available, true);
  assert.equal(failed.users.autopilotB.available, false);
  assert.equal(failed.users.ailerons.available, false); // STBY RUD isolates the A flight-control branch.
  assert.equal(failed.users.altBrake.available, true); // A EMDP still powers the A manifold.
});

test('ATA29 D05 P05 low-demand recovery, P7 reason-specific acknowledgement and isolated trip reset', () => {
  let s = input(init(), { engine1: false, aDemand: true });
  let d = snapshot(s);
  assert.deepEqual([d.lamps.elec2Low, d.lamps.fltALow, d.p7.hyd, d.p7.flt], [true, true, true, true]);
  s = input(s, { aDemand: false });
  d = snapshot(s);
  assert.deepEqual([d.lamps.elec2Low, d.lamps.fltALow], [false, false]);
  s = input(qty(s, 'standby', 48), { elec2FluidF: 225 });
  s = dispatch(s, { type: 'ack' });
  assert.deepEqual([snapshot(s).p7.master, snapshot(s).p7.hyd, snapshot(s).p7.flt], [false, false, false]);
  s = input(s, { elec2FluidF: 185 });
  assert.deepEqual([snapshot(s).p7.hyd, snapshot(s).p7.flt], [false, false]); // Acknowledged causes remain active at P5.
  s = input(s, { engine1: true });
  assert.deepEqual([snapshot(s).p7.hyd, snapshot(s).p7.flt], [false, false]);
  s = fault(s, { elec2Trip: true });
  s = dispatch(s, { type: 'clear-faults' });
  assert.equal(snapshot(s).a.electric.trip, true);
  assert.equal(snapshot(dispatch(s, { type: 'reset-gfd', id: 'elec2' })).a.electric.trip, false);
});

test('ATA29 C05–C07 storage snapshot, clock boundaries and isolated free/exercise checkpoints', () => {
  const data = store.initial();
  data.free.state = advance(input(init(), { air: true, teUp: false, eng2Psi: 2300 }), 250);
  data.free.paused = true;
  data.active = 'E2';
  data.exercise = store.checkpoint(advance(select(arm(init()), 'position', 'DOWN'), 345));
  const restored = store.decode(store.encode(data));
  assert.equal(restored.free.state.memory.ptuMs, 250);
  assert.equal(restored.free.paused, true);
  assert.equal(advance(restored.free.state, 250).memory.ptuLatched, true);
  assert.equal(advance(restored.free.state, 250 * 2 / 2).memory.ptuLatched, true);
  assert.deepEqual([restored.exercise.state.switches.position, restored.exercise.state.memory.k3, restored.exercise.state.simTimeMs], ['OFF', true, 345]);
  assert.ok(restored.exercise.state.memory.flap > 0);
  assert.throws(() => store.decode('{x'));
  assert.throws(() => store.decode(JSON.stringify({ ...data, schemaVersion: 2 })));
  assert.throws(() => store.decode(JSON.stringify({ ...data, free: { state: { revision: 0 } } })));
  assert.equal(store.decode(null).free.state.simTimeMs, 0);
});

test('ATA29 exercises E1–E7 first fixtures and all observation steps', () => {
  const steps = {
    E1: [s => fault(s, { eng1Loss: true })],
    E2: [arm, s => chain(s, ['position', 'DOWN'], ['position', 'OFF']), s => select(s, 'alt', false), manual],
    E3: [s => input(s, { wheel: 61 }), s => input(s, { wheel: 59 }), s => input(s, { air: true }),
      s => advance(input(s, { air: false, teUp: true, ffmPsi: 3700 }), 5000)],
    E4: [s => advance(input(s, { eng2Psi: 2300 }), 500), s => input(s, { eng2Psi: 2500 }), s => input(s, { teUp: true })],
    E5: [s => advance(fault(s, { aEdpLeak: true }), 25000), s => advance(fault(s, { aEdpLeak: false, bMainLeak: true }), 25000),
      s => advance(fault(s, { bMainLeak: false, standbyLeak: true }), 19000)],
    E6: [s => input(s, { ac2: false }), s => input(s, { ac2: true, elec2FluidF: 225, elec2MotorF: 235 }),
      s => input(s, { elec2FluidF: 185 }), s => input(s, { elec2MotorF: 185 })],
    E7: [s => input(s, { cartA: 3000 }), s => dispatch(select(s, 'fill', 'A'), { type: 'fill', gallons: 0.25 })]
  };
  for (const [id, exercise] of Object.entries(store.exercises)) {
    let s = exercise.start();
    for (const [index, operation] of steps[id].entries()) {
      assert.ok(!exercise.steps[index][1](s, snapshot(s)), id + ' starts incomplete ' + index);
      s = operation(s);
      assert.ok(exercise.steps[index][1](s, snapshot(s)), id + ' completes step ' + index);
    }
  }
});

test('ATA29 Standby Volume Fuses accumulate only for the affected leak path', () => {
  const standby = select(arm(init()), 'position', 'DOWN');
  assert.equal(advance(standby, 60000).memory.fuseVolumeIn3.le, 0);
  const leaking = advance(fault(standby, { leLineLeak: true }), 40000);
  assert.equal(snapshot(leaking).standby.leOpen, false);
  assert.equal(snapshot(leaking).standby.trOpen, true);
  assert.equal(snapshot(leaking).standby.leActual, true);
  assert.ok(leaking.memory.gallons.standby < 3.6);
  assert.equal(dispatch(leaking, { type: 'reset-fuses' }), leaking);
  assert.equal(snapshot(dispatch(fault(leaking, { leLineLeak: false }), { type: 'reset-fuses' })).standby.leOpen, true);
  assert.equal(snapshot(advance(fault(standby, { trLineLeak: true }), 32000)).standby.trOpen, false);
});
