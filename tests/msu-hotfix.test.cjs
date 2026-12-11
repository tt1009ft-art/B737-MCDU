const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const msu=require('../systems/adirs/msu'),hw=require('../systems/hardware');
const pos={lat:35,lon:139,heading:90,track:95,speed:0,alt:0,verticalSpeed:0};
function read(s,now,faults={}){return msu.read(s,{position:pos,now,hardware:hw.read({power:true,boot:false,faults,selector:'NORMAL',cdu:'cdu',ground:true}),faults,power:true});}
test('H01/H02 preserved original hash and exact original shapes in semantic runtime',()=>{
 const bytes=fs.readFileSync('assets/adirs/ADIRS_MSU_reference.svg'),manifest=require('../assets/adirs/ASSET_MANIFEST.json');
 assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),manifest.sourceAsset.sha256);
 const html=fs.readFileSync('index.html','utf8');
 const runtime=html.match(/<svg[^>]*id="msu-svg"[^>]*>[\s\S]*?<\/svg>/)[0];
 const geometry=s=>(s.match(/<(?:rect|circle|path|text|stop|linearGradient)\b[^>]*>/g)||[]).map(v=>v.replace(/\s*\/>$/,'/>'));
 assert.deepEqual(geometry(runtime),geometry(bytes.toString()));
 assert.match(runtime,/viewBox="0 0 360 248"/);
 for(const side of msu.sides){
  const labels=['align','on-dc','fault','dc-fail'];let previous=0;
  for(const k of labels){const i=html.indexOf('id="msu-lamp-'+side+'-'+k+'"');assert.ok(i>previous);previous=i;}
  assert.ok(html.includes('id="msu-labels-'+side+'"'));assert.ok(html.includes('id="msu-grip-'+side+'"'));
 }
});
test('H03-H07 independent detents, pull requirements, ATT latch and OFF shutdown',()=>{
 const s=msu.initial();read(s,0);
 assert.equal(msu.rotate(s.L,1,false,1),false);
 assert.equal(msu.rotate(s.L,1,true,1),true);
 assert.equal(s.R.selectedMode,'NAV');assert.equal(read(s,32001).L.actualIrMode,'ATT');
 assert.equal(msu.heading(s,123),true);
 assert.equal(msu.rotate(s.L,-2,false,32002),true);
 let u=read(s,32003);assert.equal(u.L.selectedMode,'ALIGN');assert.equal(u.L.actualIrMode,'ATT');assert.equal(u.L.manualHeadingDeg,123);
 assert.equal(msu.enter(s,pos,32003),true);assert.equal(s.L.enteredPosition,null);
 assert.equal(msu.rotate(s.L,-1,false,32004),false);
 assert.equal(msu.rotate(s.L,-1,true,32004),true);
 u=read(s,32004);assert.equal(u.L.actualIrMode,'SHUTDOWN');assert.equal(u.L.lamps.align,true);
 assert.equal(read(s,62004).L.actualIrMode,'OFF');assert.equal(s.L.attLatched,false);
 assert.equal(msu.rotate(s.L,1,false,62005),true);assert.equal(read(s,62005).L.actualIrMode,'POWER_CHECK');
});
test('H08/H09 independent caution push, dual GPS failure, common clock phase and fault validity',()=>{
 const s=msu.initial();let u=read(s,0);
 assert.equal(msu.outputs(s,u,{L:true,R:false}).gpsFailure,false);
 s.annunciatorPush=true;assert.equal(msu.outputs(s,u,{L:true,R:false}).gpsFailure,true);
 s.annunciatorPush=false;assert.equal(msu.outputs(s,u,{L:true,R:false}).gpsFailure,false);
 assert.equal(msu.outputs(s,u,{L:true,R:true}).gpsFailure,true);
 assert.deepEqual([0,499,500,999,1000].map(msu.lampPhase),[true,true,false,false,true]);
 u=read(s,1000,{adiruLowDcL:true,adiruIrR:true});
 assert.equal(u.L.lamps.dcFail,true);assert.equal(u.L.adrValid,true);assert.equal(u.R.lamps.fault,true);assert.ok(u.R.maintenanceCodes.includes('02'));
 assert.equal(msu.restore({...s,annunciatorPush:true}).annunciatorPush,false);
});
