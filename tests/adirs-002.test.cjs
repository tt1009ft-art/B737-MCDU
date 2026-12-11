const test=require('node:test'),assert=require('node:assert/strict');
const msu=require('../systems/adirs/msu'),isdu=require('../systems/adirs/isdu'),hw=require('../systems/hardware'),nav=require('../navigation');
const pos={lat:35,lon:139,heading:90,track:95,speed:0,alt:0,verticalSpeed:0};
const read=(s,now,faults={},position=pos,power=true,onGround=true)=>msu.read(s,{position,now,hardware:hw.read({power,boot:false,faults,selector:'NORMAL',cdu:'cdu',ground:onGround}),faults,power,onGround});
const ready=5000+msu.duration(pos.lat)*1000;
function align(s){read(s,0);msu.enter(s,pos,0);return read(s,ready);}
test('ADIRS-002 independent AC feeds, right 300s cutoff, left indefinite supply and exact 18V edge',()=>{
  const s=msu.initial();align(s);let u=read(s,ready+1,{busL:true,busR:true});
  assert.equal(u.L.powerSource,'DC');assert.equal(u.R.powerSource,'DC');
  u=read(s,ready+300000,{busL:true,busR:true});assert.equal(u.R.powerSource,'DC');
  u=read(s,ready+300001,{busL:true,busR:true});assert.equal(u.L.powerSource,'DC');assert.equal(u.R.powerSource,'NONE');assert.equal(u.R.positionValid,false);assert.equal(u.R.adrValid,false);
  assert.equal(msu.outputs(s,u).isduPowered,true);
  s.batteryVoltage=18;u=read(s,ready+999999,{busL:true,busR:true});assert.equal(u.L.powerSource,'DC');
  s.batteryVoltage=17.9;u=read(s,ready+1000000,{busL:true,busR:true});assert.equal(u.L.powerSource,'NONE');assert.equal(msu.outputs(s,u).isduPowered,false);
  u=read(s,ready+1000001,{});assert.equal(u.R.powerSource,'AC');assert.equal(u.R.dcOperationSeconds,0);assert.equal(u.R.actualIrMode,'POWER_CHECK');assert.equal(u.L.lamps.dcFail,true);
});
test('DC FAIL independent of IR/ADR validity, separate IR and ADR faults, downstream supplies',()=>{
  const s=msu.initial();let u=align(s);u=read(s,ready+100,{adiruLowDcL:true,adiruAdrR:true});
  assert.equal(u.L.positionValid,true);assert.equal(u.L.lamps.dcFail,true);assert.equal(u.R.irValid,true);assert.equal(u.R.adrValid,false);assert.equal(u.R.lamps.fault,false);
  u=read(s,ready+200,{adiruIrL:true});assert.equal(u.L.attitudeValid,false);assert.equal(u.L.adrValid,true);assert.equal(u.L.lamps.fault,true);
  const o=msu.outputs(s,u);assert.deepEqual(o.adm,{LPitot:13.5,LStatic:13.5,RPitot:13.5,RStatic:13.5});assert.deepEqual(o.isduFeeds,{L:28,R:28});
});
test('Horn tracks independent DC and cooling inputs, delay and ground gate',()=>{
  const s=msu.initial();read(s,0,{adiruAcL:true});read(s,19999,{adiruAcL:true,equipmentCooling:true});assert.equal(s.horn.active,false);
  read(s,20000,{adiruAcL:true});assert.equal(s.horn.active,true);read(s,20001,{equipmentCooling:true});assert.equal(s.horn.active,false);
  read(s,40001,{equipmentCooling:true});assert.equal(s.horn.active,true);read(s,40002,{equipmentCooling:true},pos,true,false);assert.equal(s.horn.active,false);
});
test('Selected ALIGN never auto NAV, fast realignment separate, interlocks and shutdown memory',()=>{
  const s=msu.initial();read(s,0);assert.equal(msu.rotate(s.L,-2,false,1),true);assert.equal(s.L.selectedMode,'ALIGN');assert.equal(msu.rotate(s.L,-1,false,2),false);
  msu.enter(s,pos,2,'CDU_REF_AIRPORT');let u=read(s,ready);assert.equal(u.L.actualIrMode,'ALIGN_COMPLETE');assert.equal(u.L.irValid,false);assert.equal(u.R.actualIrMode,'NAV');
  msu.rotate(s.L,1,false,ready);u=read(s,ready);assert.equal(u.L.irValid,true);
  msu.rotate(s.L,-1,false,ready+1,pos);msu.enter(s,pos,ready+1);u=read(s,ready+2);assert.equal(u.L.fastRealignment,true);assert.equal(u.L.alignmentRequiredSeconds,30);
  msu.rotate(s.L,1,false,ready+100);assert.equal(read(s,ready+30000).L.irValid,false);assert.equal(read(s,ready+30001).L.irValid,true);
  msu.rotate(s.L,-2,true,ready+30002,pos);u=read(s,ready+30002);assert.equal(u.L.actualIrMode,'SHUTDOWN');assert.equal(u.L.lamps.align,true);assert.equal(u.L.irValid,false);assert.ok(u.L.lastPosition);
  assert.equal(read(s,ready+60002).L.lamps.align,false);
});
test('Position source distribution, Code 04 confirms same point, never validates longitude from truth',()=>{
  const s=msu.initial();s.L.lastPosition={lat:35,lon:130};s.R.lastPosition={lat:35,lon:130};read(s,0);
  assert.equal(msu.enter(s,pos,0,'ISDU_KEYBOARD'),true);
  let u=read(s,5000);assert.deepEqual(u.L.maintenanceCodes,['04']);assert.equal(u.L.annunciators.align,'FLASH');assert.equal(u.R.positionSource,'ISDU_KEYBOARD');
  msu.enter(s,pos,5001,'ISDU_KEYBOARD');u=read(s,5001);assert.deepEqual(u.L.maintenanceCodes,[]);assert.equal(u.L.annunciators.align,'STEADY');
  u=read(s,ready);assert.equal(u.L.irValid,true);
  // Deliberately different longitude is not inferred by the latitude check.
  const q=msu.initial();read(q,0);msu.enter(q,{lat:35,lon:120},1);assert.equal(read(q,ready).L.position.lon,120);
});
test('Post-alignment mismatch separate from Code 04; Code 02 on repeated latitude; corrective entry and history',()=>{
  const s=msu.initial();read(s,0);msu.enter(s,{lat:40,lon:139},1);let u=read(s,ready);
  assert.equal(u.L.latitudeWarning,true);assert.equal(u.L.lamps.flash,true);assert.equal(u.L.maintenanceCodes.length,0);assert.equal(u.L.positionValid,false);
  msu.enter(s,{lat:40,lon:140},ready+1);u=read(s,ready+1);assert.ok(u.L.maintenanceCodes.includes('02'));assert.equal(u.L.lamps.fault,true);assert.equal(u.L.lamps.flash,false);
  msu.rotate(s.L,-1,false,ready+2);msu.enter(s,pos,ready+3);u=read(s,ready+3);assert.equal(u.L.actualIrMode,'ALIGN_COMPLETE');assert.equal(u.L.lamps.fault,false);
  assert.ok(u.L.faultMemory.some(r=>r.code==='02'&&!r.active));msu.rotate(s.L,1,false,ready+4);assert.equal(read(s,ready+4).L.positionValid,true);
});
test('Code 08 after full alignment; ATT 2/30-second phases and magnetic heading validity',()=>{
  const s=msu.initial();read(s,0);let u=read(s,ready);assert.deepEqual(u.L.maintenanceCodes,['08']);assert.equal(u.L.lamps.flash,true);
  msu.enter(s,pos,ready);assert.equal(read(s,ready).L.irValid,true);
  msu.rotate(s.L,1,true,ready);assert.equal(read(s,ready+1999).L.actualIrMode,'ATT_DELAY');assert.equal(read(s,ready+2000).L.actualIrMode,'ATT_ALIGN');
  u=read(s,ready+32000);assert.equal(u.L.actualIrMode,'ATT');assert.equal(u.L.attitudeValid,true);assert.equal(u.L.headingValid,false);assert.equal(u.L.trackValid,false);assert.deepEqual(u.L.maintenanceCodes,['09']);
  msu.heading(s,123);u=read(s,ready+32001);assert.equal(u.L.manualMagneticHeading,123);assert.equal(u.L.headingValid,true);assert.equal(u.L.positionValid,false);
});
test('Polar limits, 59.9 minute and endpoint checks, no short alignment, migration',()=>{
  assert.equal(msu.duration(0,'FAST'),300);assert.equal(msu.duration(60),600);assert.equal(msu.duration(70.2),600);assert.equal(msu.duration(70.2001),1020);assert.equal(msu.duration(78.25),null);
  assert.deepEqual(nav.readCoordinate('N9000.0E18000.0'),{lat:90,lon:180});assert.equal(nav.readCoordinate('N9000.1E18000.0'),null);assert.equal(nav.readCoordinate('N3559.91E13900.0'),null);
  const s=msu.restore(null,{fix:pos,now:123});assert.equal(read(s,123).L.irValid,true);
  assert.equal(msu.restore(s).L.anchor.lat,pos.lat);
});
test('ISDU input/ENT/CLR, TEST inhibit, independent display selection and 17 minute countdown',()=>{
  const state=isdu.initial(),out={isduPowered:true},units={L:{irOutputs:{},maintenanceCodes:[],alignmentRemainingSeconds:1020,alignmentRequiredSeconds:1020},R:{irOutputs:{},maintenanceCodes:['03','04']}};
  const fields=[];let heading=null;const handlers={field:(field,value)=>fields.push({field,value}),heading:h=>{heading=h;return true;}};
  const push=k=>isdu.key(state,k,handlers,isdu.read(state,units,out));
  assert.equal(isdu.read(state,units,out).right,'15');state.mode='TEST';assert.equal(push('2'),false);assert.equal(isdu.read(state,units,out).left,'888888');state.mode='PPOS';
  for(const k of ['2',...'35000'])push(k);assert.equal(isdu.read(state,units,out).ent,true);push('ENT');for(const k of ['6',...'139000'])push(k);push('ENT');assert.deepEqual(fields,[{field:'latitude',value:35},{field:'longitude',value:139}]);
  for(const k of ['2',...'90600','ENT'])push(k);assert.equal(isdu.read(state,units,out).clr,true);push('CLR');
  for(const k of ['5',...'123','ENT'])push(k);assert.equal(heading,123);
  state.mode='HDG/STS';state.side='R';assert.equal(isdu.read(state,units,out).right,'03');push('CLR');assert.equal(isdu.read(state,units,out).right,'04');
  assert.equal(isdu.read(state,units,{isduPowered:false}).right,'');
});
test('GPS dual-failure caution is separate, ACK/Recall does not erase root fault',()=>{
 const s=msu.initial();let u=align(s);assert.equal(msu.outputs(s,u,false).gpsFailure,false);let o=msu.outputs(s,u,true);assert.equal(o.masterCaution,true);s.cautionAcknowledged=true;o=msu.outputs(s,u,true);assert.equal(o.masterCaution,false);assert.equal(o.gpsFailure,true);assert.equal(o.irsAnnunciator,true);s.cautionAcknowledged=false;assert.equal(msu.outputs(s,u,true).masterCaution,true);
});
test('ADIRS BITE and FDAU root state do not falsely pass or mark invalid inputs valid',()=>{
  const bite=require('../systems/maintenance-bite'),rec=require('../systems/acms/recorder');
  const s=msu.initial();read(s,0);msu.enter(s,{lat:40,lon:139},0);read(s,ready);msu.enter(s,{lat:40,lon:139},ready+1);const units=read(s,ready+1);
  const state=bite.initial(),ctx={ground:true,adirs:units};
  bite.request(state,'ADIRS L','GROUND',ctx,0);bite.tick(state,ctx,2000,()=>false);assert.equal(state.session.status,'FAIL');
  const c={now:ready,powered:true,system:{snapshot:{position:pos,adirs:units},monitoring:{air:{}},performance:{}},db:{aircraftInputs:{},faults:{}}};
  const params=rec.parameters(rec.initial(),c);assert.equal(params['LAT-L'].value,null);assert.notEqual(params['LAT-L'].validity,'NORMAL');assert.equal(params['IRMODE-L'].value,'POSITION_RECHECK');
});

test('IR selector OFF is not a whole-ADIRU power or ADR failure',()=>{const s=msu.initial();read(s,0);msu.rotate(s.L,-2,true,1,pos);const u=read(s,31000);assert.equal(u.L.actualIrMode,'OFF');assert.equal(u.L.positionValid,false);assert.equal(u.L.adrValid,true);assert.equal(u.L.powerSource,'AC');assert.equal(msu.outputs(s,u).isduFeeds.L,28);});

test('Right continuous DC timing resets on interruption before cutoff, latched cutoff persists until AC',()=>{const s=msu.initial();read(s,0,{adiruAcR:true});read(s,200000,{adiruAcR:true,adiruDcR:true});let u=read(s,250000,{adiruAcR:true});assert.equal(u.R.dcOperationSeconds,0);u=read(s,549999,{adiruAcR:true});assert.equal(u.R.powerSource,'DC');u=read(s,550000,{adiruAcR:true});assert.equal(u.R.powerSource,'NONE');read(s,600000,{adiruAcR:true,adiruDcR:true});assert.equal(read(s,650000,{adiruAcR:true}).R.powerSource,'NONE');assert.equal(read(s,650001).R.powerSource,'AC');});
