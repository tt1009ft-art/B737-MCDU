const assert = require('node:assert/strict');
const test = require('node:test');
const moduleReady = import('../modules/flight-control/model.mjs').then(module => module.model);

test('ATA27 A06: aileron trim requires both switches and does not add spoiler demand', async () => {
  const model=await moduleReady;
  const s=model.create({aileron:30});
  model.advance(s,1000);
  const rightSpoiler=s.memory.flightSpoilers[9];
  assert.ok(rightSpoiler>0);
  assert.equal(s.memory.flightSpoilers[2],0);
  model.apply(s,{aileron:-30});
  model.advance(s,1000);
  assert.ok(s.memory.flightSpoilers[2]>0);
  assert.equal(s.memory.flightSpoilers[9],0);
  model.apply(s,{aileron:0});
  model.act(s,'ailTrimRightA');
  model.advance(s,1000);
  assert.equal(s.derived.primaryState.wheelBackdrive,0);
  model.act(s,'ailTrimRightB');
  model.advance(s,1000);
  assert.ok(s.derived.primaryState.wheelBackdrive>0);
  assert.ok(s.memory.actual[0]>0);
  assert.equal(s.derived.primaryState.rollSpoiler,0);
});

test('ATA27 E01–E03 require a correct observation and its source', async () => {
  const model=await moduleReady;
  function exercise(id) {
    const ex=model.exercises.find(item=>item.id===id);
    const state=model.create(ex.preset);
    ex.setup?.(state);
    return {state,check:()=>ex.check(state)};
  }
  const map=exercise('E01');
  assert.equal(map.state.memory.structureQuiz,true);
  map.state.memory.surfaceQuiz=['2','4','9','11','1','6','7','3'];
  assert.equal(map.check(),false);
  map.state.memory.surfaceQuiz[7]='12';
  assert.equal(map.check(),true);

  const warning=exercise('E02');
  model.apply(warning.state,{groundPressure:750,warningBasis:'SURFACE ANGLE'});
  assert.equal(warning.state.derived.speed.extended,true);
  assert.equal(warning.state.memory.groundAngle,0);
  assert.equal(warning.check(),false);
  model.apply(warning.state,{warningBasis:'PRESSURE SWITCH'});
  assert.equal(warning.check(),true);

  const flap=exercise('E03');
  model.apply(flap.state,{skewDelta:28.1});
  assert.equal(Math.abs(flap.state.derived.high.te.indicatedLeft-flap.state.derived.high.te.left),15);
  assert.equal(flap.check(),false);
  model.apply(flap.state,{skewDelta:13,teResolverDelta:9,flapBasis:'SKEW BIAS / ASYMMETRY TX'});
  assert.equal(flap.state.derived.high.te.indicatedLeft,flap.state.derived.high.te.left);
  assert.equal(flap.check(),true);
});

test('ATA27 A07: pressure hysteresis switches to the actual standby valve in STBY RUD', async () => {
  const model = await moduleReady;
  const s = model.create();
  for (const [hydA, expected] of [[1301,false],[1300,true],[1500,true],[1599,true],[1600,false]]) {
    model.apply(s,{hydA});
    assert.equal(s.derived.lamps.lowA,expected);
  }
  model.apply(s,{fltA:'STBY RUD',fltB:'OFF',standby:3000});
  assert.equal(s.derived.lamps.lowA,true);
  assert.equal(s.derived.h.rudderRequest,true);
  assert.equal(s.derived.h.standbyRudder,false);
  model.apply(s,{standbyValve:true});
  assert.equal(s.derived.lamps.lowA,false);
  assert.equal(s.derived.h.standbyRudder,true);
});

test('ATA27 A08: separate Aileron, Flight Spoiler and manual reversion paths', async () => {
  const model = await moduleReady;
  const s=model.create({wheelJam:'CAPT',foWheel:11.9,aileron:60});
  assert.equal(s.derived.primaryState.rollSpoiler,0);
  model.apply(s,{foWheel:12});
  assert.equal(s.derived.primaryState.rollSpoiler,12);
  model.advance(s,1000);
  assert.equal(s.memory.actual[0],0);
  assert.ok(s.memory.flightSpoilers[8]>0);
  model.apply(s,{wheelJam:'F/O',hydA:0,hydB:0,elevator:40});
  model.advance(s,2000);
  assert.deepEqual(s.memory.actual,[60,40,0]);
  assert.equal(s.derived.primaryState.manualReversion,true);
  assert.ok(Object.values(s.memory.flightSpoilers).every(x=>x===0));
});

test('ATA27 A09/A10: landing equalities and four-wheel RTO respect separate ground interlock', async () => {
  const model = await moduleReady;
  const s = model.create({speedbrake:'ARMED',ra:10.1,wheel:60,ground:false});
  assert.equal(s.derived.speed.landing,false);
  model.apply(s,{ra:10,wheel:59.9,ground:true});
  model.advance(s,3999);
  assert.equal(s.derived.speed.landing,false);
  model.advance(s,1);
  assert.equal(s.derived.speed.landing,true);
  assert.equal(s.derived.speed.handle,'UP');

  const rto = model.create({rightMlg:false,reverse1:true,wheel1:60.1,wheel2:60.1,wheel3:60.1,wheel4:60});
  assert.equal(rto.derived.speed.rto,false);
  model.apply(rto,{wheel4:60.1});
  model.advance(rto,1000);
  assert.equal(rto.memory.speedActuator,true);
  assert.equal(rto.memory.groundAngle,0);
  model.apply(rto,{rightMlg:true});
  model.advance(rto,1200);
  assert.equal(rto.memory.groundAngle,60);
  model.apply(rto,{idle1:false});
  assert.equal(rto.memory.speedActuator,false);
});

test('ATA27 A11/A12/A25: separate pressure warning, actual surface, power, and three-second disagreement', async () => {
  const model = await moduleReady;
  const s=model.create({groundPressure:749,groundSpoilerJam:true});
  assert.equal(s.derived.lamps.extended,false);
  model.apply(s,{groundPressure:750});
  assert.equal(s.derived.lamps.extended,true);
  assert.equal(s.memory.groundAngle,0);
  model.apply(s,{lampPower:false});
  assert.equal(s.derived.lamps.extended,false);
  assert.equal(s.derived.speed.pressureObserved,750);

  const a=model.create({speedbrake:'ARMED',ground:false,s01131:true});
  model.advance(a,3000);
  assert.equal(a.derived.speed.reasons.timeout,false);
  model.advance(a,1);
  assert.equal(a.derived.speed.reasons.timeout,true);

  const b=model.create({speedbrake:'ARMED',ra:10,wheel:60,ground:false,lampPower:false});
  assert.equal(b.memory.speedActuator,true,'lamp power is not the actuator supply');
  assert.equal(b.derived.lamps.armed,false);
});

test('ATA27 A13: all five relief detents are hysteretic and 40 moves only one step', async () => {
  const model = await moduleReady;
  for(const [lever,target,engage,release] of [[40,30,163,158],[30,25,176,171],[25,15,191,186],[15,10,201,196],[10,5,211,206]]) {
    const s=model.create({te:lever*2.5,vcas:engage-.1});
    assert.equal(s.derived.high.te.target,lever);
    model.apply(s,{vcas:engage});
    assert.equal(s.derived.high.te.target,target);
    model.apply(s,{vcas:release+.1});
    assert.equal(s.derived.high.te.target,target);
    model.apply(s,{vcas:release});
    assert.equal(s.derived.high.te.target,lever);
  }
  const s=model.create({te:100,vcas:210});
  assert.equal(s.derived.high.te.target,30);
  assert.equal(s.derived.high.te.lever,40);
});

test('ATA27 A14/A15: distinguish TX, skew indication and the UCM speed split', async () => {
  const model = await moduleReady;
  const s=model.create({te:50,teResolverDelta:8.9,vcas:50});
  assert.equal(s.memory.asymmetry,false);
  model.apply(s,{teResolverDelta:9});
  assert.equal(s.derived.high.te.hydraulic,false);
  model.apply(s,{teResolverDelta:7.5});
  assert.equal(s.memory.asymmetry,true);
  model.apply(s,{teResolverDelta:7.49});
  assert.equal(s.memory.asymmetry,false);
  model.apply(s,{teResolverDelta:0,skewDelta:28});
  assert.equal(s.memory.skewLatched,false);
  model.apply(s,{skewDelta:28.1});
  assert.equal(s.derived.high.te.left,s.derived.high.te.right);
  assert.equal(Math.abs(s.derived.high.te.indicatedLeft-s.derived.high.te.indicatedRight),15);
  assert.equal(s.derived.high.te.hydraulic,false);
  model.apply(s,{skewDelta:13,fseuUcm:true,vcas:59.9});
  assert.equal(s.derived.high.te.takeoffUcm,true);
  assert.equal(s.derived.high.te.bypassUcm,false);
  model.apply(s,{vcas:60});
  assert.equal(s.derived.high.te.takeoffUcm,false);
  assert.equal(s.derived.high.te.bypassUcm,true);
  model.apply(s,{fseuUcm:false});
  model.act(s,'fseuRecycle');
  assert.equal(s.memory.teUcm,false);
});

test('ATA27 A16/A17: a short DOWN latches only LE, and Normal has three slat positions', async () => {
  const model=await moduleReady;
  const s=model.create({alt:true,hydB:0,standby:3000,leValve:true});
  assert.equal(s.memory.altLE,false);
  assert.equal(s.derived.h.pumpRequest,true);
  model.act(s,'down');model.advance(s,100);model.act(s,'down',false);
  const te=s.memory.te;
  model.advance(s,58000);
  assert.equal(s.memory.te,te);
  assert.equal(s.memory.leFlap,100);
  assert.equal(s.memory.slat,100);
  model.apply(s,{upDetent:true});model.advance(s,1000);
  assert.equal(s.memory.te,0);
  assert.equal(s.memory.slat,100);

  const n=model.create({te:62.5});
  model.advance(n,38000);
  assert.equal(n.memory.slat,50);
  model.apply(n,{te:75});
  model.advance(n,18000);
  assert.equal(n.memory.leFlap,100);
  assert.equal(n.memory.slat,100);
});

test('ATA27 A18/A19/A20: Cruise threshold, LE UCM, Autoslat and PTU keep distinct permissions', async () => {
  const model=await moduleReady;
  const cruise=model.create({ground:false,sys1Air:true,slatsRetracted:6});
  model.advance(cruise,5000);
  assert.equal(cruise.derived.high.le.cruiseClosed,false);
  model.apply(cruise,{slatsRetracted:7});
  model.advance(cruise,4999);
  assert.equal(cruise.derived.high.le.cruiseClosed,false);
  model.advance(cruise,1);
  assert.equal(cruise.derived.high.le.cruiseClosed,true);
  model.apply(cruise,{flapsMismatch:2,vcas:60});
  assert.equal(cruise.memory.leUcm,false);
  model.apply(cruise,{vcas:60.1});
  assert.equal(cruise.memory.leUcm,true);

  const t=model.create({ground:false,sys1Air:true,te:12.5,bEdp:3000,vcas:230,autoslatAoa:0,smyd1:false});
  model.advance(t,10000);
  assert.equal(t.derived.high.le.autoslat,false);
  model.apply(t,{vcas:229.9,bEdp:2350});
  assert.equal(t.derived.high.le.autoslat,true);
  assert.equal(t.memory.autoslatHoldMs,12000);
  model.advance(t,499);
  assert.equal(t.memory.ptu,false);
  model.advance(t,1);
  assert.equal(t.memory.ptu,true);
  model.apply(t,{bEdp:3000,hydB:0});
  assert.equal(t.derived.high.le.ptuSupply,true);
  assert.equal(t.derived.high.te.hydraulic,false);
  model.apply(t,{hydA:0});
  assert.equal(t.memory.ptu,true);
  assert.equal(t.derived.high.le.ptuSupply,false);
  model.apply(t,{smyd2:false});
  assert.equal(t.derived.lamps.autoSlatFail,true);
  model.apply(t,{ground:true,sys1Air:false});
  assert.equal(t.memory.ptu,false);
});

test('ATA27 A21–A23: Standby Yaw with WTRIS, differential threshold and alternate trim paths', async () => {
  const model=await moduleReady;
  const s=model.create({fltA:'STBY RUD',fltB:'OFF',standby:3000,standbyValve:true,mach:.299,aileron:100});
  model.advance(s,2000);
  assert.equal(s.derived.yawState.mode,'STANDBY');
  assert.equal(s.derived.yawState.wtris,2);
  model.apply(s,{mach:.4});
  assert.equal(s.derived.yawState.wtris,0);
  model.apply(s,{smyd2:false});
  assert.equal(s.derived.h.standbyRudder,true);
  model.advance(s,1999);
  assert.equal(s.derived.yawState.switchOn,true);
  model.advance(s,1);
  assert.equal(s.derived.yawState.switchOn,false);

  const n=model.create({ffmDelta:3600,trimA:'UP',trimB:'UP',elevator:-2});
  model.advance(n,4999);
  assert.equal(n.derived.h.rudderRequest,false);
  model.advance(n,1);
  assert.equal(n.derived.h.rudderRequest,true);
  assert.equal(n.memory.stab,4);
  model.apply(n,{override:true});
  model.advance(n,1000);
  assert.ok(n.memory.stab>4);
  model.apply(n,{mainCutout:'CUTOUT',handTrim:'DOWN'});
  assert.equal(n.derived.primaryState.trim.drive,'MANUAL');
});

test('ATA27 A24/A26: Shaker side and timeout, Feel delay, and FCC N1 threshold', async () => {
  const model=await moduleReady;
  const s=model.create({feelDiff:true});
  model.act(s,'shaker1');
  assert.deepEqual(s.derived.stallState.shaker,[true,false]);
  model.advance(s,19999);
  assert.deepEqual(s.derived.stallState.shaker,[true,false]);
  model.advance(s,1);
  assert.deepEqual(s.derived.stallState.shaker,[false,false]);
  model.act(s,'shaker1',false);
  assert.equal(model.exercises.find(exercise=>exercise.id==='A24').check(s),true);
  model.advance(s,9999);
  assert.equal(s.derived.lamps.feel,false);
  model.advance(s,1);
  assert.equal(s.derived.lamps.feel,true);
  model.apply(s,{sys1Air:true,ground:false,ra:100,nlgAir:true,vcas:110,stallAoa:1,efsAoa:1});
  assert.equal(s.derived.stallState.efsPressure,850);
  model.apply(s,{shakerPower1:false});
  assert.deepEqual(s.derived.stallState.shaker,[false,true]);

  const biased=model.create({sys1Air:true,ground:false,ra:100,vcas:110,stallAoa:-5,
    leAsymmetry:true,leAsymmetryBias:3,highThrust:true,highThrustBias:4,wingAntiIce:true,taiBias:5});
  model.advance(biased,4999);
  assert.equal(biased.derived.stallState.bias,4);
  assert.deepEqual(biased.derived.stallState.shaker,[false,false]);
  model.advance(biased,1);
  assert.equal(biased.derived.stallState.bias,5);
  assert.deepEqual(biased.derived.stallState.shaker,[true,true]);
  model.apply(biased,{wingAntiIce:false});
  assert.equal(biased.derived.stallState.taiLatched,true);
  model.apply(biased,{sys1Air:false,ground:true,vcas:0});
  assert.equal(biased.derived.stallState.taiLatched,false);

  const n=model.create({te:12.5,n1a:17.99,trim:'ELEC'});
  model.advance(n,6000);
  assert.equal(n.derived.primaryState.trim.fccShift,false);
  model.apply(n,{n1a:18});
  assert.equal(n.derived.primaryState.trim.fccShift,true);
  model.apply(n,{trim:'MANUAL'});
  assert.equal(n.derived.primaryState.trim.fccShift,false);
});
