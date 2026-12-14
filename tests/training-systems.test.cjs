const assert = require('node:assert/strict');
const { test } = require('node:test');
const slugs = ['electric-power','pneumatic-power','structure-general','air-conditioning','engine-air','engine','flight-control','interior'];
const load = id => import('../modules/' + id + '/model.mjs').then(x => x.model);
const flow = (model,state) => model.snapshot(state);
const set = (model, state, values) => assert.equal(model.apply(state, values), true);
const doIt = (model, state, id, pressed = true) => assert.equal(model.act(state, id, pressed), true);
const tick = (model, state, ms) => model.advance(state, ms);

test('eight standalone models expose distinct storage and valid presets for every lesson', async () => {
  const keys = new Set();
  let count = 0;
  for (const id of slugs) {
    const model = await load(id);
    assert.equal(model.id, id);
    keys.add(model.database?.name ?? model.key);
    for (const exercise of model.exercises) {
      const state = model.create(exercise.preset);
      assert.equal(model.validState(state), true, exercise.id);
      for (const [key, value] of Object.entries(exercise.preset)) assert.equal(state.fields[key], value, exercise.id+' '+key);
      tick(model, state, 30);
      const d = flow(model,state);
      for (const signal of model.meters) assert.equal(typeof d[signal.id], 'string', exercise.id+' '+signal.id);
      assert.equal(typeof exercise.check(state,d), 'boolean', exercise.id);
      count += 1;
    }
    for (const [index, target] of model.routes) {
      assert.ok(model.nodes[index]);
      assert.ok(model.nodes[target]);
    }
  }
  assert.equal(keys.size, 8);
  assert.equal(count, 102);
});

test('ATA24 E01–E06 GPU direct service, AC selection, RTL and AC/DC separation', async () => {
  const a = await load('electric-power');
  const s = a.create({gpu:true});
  assert.deepEqual(flow(a,s).bus,['','']);
  doIt(a,s,'groundService');
  assert.ok(flow(a,s).direct);
  assert.equal(flow(a,s).actual.EPC,false);
  doIt(a,s,'gpuOn');
  assert.deepEqual(flow(a,s).bus,['GPU','GPU']);
  set(a,s,{apuRpm:95,run1:true});
  doIt(a,s,'apu1On');
  assert.deepEqual(flow(a,s).bus,['APU','APU']);
  tick(a,s,19999); doIt(a,s,'gen1On');
  assert.equal(flow(a,s).actual.GCB1,false);
  tick(a,s,1); doIt(a,s,'gen1On');
  assert.deepEqual(flow(a,s).bus,['IDG1','APU']);
  assert.equal(flow(a,s).actual.APB,true);
  assert.equal(flow(a,s).actual.EPC,false);
  set(a,s,{approach:true,gs:true});
  assert.equal(flow(a,s).r9,false);
  const early=a.create({apuRpm:95,run1:true,run2:true});
  doIt(a,early,'apu1On');
  set(a,early,{air:true,apuRpm:0});
  assert.deepEqual(flow(a,early).bus,['IDG1','IDG2']);
});

test('ATA24 E07 E11–E17 K1/K2 timing, failure routing, protection, guarding and invalid input', async () => {
  const a=await load('electric-power'), s=a.create({bat:true,tru3V:18.1,run1:true,rtl1:true,idle1:true});
  tick(a,s,149);
  assert.notEqual(s.memory.k,'K2');
  tick(a,s,1); assert.equal(s.memory.k,'K2');
  set(a,s,{tru3V:18}); tick(a,s,200); assert.equal(s.memory.k,'K2');
  set(a,s,{tru3V:17.9}); tick(a,s,99); assert.equal(s.memory.k,'K2');tick(a,s,1);
  assert.equal(s.memory.k,'K1');
  doIt(a,s,'gen1On');
  set(a,s,{IDG1Diff:20});tick(a,s,69);assert.equal(s.memory.trip.IDG1,false);
  tick(a,s,1);assert.equal(s.memory.tripReason.IDG1,'dp');
  doIt(a,s,'disconnect1');assert.equal(s.memory.disconnected[0],false);
  set(a,s,{driveGuard1:true});doIt(a,s,'disconnect1');assert.equal(s.memory.disconnected[0],true);
  const q=a.create({gpu:true,GCB1Fault:'UNKNOWN'});
  doIt(a,q,'gpuOn');assert.equal(flow(a,q).actual.EPC,false);
  assert.match(q.memory.latest,/保留/);
  assert.equal(a.apply(q,{IDG1V:401,gpu:false}),false);
  assert.equal(q.fields.gpu,true);
});

test('ATA36 E36-01–E36-03 stages, Isolation switch versus actual, APU and Duct transmitters', async () => {
  const a=await load('pneumatic-power');
  const s=a.create({available1:true,bleed1:true,bleed2:true,high1:60,packL:'AUTO',packR:'AUTO'});
  let d=flow(a,s);
  assert.equal(d.sides[0].stage,'9th');assert.equal(d.iso,false);assert.equal(d.ducts[0],32);
  set(a,s,{low1:45,high1:120,packActualR:false});
  assert.equal(flow(a,s).sides[0].stage,'5th');
  assert.equal(flow(a,s).iso,false);
  set(a,s,{packR:'OFF',apuSource:true,apuBleed:true});
  assert.equal(flow(a,s).iso,true);
  assert.equal(flow(a,s).dual,true);
  set(a,s,{apuBleed:false,apuFault:'OPEN',txR:false});
  d=flow(a,s);
  assert.equal(d.dual,true);assert.equal(d.ductR,'—');assert.ok(d.ducts[1]>0);
});

test('ATA36 E36-04–06 exact bleed protection, DC retention and independent leakage/detection', async () => {
  const a=await load('pneumatic-power');
  const s=a.create({available1:true,bleed1:true,low1:45,isolation:'CLOSE',groundSupply:true});
  set(a,s,{outTemp1:490});assert.equal(s.memory.trip[0],false);
  set(a,s,{outTemp1:490.1});assert.equal(s.memory.trip[0],true);
  doIt(a,s,'reset');assert.equal(s.memory.trip[0],true);
  set(a,s,{outTemp1:480});doIt(a,s,'reset');assert.equal(flow(a,s).sides[0].bleed,true);
  set(a,s,{bleedDC1:false,bleed1:false});assert.equal(flow(a,s).sides[0].bleed,true);
  set(a,s,{available1:false});assert.equal(flow(a,s).sides[0].bleed,false);
  set(a,s,{leakR:true,detectorR:true,detectorAC:false});
  assert.deepEqual([flow(a,s).ducts[1],flow(a,s).wing[1]],[8.75,false]);
});

test('ATA21 E21-01–05 pack modes, trip latches and distinct three-zone control', async () => {
  const a=await load('air-conditioning');
  const s=a.create({duct1:42,duct2:42,pack1:'AUTO',pack2:'OFF',bleed1:true});
  assert.deepEqual(flow(a,s).flow,[75,0]);
  set(a,s,{pack1:'HIGH',apuBleed:true,apuRpm:94});assert.equal(flow(a,s).flow[0],105);
  set(a,s,{apuRpm:95});assert.equal(flow(a,s).flow[0],131);
  set(a,s,{compressor1:390});assert.equal(flow(a,s).flow[0],0);
  doIt(a,s,'reset');assert.equal(s.memory.pack[0],true);
  set(a,s,{compressor1:389.9});doIt(a,s,'reset');assert.equal(s.memory.pack[0],false);
  set(a,s,{CockpitSet:70,FwdSet:80,AftSet:81,AftDuct:190,pack2:'AUTO'});
  assert.deepEqual(flow(a,s).trim,[false,true,false]);
});

test('ATA21 E21-07–13 timed equipment alarms, CPC alternate, horn acknowledgement and relief', async () => {
  const a=await load('air-conditioning');
  const s=a.create({supplyNorm:false,adAlign1:true});
  tick(a,s,19999);assert.equal(flow(a,s).groundHorn,'消灯');
  tick(a,s,1);assert.equal(flow(a,s).groundHorn,'点灯');
  set(a,s,{supplySelect:'ALTN'});assert.equal(flow(a,s).groundHorn,'消灯');
  set(a,s,{n1a:60,n1b:60,n2a:89,n2b:89});tick(a,s,1499);assert.notEqual(s.memory.phase,'TAKEOFF');
  tick(a,s,1);assert.equal(s.memory.phase,'TAKEOFF');
  set(a,s,{cpc1:false});assert.equal(s.memory.active,2);assert.equal(flow(a,s).alternate,true);
  set(a,s,{cpc2:false});assert.equal(flow(a,s).flight,'----- / -----');
  set(a,s,{cabinAlt:10000,cargoDiff:1,diff:-1});assert.match(flow(a,s).warning,/HORN/);
  doIt(a,s,'horn');assert.equal(s.memory.warning,true);assert.match(flow(a,s).warning,/静音/);
  assert.match(flow(a,s).relief,/NEGATIVE OPEN.*RELEASE/);
  set(a,s,{cabinAlt:9999});assert.equal(s.memory.hornCut,false);
});

test('ATA75 selected engines, fixed HPTACC observation points, VSV and independent linkage feedback', async () => {
  const a=await load('engine-air');
  const s=a.create({running:true,servo:true,hpt:37,n2:95,n1:85,phase:'ACCEL',cn2:78});
  tick(a,s,2000);let d=flow(a,s);
  assert.equal(d.actual[0],37);assert.equal(d.actual[2],100);assert.equal(d.commands[4],null);
  set(a,s,{adiru:false,VBVFault:'LINK LOST',rapid:true});tick(a,s,2000);d=flow(a,s);
  assert.match(d.p0Display,/EEC P0 Sensor/);
  assert.equal(d.actuator[3],100);assert.equal(d.actual[3],0);
  set(a,s,{side:'2'});assert.equal(flow(a,s).actual[0],0);
  set(a,s,{side:'1',servo:false,hpt:100});tick(a,s,5000);
  assert.equal(flow(a,s).actual[0],37);
});

test('Engine E04–E10 starter, independent power, Wet/Hot, fuel filter and alternate qualification', async () => {
  const a=await load('engine');
  const s=a.create({e1start:'GRD',e1duct:true,e1airSource:'APU',e1n2:14.9});
  let d=flow(a,s);assert.equal(d.starter,true);assert.equal(d.a,'TRANSFER');
  set(a,s,{e1n2:15});assert.equal(flow(a,s).a,'ALTERNATOR');
  set(a,s,{e1n2:24.9,e1lever:'IDLE'});assert.equal(flow(a,s).fuel,true);assert.match(flow(a,s).starterDisplay,/参照 25%/);
  set(a,s,{e1n2:25});assert.equal(flow(a,s).fuel,true);
  set(a,s,{e1n2:55});assert.equal(flow(a,s).mode.startsWith('AUTO'),true);assert.equal(flow(a,s).startValve,false);
  set(a,s,{e1svSense:'OPEN'});assert.equal(flow(a,s).startAnn,'点滅');tick(a,s,10000);
  assert.equal(flow(a,s).startAnn,'点灯');assert.equal(flow(a,s).positions[1].n2,0);
  set(a,s,{e1pt:false,e1forward:55});tick(a,s,14999);assert.equal(flow(a,s).alts,'消灯');
  tick(a,s,1);assert.equal(flow(a,s).alts,'点灯');
  const wet=a.create({e1start:'GRD',e1duct:true,e1airSource:'GROUND',e1lever:'IDLE',e1n2:25,e1noRise:true});
  tick(a,wet,14999);assert.equal(flow(a,wet).startFault,'—');tick(a,wet,1);
  assert.equal(flow(a,wet).startFault,'WET START');assert.equal(flow(a,wet).fuel,false);
  set(a,s,{e1fuelDP:11.5});assert.equal(flow(a,s).filter,'点灯');
});

test('Engine E14–E19/E23 T/R boundaries, observed failure and pinned oil/alert timers', async () => {
  const a=await load('engine');
  const s=a.create({air:true,ra:10,e1reverse:true,e1hyd:true});
  assert.equal(flow(a,s).revRequest,false);
  set(a,s,{ra:9.9});tick(a,s,99);
  assert.deepEqual(flow(a,s).half,[0,0]);tick(a,s,1);assert.ok(flow(a,s).half[0]>0);
  set(a,s,{e1positionL:10,e1positionR:0});assert.equal(flow(a,s).reverse,'AMBER');
  set(a,s,{e1positionL:59.9,e1positionR:60});assert.equal(flow(a,s).interlock,false);
  set(a,s,{e1positionL:60});assert.equal(flow(a,s).interlock,true);
  set(a,s,{e1positionL:90,e1positionR:90});assert.equal(flow(a,s).reverse,'GREEN');
  set(a,s,{e1reverse:false,e1lockStuck:true});tick(a,s,10500);assert.equal(s.memory.engines[0].restow,true);
  const q=a.create({e1oilQty:18.8,e1noDispatch:true,gs:30});
  tick(a,q,29999);assert.equal(flow(a,q).control,'消灯');
  tick(a,q,1);assert.equal(flow(a,q).control,'点灯');
  set(a,q,{gs:80});assert.equal(flow(a,q).control,'消灯');
  tick(a,q,5000);assert.match(flow(a,q).oilAlert,/OIL QTY LO/);
});

test('Exterior E05–E13 mechanical latch, 53° threshold, lock discrepancy 1.5s and ground PSEU 30s', async () => {
  const a=await load('structure-general');
  const s=a.create({idle1:true,deu1:false,n21:50.1,tra1:53,tra2:54,door:'L FWD OVERWING',pawlFault:'UNLOCKED'});
  assert.equal(flow(a,s).cmd,false);
  set(a,s,{tra1:53.1,closedCount:2});assert.equal(flow(a,s).cmd,false);
  set(a,s,{closedCount:3});assert.equal(flow(a,s).cmd,true);
  tick(a,s,1499);assert.equal(flow(a,s).ow,'消灯');
  tick(a,s,1);assert.equal(flow(a,s).ow,'点灯');
  set(a,s,{tra1:52,tra2:52,pawlFault:'LOCKED'});
  tick(a,s,28499);assert.equal(s.memory.pseu,false);
  tick(a,s,1);assert.equal(s.memory.pseu,true);
  const q=a.create({sensor:'CLOSED'});
  doIt(a,q,'forward');assert.equal(q.memory.doors['L FWD ENTRY'].stage,1);assert.equal(flow(a,q).doorWarning,false);
  set(a,q,{sensor:'NORMAL'});assert.equal(flow(a,q).doorWarning,true);
});

test('Exterior E14–E18 simulated access timer, manual release and window load cases', async () => {
  const a=await load('structure-general');
  const s=a.create();
  assert.equal(flow(a,s).strike,true);
  doIt(a,s,'request');tick(a,s,29999);assert.equal(flow(a,s).unlk,'点滅');
  tick(a,s,1);assert.equal(flow(a,s).strike,false);
  tick(a,s,5000);assert.equal(flow(a,s).strike,true);
  doIt(a,s,'unlock');tick(a,s,44999);assert.equal(flow(a,s).strike,false);
  tick(a,s,1);assert.equal(flow(a,s).strike,true);doIt(a,s,'unlock',false);
  set(a,s,{panelDiff:.5,window:'NO. 3',paneLoss:true});
  assert.equal(s.memory.panel,true);
  assert.match(flow(a,s).material,/Inner Pane Fail-Safe/);
});

test('checkpoints preserve corrupt or conflicting local data and isolate reset', async () => {
  const {openSession}=await import('../modules/training-kit/session.mjs');
  const a=await load('structure-general');
  const data=new Map([['mcdu-v3','existing']]);
  const storage=()=>({getItem:key=>data.get(key)??null,setItem:(key,v)=>data.set(key,v)});
  const s=await openSession(a,storage), stale=await openSession(a,storage);
  set(a,s.state,{load:'ENGINE'});
  await s.save();await stale.save();
  assert.match(stale.status,/別画面/);
  assert.equal((await openSession(a,storage)).state.fields.load,'ENGINE');
  data.set(s.key,'corrupt');const corrupt=await openSession(a,storage);
  await corrupt.save();assert.equal(data.get(s.key),'corrupt');
  await corrupt.reset();
  assert.equal((await openSession(a,storage)).state.fields.load,'NONE');
  assert.equal(data.get('mcdu-v3'),'existing');
});
