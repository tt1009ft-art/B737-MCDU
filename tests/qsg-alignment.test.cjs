const assert = require('node:assert/strict');
const test = require('node:test');
const hydraulic = require('../modules/hydraulic-power/model.js');
const hydraulicSession = require('../modules/hydraulic-power/session.js');
const load = name => import(`../modules/${name}/model.mjs`).then(result=>result.model);
const hydIn = (state,values)=>hydraulic.dispatch(state,{type:'inputs',values});
const hydSwitch = (state,id,value)=>hydraulic.dispatch(state,{type:'switch',id,value});
const observe = (model,state)=>model.snapshot(state);

for(const [boundary,inclusive] of [['SG FIGURE',false],['SG TEXT',true]]) {
  test(`V12-01–03 ${boundary}: exact Wheel, FC, FFM and S855 boundaries`,()=>{
    const create=values=>hydIn(hydraulic.init(),{boundary,...values});
    assert.equal(hydraulic.snapshot(create({teUp:false,branchAPsi:1200,wheel:60})).automatic,inclusive);
    assert.equal(hydraulic.snapshot(create({air:true,teUp:false,branchAPsi:1300})).automatic,inclusive);
    let ffm=create({ffmPsi:-3600});
    ffm=hydraulic.advance(ffm,4999);
    assert.equal(ffm.memory.ffmTrip,false);
    ffm=hydraulic.advance(ffm,1);
    assert.equal(ffm.memory.ffmTrip,inclusive);
    assert.equal(hydraulic.advance(ffm,10).memory.ffmTrip,inclusive);
    const ptu=create({air:true,teUp:false,eng2Psi:2350});
    assert.equal(hydraulic.advance(ptu,490).memory.ptuLatched,false);
    assert.equal(hydraulic.advance(ptu,500).memory.ptuLatched,inclusive);
    assert.equal(hydraulic.advance(ptu,510).memory.ptuLatched,inclusive);
  });
}

test('V10-08 / V11-05–06: surviving PTU feed, cause-preserving P7 ACK and Recall',()=>{
  let s=hydIn(hydraulic.init(),{air:true,teUp:false,eng2Psi:2300,ptuStartCb:false});
  s=hydraulic.advance(s,500);
  let d=hydraulic.snapshot(s);
  assert.equal(d.ptu.actual,true);
  assert.equal(d.ptu.fluidTransferGal,0);
  assert.equal(hydraulic.snapshot(hydIn(s,{ptuHoldCb:false})).ptu.actual,false);
  s=hydIn(hydraulic.init(),{eng1Psi:1000});
  s=hydraulic.dispatch(s,{type:'ack'});
  d=hydraulic.snapshot(s);
  assert.deepEqual([d.lamps.eng1Low,d.p7.master,d.p7.hyd],[true,false,false]);
  assert.equal(hydraulic.snapshot(s,{recall:true}).p7.test,true);
  s=hydIn(s,{elec2FluidF:225});
  assert.equal(hydraulic.snapshot(s).p7.master,true);
  s=hydraulic.dispatch(s,{type:'recall'});
  assert.equal(hydraulic.snapshot(s).p7.hyd,true);
});

test('V08-05 / V12-04: guard closure restores the conventional position and legacy hydraulic data migrates',()=>{
  const original=hydraulicSession.initial();
  delete original.free.state.inputs.boundary;
  delete original.free.state.inputs.rfSource;
  let s=hydraulicSession.decode(JSON.stringify(original)).free.state;
  assert.equal(s.inputs.boundary,'SG FIGURE');
  s=hydSwitch(hydSwitch(s,'guardA',true),'fltA','STBY RUD');
  assert.equal(hydraulic.snapshot(s).standby.rudderCommand,true);
  s=hydSwitch(s,'guardA',false);
  assert.equal(s.switches.fltA,'ON');
  assert.equal(hydraulic.snapshot(s).standby.rudderCommand,false);
  s=hydIn(s,{engine1:false,engine2:false});
  s=hydraulic.dispatch(s,{type:'quantity',side:'a',percent:76});
  s=hydraulic.dispatch(s,{type:'quantity',side:'b',percent:80});
  s=hydSwitch(s,'sys',true);
  const sg=hydraulic.snapshot(s).sys;
  assert.deepEqual([sg.a.rf,sg.b.rf],[true,false]);
  const aom=hydraulic.snapshot(hydIn(s,{rfSource:'AOM'})).sys;
  assert.deepEqual([aom.a.rf,aom.b.rf],[false,false]);
});

test('ATA24 supplement: independent APU selections, DC/Sense loss, crossover and P13 override',async()=>{
  const model=await load('electric-power');
  const s=model.create({gpu:true,apuRpm:95,run1:true,run2:true});
  model.act(s,'groundService');assert.equal(observe(model,s).direct,true);
  model.act(s,'gpuOn');assert.equal(observe(model,s).direct,false);
  model.act(s,'apu1On');
  assert.deepEqual(observe(model,s).selection,['APU','']);
  assert.deepEqual(observe(model,s).bus,['APU','APU']);
  assert.equal(observe(model,s).source2,'点灯');
  model.act(s,'apu2On');model.act(s,'apu1Off');
  assert.deepEqual(observe(model,s).bus,['APU','APU']);
  assert.equal(observe(model,s).transfer1,'消灯');
  model.apply(s,{sense1:'LOST'});
  assert.equal(observe(model,s).transfer1,'点灯');
  model.apply(s,{lamp1:false});
  assert.equal(observe(model,s).transfer1,'消灯');
  model.apply(s,{air:true});model.apply(s,{apuRpm:0});
  assert.deepEqual(observe(model,s).bus,['IDG1','IDG2']);
  model.apply(s,{bat:false});
  assert.equal(observe(model,s).switchedHot,false);
  assert.equal(observe(model,s).acStandby,true);
});

test('ATA24 08: meter distinguishes zero APU voltage, frequency, current and the INT auxiliary selection',async()=>{
  const model=await load('electric-power');
  const s=model.create({apuStart:true,apuRpm:94,acMeter:'APU GEN',profile:'INT',dcMeter:'AUX BAT',auxBatV:25});
  assert.deepEqual(model.snapshot(s).meterWindows,{acHz:null,acAmp:null,acV:0,dcAmp:null,dcV:25});
  model.apply(s,{apuRpm:95,apuStart:false,APUAmp:110,APUHz:399,profile:'STANDARD'});
  assert.equal(s.fields.dcMeter,'BAT');
  assert.equal(model.snapshot(s).meterWindows.acAmp,110);
  assert.equal(model.snapshot(s).meterWindows.acHz,399);
  model.apply(s,{acMeter:'INV'});
  assert.equal(model.snapshot(s).meterWindows.acAmp,null);
});

test('T10-04–05: isolation switches vs actual, held OVHT TEST and independent fault',async()=>{
  const model=await load('pneumatic-power');
  const on={bleed1:true,bleed2:true,packL:'AUTO',packR:'AUTO'};
  for(let bits=0;bits<16;bits++) {
    const [b1,b2,p1,p2]=[1,2,4,8].map(bit=>Boolean(bits&bit));
    assert.equal(observe(model,model.create({bleed1:b1,bleed2:b2,packL:p1?'AUTO':'OFF',packR:p2?'AUTO':'OFF'})).iso,bits!==15);
  }
  const s=model.create(on);
  model.apply(s,{inlet1:220});
  assert.equal(observe(model,s).cmdIso,false);
  assert.equal(observe(model,s).sides[0].bleed,false);
  const prior=s.journal.length;
  model.act(s,'test');model.advance(s,4999);
  assert.equal(observe(model,s).wingL,'消灯');
  model.advance(s,1);
  assert.deepEqual([observe(model,s).wingL,observe(model,s).wingR],['点灯','点灯']);
  model.act(s,'test',false);
  assert.equal(s.journal.length,prior);
  assert.equal(observe(model,s).wingR,'消灯');
  assert.equal(observe(model,s).tripL,'点灯');
  model.apply(s,{apuBleed:true,apuSource:true,altitude:17500});
  assert.equal(observe(model,s).apu,true);
  assert.equal(observe(model,s).operatingLimit,false);
});

test('T09-04 and T11-01–03: Cabin switches independent and Engine Air validity / fail-safe',async()=>{
  const a=await load('air-conditioning');
  const c=a.create({s128:false,s1153:true,cabinAlt:10000});
  assert.match(a.snapshot(c).warning,/HORN/);
  a.act(c,'horn');assert.match(a.snapshot(c).warning,/静音/);
  a.apply(c,{cabinAlt:9999});a.apply(c,{cabinAlt:10000});assert.match(a.snapshot(c).warning,/HORN/);
  a.apply(c,{warnings:'JA306J–314J'});assert.equal(a.snapshot(c).warning,'静音');
  const e=await load('engine-air');
  const s=e.create({air:true,running:true,servo:true,hpt:37,t25:90,t25B:110});
  e.advance(s,299999);assert.match(e.snapshot(s).temperatures,/T12 .*100 °C/);
  e.advance(s,1);assert.match(e.snapshot(s).temperatures,/^ADIRU/);
  e.apply(s,{tatValid:false,t25B:null,hmuFault:true,HPTACCFault:'STUCK'});
  assert.match(e.snapshot(s).temperatures,/^T12 .*90 °C/);
  const d=e.snapshot(s);
  assert.equal(d.commands[0],0);
  assert.equal(d.actual[0],37);
  assert.match(e.meters.find(x=>x.id==='LPTACC').name,/RVDT/);
});

test('Engine V07/V08/V10/V11: SG and AOM retain independent cutout, idle, REV and oil thresholds',async()=>{
  const model=await load('engine');
  const sg=model.create({e1start:'GRD',e1n2:55});
  const aom=model.create({sourceProfile:'AOM',e1start:'GRD',e1n2:55});
  assert.equal(model.snapshot(sg).mode,'AUTO');
  assert.equal(model.snapshot(aom).mode,'GRD');
  model.apply(aom,{e1n2:56});assert.equal(model.snapshot(aom).mode,'AUTO');
  for(const s of [sg,aom])model.apply(s,{air:true,gear:true,alt:18999,e1positionL:60,e1positionR:60,e1oilP:13,e1oilRed:13});
  assert.equal(model.snapshot(sg).approach,false);
  assert.equal(model.snapshot(aom).approach,true);
  assert.equal(model.snapshot(sg).interlock,true);
  assert.equal(model.snapshot(aom).interlock,false);
  assert.equal(model.snapshot(sg).oilColor,'RED');
  assert.doesNotMatch(model.snapshot(sg).oilAlert,/LOW OIL/);
  assert.match(model.snapshot(aom).oilAlert,/LOW OIL/);
  model.apply(aom,{alt:19000,e1lever:'IDLE',e1startDone:true,e1n2:50});
  assert.equal(model.snapshot(aom).approach,false);
  assert.equal(model.snapshot(aom).engineFail,'消灯');
  model.apply(aom,{e1n2:49.9});assert.equal(model.snapshot(aom).engineFail,'点灯');
});

test('Exterior V01/V03/V04/V09–11: 11 independent lenses, power and physical movement',async()=>{
  const model=await load('structure-general');
  const s=model.create({door:'AFT CARGO',sensor:'OPEN'});
  const d=model.snapshot(s);
  assert.equal(Object.keys(d.doorLamps).length,11);
  assert.deepEqual(Object.entries(d.doorLamps).filter(([,lit])=>lit),[['AFT CARGO',true]]);
  model.act(s,'caution');
  assert.equal(model.snapshot(s).p7Doors,'消灯');
  assert.equal(model.snapshot(s).doorLamps['AFT CARGO'],true);
  model.apply(s,{access:false});assert.equal(model.snapshot(s).fail,'点灯');
  model.apply(s,{accessPower:false});assert.equal(model.snapshot(s).fail,'消灯');
  model.apply(s,{door:'L FWD ENTRY',sensor:'NORMAL',wind:40.1});
  model.act(s,'forward'); assert.equal(model.snapshot(s).selected.stage,0);
  model.apply(s,{wind:40});model.act(s,'forward');assert.equal(model.snapshot(s).selected.stage,1);
  model.apply(s,{door:'FO NO. 2',air:true});model.act(s,'trigger');model.act(s,'forward');assert.equal(model.snapshot(s).selected.stage,1);
});

test('Structure 11-04: window heating and overheating are independent of window movement and other panes',async()=>{
  const model=await load('structure-general');
  const s=model.create({heatLFwd:true,heatLSide:true,fixtureLSide:'SATISFIED',heatRSide:true,fixtureRSide:'OVERHEAT'});
  let heat=model.snapshot(s).windowHeat;
  assert.equal(heat.LFwd.onLamp,true);
  assert.equal(heat.LSide.reason,'SATISFIED');
  assert.equal(heat.RSide.overheatLamp,true);
  assert.equal(heat.RForward.onLamp,false);
  model.apply(s,{defog:false,lampPower:false});
  heat=model.snapshot(s).windowHeat;
  assert.equal(heat.LFwd.reason,'POWER INTERRUPTED');
  assert.equal(heat.LFwd.overheat,true);
  assert.equal(heat.LFwd.overheatLamp,false);
});

test('QSG Flight Control F27-01–04: alternate actuation, no LE retract, and automatic speedbrake',async()=>{
  const model=await load('flight-control');
  const s=model.create({alt:true,hydB:0,standby:3000,leValve:true,skew:true});
  const exercise=model.exercises.find(item=>item.id==='F27-03');
  model.advance(s,32000);
  assert.equal(s.memory.le,0, 'ARM alone commands the pump; DOWN starts the LE relay');
  assert.equal(exercise.check(s),false);
  model.act(s,'down');model.advance(s,35000);model.act(s,'down',false);
  assert.equal(s.memory.le,100);
  assert.ok(s.memory.te>0);
  model.act(s,'up');model.advance(s,35000);model.act(s,'up',false);
  assert.equal(s.memory.te,0);assert.equal(s.memory.le,100);
  assert.equal(s.memory.slat,100);
  assert.equal(exercise.check(s),true);
  model.apply(s,{speedbrake:'ARMED',ra:10,ground:false,wheel:59});model.advance(s,20);
  assert.equal(s.memory.autoSpeedbrake,false);
  model.apply(s,{wheel:60});model.advance(s,20);
  assert.equal(s.memory.autoSpeedbrake,true);
  model.apply(s,{idle2:false});assert.equal(s.memory.autoSpeedbrake,false);
});

test('QSG Cabin I25/I33/I35: ground override, battery independence and selective deployment',async()=>{
  const model=await load('interior');
  const s=model.create({gearDown:false,loadShed:true,emergency:'ARM',busVoltage:12.1});
  assert.equal(model.snapshot(s).actual,false);
  assert.equal(model.snapshot(s).galley,false);
  assert.equal(model.snapshot(s).fasten,false);
  model.apply(s,{busVoltage:12,oxygenRelay:true});
  assert.equal(model.snapshot(s).actual,true);assert.equal(model.snapshot(s).fasten,true);
  model.apply(s,{emergency:'OFF',attendant:'ON'});assert.equal(model.snapshot(s).actual,true);
  model.apply(s,{emergencyBattery:false});assert.equal(model.snapshot(s).actual,false);
  model.act(s,'generatorStart');assert.equal(model.snapshot(s).generator,false);
  model.act(s,'maskDeploy');model.act(s,'generatorStart');assert.equal(model.snapshot(s).generator,true);
});

test('Q-13: v1 checkpoints restore new controls without overwriting old or invalid input',async()=>{
  const {openSession}=await import('../modules/training-kit/session.mjs');
  const model=await load('structure-general');
  const state=model.create({door:'AFT CARGO',wind:13});
  for(const key of Object.keys(model.legacyDefaults.fields))delete state.fields[key];
  for(const key of Object.keys(model.legacyDefaults.memory))delete state.memory[key];
  const saved={schemaVersion:1,contentVersion:1,free:state,scenario:null,exercise:null,completed:[],tab:'panel',node:0};
  let current=JSON.stringify(saved);
  const storage=()=>({getItem:()=>current,setItem:(_,text)=>{current=text;}});
  const restored=await openSession(model,storage);
  assert.equal(restored.state.fields.door,'AFT CARGO');assert.equal(restored.state.fields.shape,'737-800W');
  assert.equal(restored.state.fields.wind,0);
  await restored.save();assert.equal(JSON.parse(current).contentVersion,2);
  saved.free.fields.wind='invalid';current=JSON.stringify(saved);
  const invalid=await openSession(model,storage);
  await invalid.save();assert.equal(JSON.parse(current).free.fields.wind,'invalid');
});

test('T08-03: standby pack mixer selects the larger valid request without inventing a source',async()=>{
  const model=await load('air-conditioning');
  const s=model.create({standby1:true,pack1:'AUTO',duct1:42,condenser1:75,antiIce1:42});
  assert.deepEqual(model.snapshot(s).mixValve[0],{request:75,cause:'CONDENSER ΔP'});
  model.apply(s,{condenser1:42});
  assert.deepEqual(model.snapshot(s).mixValve[0],{request:42,cause:'両要求'});
  model.apply(s,{condenser1:null});
  assert.deepEqual(model.snapshot(s).mixValve[0],{request:null,cause:'不明'});
  model.apply(s,{duct1:0});
  assert.deepEqual(model.snapshot(s).mixValve[0],{request:0,cause:'供給なし'});
});

test('Engine V14: EAU Faults requires more than one second and Reset requires more than two',async()=>{
  const model=await load('engine');
  const s=model.create();
  s.memory.eau[0].latched=['STOW'];
  model.act(s,'e1eauFaults');model.advance(s,1000);
  assert.equal(model.snapshot(s).eauDisplay,'—');
  model.advance(s,1);model.act(s,'e1eauFaults',false);
  assert.equal(model.snapshot(s).eauDisplay,'STOW');
  model.act(s,'e1eauReset');model.advance(s,2000);model.act(s,'e1eauReset',false);
  assert.equal(model.snapshot(s).eauDisplay,'STOW');
  model.act(s,'e1eauReset');model.advance(s,2001);model.act(s,'e1eauReset',false);
  assert.match(model.snapshot(s).eauDisplay,/NO RECORDED FAULT.*30000 ms/);
  model.advance(s,30000);
  assert.equal(model.snapshot(s).eauDisplay,'NO RECORDED FAULT');
});
