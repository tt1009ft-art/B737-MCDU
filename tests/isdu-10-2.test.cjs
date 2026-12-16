const test=require('node:test'),assert=require('node:assert/strict');
const msu=require('../systems/adirs/msu'),isdu=require('../systems/adirs/isdu'),hw=require('../systems/hardware');
const pos={lat:35,lon:139,heading:90,track:95,speed:0,alt:0,verticalSpeed:0};
function harness(){const s=msu.initial(),i=isdu.initial();let now=0,power=true,faults={};const read=()=>msu.read(s,{position:pos,now,hardware:hw.read({power,boot:false,faults,selector:'NORMAL',cdu:'cdu',ground:true}),faults,power});
 const snapshot=()=>{const units=read(),outputs=msu.outputs(s,units);return {units,outputs}};
 const view=()=>{const {units,outputs}=snapshot();return isdu.read(i,units,outputs)};
 const handlers={field:(field,value)=>msu.commandPositionField(s,field,value,now),heading:v=>msu.heading(s,v,'ISDU_KEYBOARD',now),test:v=>msu.testDiscrete(s,v,now)};
 return {s,i,read,view,change:(k,v)=>isdu.change(i,k,v,handlers,view().powered),key:k=>isdu.key(i,k,handlers,view()),time:t=>{now=t;return read()},power:v=>{power=v;const v1=view();isdu.synchronize(i,v1.powered,handlers);return view()},fault:f=>{faults=f;return read()},handlers};
}
const input=(h,keys)=>{for(const k of keys)h.key(k);};
test('I01-I04 I07-I08 exact coordinate slots, independent commands and SYS DSPL only changes view',()=>{
 for(const order of [['latitude','longitude'],['longitude','latitude']]){
  const h=harness();h.time(0);h.change('side','R');h.change('mode','HDG/STS');
  const inputs={latitude:['2',...'35000'],longitude:['6',...'139000']};
  input(h,inputs[order[0]]);
  assert.equal(h.s.commandHistory.length,0);assert.equal(h.view().ent,true);
  h.key('ENT');assert.equal(h.s.commandHistory.length,1);
  const event=h.s.commandHistory[0];assert.deepEqual(event.sentTo,['L','R']);
  for(const side of msu.sides){assert.equal(event.results[side].accepted,true);assert.equal(event.results[side].complete,false);assert.equal(h.s[side].enteredPosition,null);}
  assert.equal(h.view().ent,false);assert.equal(h.view().left,'-----');
  input(h,[...inputs[order[1]],'ENT']);assert.equal(h.s.commandHistory.length,2);
  for(const side of msu.sides){assert.deepEqual(h.s[side].enteredPosition,{lat:35,lon:139});assert.equal(h.s[side].enteredFields.latitude.sourceSide,side);}
  h.change('mode','PPOS');assert.equal(h.view().left,'N35000');assert.equal(h.view().right,'E139000');
  assert.equal(h.s.L.selectedMode,'NAV');assert.equal(h.s.R.selectedMode,'NAV');
 }
 assert.equal(isdu.compact(47+32.4/60,true),'N47324');assert.equal(isdu.compact(-(122+12.3/60),false),'W122123');
});
test('I05-I06 TEST command, invalid input, overflow, clear and no position transmission',()=>{
 const h=harness();h.time(0);input(h,['2',...'90600','ENT']);assert.equal(h.view().clr,true);assert.equal(h.s.commandHistory.length,0);h.key('CLR');
 input(h,['6',...'181000','ENT']);assert.equal(h.view().clr,true);h.key('CLR');
 input(h,['2',...'350001']);assert.equal(h.view().clr,true);h.key('CLR');
 input(h,['2','3']);h.change('mode','TEST');
 assert.equal(h.i.entry,'');assert.equal(h.view().left,'888888');assert.equal(h.view().right,'8888888');assert.equal(h.view().testPreview,true);
 assert.deepEqual(h.s.commandHistory.at(-1).sentTo,['L','R']);assert.equal(h.s.commandHistory.at(-1).type,'TEST_DISCRETE');
 assert.equal(h.s.L.isduTestRequested,true);assert.equal(h.s.R.isduTestRequested,true);
 input(h,['2',...'35000','ENT']);assert.equal(h.s.commandHistory.length,1);
 h.change('mode','PPOS');assert.equal(h.s.L.isduTestRequested,false);assert.equal(h.s.commandHistory.at(-1).value,false);
 assert.equal(isdu.coordinate('N','90000'),90);assert.equal(isdu.coordinate('W','180000'),-180);assert.equal(isdu.coordinate('N','35599'),35+59.9/60);
});
test('I07-I10 per-side acceptance and no mixed partial after power loss, 17 min clamp',()=>{
 const h=harness();h.time(0);h.i.side='R';h.fault({adiruIrR:true});input(h,['2',...'35000','ENT']);
 assert.equal(h.s.commandHistory.at(-1).results.L.accepted,true);assert.equal(h.s.commandHistory.at(-1).results.R.accepted,false);assert.equal(h.s.L.enteredPosition,null);
 h.power(false);assert.equal(h.view().powered,false);assert.equal(h.view().left,'');assert.equal(h.key('ENT'),false);
 h.fault({});h.power(true);input(h,['6',...'139000','ENT']);assert.equal(h.s.L.enteredPosition,null);assert.equal(h.s.R.enteredPosition,null);
 const s=isdu.initial(),units={L:{powerSource:'AC',irOutputs:{},maintenanceCodes:[],alignmentRequiredSeconds:1020},R:{}};
 for(const m of [17,16,15,14,0]){units.L.alignmentRemainingSeconds=m*60;assert.equal(isdu.read(s,units,{isduPowered:true}).right,String(Math.min(15,m)).padStart(2,'0'));}
 assert.equal(isdu.restore({latitude:35,longitude:139}).latitude,undefined);
});
test('I11-I13 status code 02 and independent CLR history, ATT heading after physical selector change',()=>{
 const h=harness();h.time(0);h.fault({adiruIrL:true,adiruAdrL:true});
 assert.deepEqual(h.read().L.maintenanceCodes,['02','20']);assert.equal(h.view().right,'02');
 const count=h.s.L.faultMemory.length;h.key('CLR');assert.equal(h.view().right,'20');assert.equal(h.s.L.faultMemory.length,count);
 h.fault({});msu.rotate(h.s.L,1,true,0);h.time(32000);msu.rotate(h.s.L,-1,false,32000);h.time(32001);
 h.change('side','R');input(h,['5',...'123','ENT']);
 assert.equal(h.s.L.actualIrMode,'ATT');assert.equal(h.s.L.manualHeadingDeg,123);assert.equal(h.s.R.manualHeadingDeg,null);
 assert.equal(h.s.commandHistory.at(-1).results.L.accepted,true);assert.equal(h.s.commandHistory.at(-1).results.R.accepted,false);
 assert.equal(h.s.L.selectedMode,'NAV');assert.match(isdu.codeCatalog['26'],/NOT USED/);assert.match(isdu.codeCatalog['36'],/NOT USED/);
});
test('I14-I15 selected data validity independently of feed, retained edit on side change, BRT config only',()=>{
 const h=harness();h.time(0);input(h,['2','3']);h.change('side','R');assert.equal(h.i.entry,'N3');
 h.change('brightness',30);assert.equal(h.i.brightness,30);assert.equal(h.s.R.selectedMode,'NAV');
 h.power(false);assert.equal(h.i.entry,'');assert.equal(h.view().left,'');assert.equal(h.view().ent,false);
 const i=isdu.initial();i.mode='TK/GS';const units={L:{powerSource:'NONE',irOutputs:{trackAngle:90,groundSpeed:60}},R:{powerSource:'AC',irValid:true,trackValid:true,irOutputs:{trackAngle:75,groundSpeed:20}}};
 assert.equal(isdu.read(i,units,{isduPowered:true}).left,'-----');i.side='R';assert.equal(isdu.read(i,units,{isduPowered:true}).left,'075');
 assert.equal(isdu.read(i,units,{isduPowered:true}).right,'020');
});
