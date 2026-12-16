import { defineModel, group, sel, num, sw, push, compare, and, not, or, timer, clamp, reading as r, changeToward, observation as o, exercise as e } from '../training-kit/model.mjs';

const modes=['OFF','AUTO','HIGH'];
const lamps=v=>v===null?'不明':v?'点灯':'消灯';
const pos=v=>v===null?'不明':v?'OPEN':'CLOSED';
const pressureAt=ft=>14.696*Math.pow(1-6.87535e-6*clamp(ft,-1000,60000),5.2561);
const altitudeFor=psi=>clamp((1-Math.pow(Math.max(.05,psi)/14.696,1/5.2561))/6.87535e-6,-1000,60000);
const cpctest=s=> {
  const f=s.fields,m=s.memory;
  return f.cabinRate!==null&&Math.abs(f.cabinRate)>2000 || (f.cabinAlt??m.altitude)>15800 || (f.diff??m.diff)>8.75 ||
    f.outflowFault || f.cpcPower===false;
};
const lowFan=(f,side)=>f.equipPower===true && f[side+'Thermal']===true && (f[side+'Select']==='ALTN'?f[side+'Backup']:f[side+'Norm'])===true;
const hotPack=(f,n)=>or(compare(f['compressor'+n],x=>x>=390),compare(f['turbine'+n],x=>x>=210),compare(f['discharge'+n],x=>x>=250));
const zones=['Cockpit','Fwd','Aft'];
const temperatureInputs={temperatureSource:'SG',s128:true,s1153:true,standby1:false,standby2:false,
  condenser1:null,condenser2:null,antiIce1:null,antiIce2:null};

function standbyValve(f, actual, n) {
  if (f['standby'+n]!==true) return {request:null,cause:'PRIMARY'};
  const condenser=f['condenser'+n],antiIce=f['antiIce'+n];
  if (actual===false) return {request:0,cause:'供給なし'};
  if (actual!==true||condenser===null||antiIce===null) return {request:null,cause:'不明'};
  return {request:Math.max(condenser,antiIce),cause:condenser===antiIce?'両要求':condenser>antiIce?'CONDENSER ΔP':'STANDBY ANTI-ICE'};
}
const stand=()=>({ pack:[false,false], zone:[false,false,false], warning:false,hornCut:false,fanAlert:[0,0],onDC:[0,0],
  takeoff:0,ground:0,phase:'GROUND', altitude:0,diff:0, outflow:100,active:1,alternate:false,offSched:false,
  field:0,cruise:false,wasAir:false,closeHold:0,heater:false,heatingTrip:false,overwingTrip:false,thermalFuse:false,
  trimTrip:false,blowout:false,recall:false,biteMode:'CURRENT',flightMs:0,flights:[],lastAlt:0 });
function read(s) {
  const f=s.fields,m=s.memory;
  const available=[1,2].map((n,i)=>and(f.packPower,compare(f['pack'+n],x=>x!=='OFF'),not(m.pack[i]),compare(f['duct'+n],x=>x>0)));
  const actual=available.map((v,i)=>f['fcsov'+(i+1)]==='OPEN'?true:f['fcsov'+(i+1)]==='CLOSED'?false:v);
  const flow=actual.map((value,i)=>{
    if(value===null) return null;
    if(!value||!(f['duct'+(i+1)]>0)) return 0;
    if(f.air===false&&f['pack'+(i+1)]==='HIGH'&&f.apuBleed===true&&f.apuRpm>=95) return 131;
    if(f['pack'+(i+1)]==='HIGH'||(f.bleed1===false&&f.bleed2===false)||
      (f.air===true&&f.flapUp===true&&actual[1-i]===false)) return 105;
    return 75;
  });
  const high=flow.map(x=>x!==null&&x>75);
  const recirc=[and(f.equipPower,f.recircL,!(f.air===false&&high.every(Boolean) || f.air===true&&high.some(Boolean))),
    and(f.equipPower,f.cabUtil,f.recircR,!(f.air===true&&high.every(Boolean)))];
  const demand=zones.map(z=>f[z+'Off']?null:clamp(75+(f[z+'Set']-f[z+'Actual'])*4,35,z==='Cockpit'?145:160));
  const valid=demand.filter(x=>x!==null);
  const eligibleMix=[f.mixSensor1,f.mixSensor2].filter(Number.isFinite);
  const mix=eligibleMix.length?Math.max(35,Math.min(...eligibleMix)):null;
  let packDemand=[valid.length?Math.min(...valid):75,valid.length?Math.min(...valid):75];
  const passengers=demand.slice(1).filter(x=>x!==null);
  const trimMode=f.cockpitFail===true?'UNBALANCED':f.trim===false||f.passFail===true?'UNBALANCED AVERAGE':'BALANCED';
  if(trimMode!=='BALANCED') packDemand=[
    demand[0]??75, passengers.length ? trimMode==='UNBALANCED'?Math.min(...passengers):passengers.reduce((a,b)=>a+b,0)/passengers.length:75];
  packDemand=packDemand.map(x=>clamp(x,35,145));
  const trim=zones.map((_,i)=>f.trim===true&&actual.some(x=>x===true)&&!m.zone[i]&&demand[i]!==null&&
    demand[i]>(trimMode==='BALANCED'?packDemand[0]:packDemand[i===0?0:1]));
  const fan=[lowFan(f,'supply'),lowFan(f,'exhaust')];
  const smoke=and(f.batSec2,f.air,or(...high),not(f.recircR));
  const pressurized=(f.diff??m.diff)>.15;
  const smokeOpen=smoke===true&&!f.aftFire&&(pressurized||f.fwdFire);
  const oev=f.air===false||smokeOpen||((f.equipHigh||high.some(Boolean)&&f.recircR) && !f.cpcClose && m.closeHold===0);
  const inhibit=smokeOpen||m.closeHold>0;
  const fanOff=[!fan[0]||smokeOpen,!fan[1]||(smokeOpen&&f.fwdFire)];
  const effectiveCab=f.cabinAlt??m.altitude;
  const effectiveDiff=f.diff??m.diff;
  const failed=[f.cpc1===false,f.cpc2===false];
  const automaticFail=f.cpcMode!=='MAN'&&(cpctest(s)||failed.some(Boolean));
  const bothFailed=failed.every(Boolean)||f.cpcPower===false;
  const alternate=f.cpcMode!=='MAN'&&!bothFailed&&(m.alternate||f.cpcMode==='ALTN');
  const lighting=f.lamps===true;
  const p7Air=lighting && (m.pack.some(Boolean)||m.zone.some(Boolean)||automaticFail||m.offSched||f.bleedTrip===true);
  const p7Overhead=lighting&&!inhibit&&fanOff.some(Boolean);
  const forcesClose=f.cpcMode!=='MAN'&&effectiveCab>=14500;
  return {available,actual,flow,high,recirc,demand,packDemand,mix,trim,trimMode,fan,fanOff,smokeOpen,oev,inhibit,
    effectiveCab,effectiveDiff,automaticFail,bothFailed,alternate,forcesClose,p7Air,p7Overhead,lighting};
}

const supply={duct1:42,duct2:42,pack1:'AUTO',pack2:'AUTO',bleed1:true,bleed2:true};
export const model=defineModel({
  database: { name:'training.ata21.v1', store:'sessions', record:'active' },
  id:'air-conditioning',key:'b737.training.ata21.v1',
  legacyDefaults:{fields:temperatureInputs},
  intro:'Packから客室へ供給される空気、機器冷却、Cabin Pressureの別々の経路を確認します。P5の教材面板と他ATAのローカル入力から正常、異常、代替制御を比較できます。',
  references:'ATA21/36/75 第1〜7冊のATA 21。SG 21 p.20–245。Modelは従来Ram AirとCabin Warningの教材プロファイル。SRADA、機番別Panel、正確なCPCスケジュール、OVHT/BITEの全コードや同時故障優先は未確認。',
  groups:[
    group('P5-10 · Packs / Recirculation',sel('pack1','L PACK','OFF',modes),sel('pack2','R PACK','OFF',modes),
      sw('recircL','L RECIRC FAN AUTO',true),sw('recircR','R RECIRC FAN AUTO',true),push('reset','TRIP RESET'),push('recall','MASTER CAUTION Recall',true)),
    group('P5-17 · Temperature Control',sw('trim','TRIM AIR',true),sel('tempSource','AIR TEMP','CONT CAB DUCT',
      ['CONT CAB DUCT','FWD DUCT','AFT DUCT','FWD CAB','AFT CAB','L PACK','R PACK']),
      num('mixSensor1','Mix Manifold Sensor 1 (°F)',75,-20,180),num('mixSensor2','Mix Manifold Sensor 2 (°F)',75,-20,180),
      ...zones.flatMap(z=>[sw(z+'Off',z+' Selector OFF'),num(z+'Set',z+' 選択 (°F)',75,65,85),
        num(z+'Actual',z+' 客室温度 (°F)',75,20,180),num(z+'Duct',z+' Supply Duct (°F)',75,20,250)])),
    group('P5-6 · Cabin Pressure',sel('cpcMode','CABIN PRESS MODE','AUTO',['AUTO','ALTN','MAN']),
      num('fltAlt','FLT ALT (ft)',35000,-1000,42000),num('landAlt','LAND ALT (ft)',0,-1000,14000),
      push('outClose','Outflow CLOSE',true),push('outOpen','Outflow OPEN',true),push('horn','ALT HORN CUTOUT')),
    group('Equipment Cooling / Foot・Windshield',sel('supplySelect','SUPPLY','NORM',['NORM','ALTN']),sel('exhaustSelect','EXHAUST','NORM',['NORM','ALTN']),
      sw('captFoot','CAPT Foot Air'),sw('foFoot','FO Foot Air'),sw('captWind','CAPT Windshield'),sw('foWind','FO Windshield')),
    group('ATA36 / ATA24 / Aircraft inputs',sw('air','PSEU Air'),sw('flapUp','TE Flaps Up',true),sw('bleed1','ENG 1 BLEED ON'),sw('bleed2','ENG 2 BLEED ON'),
      sw('apuBleed','APU BLEED ON'),num('apuRpm','APU rpm (%)',0,0,110),num('duct1','L Duct (psig)',0,0,80),num('duct2','R Duct (psig)',0,0,80),
      sw('packPower','Pack制御電源',true),sw('lamps','P5/P7 表示電源',true),sw('cabUtil','CAB/UTIL ON',true),
      sw('groundCart','地上Conditioned Air'),sw('bleedTrip','ATA36 BLEED TRIP'),num('alt','航空機高度 (ft)',0,-1000,45000),
      sel('phaseInput','垂直傾向','GROUND',['GROUND','CLIMB','LEVEL','DESCENT']),num('n1a','ENG 1 N1 (%)',0,0,115),num('n1b','ENG 2 N1 (%)',0,0,115),
      num('n2a','ENG 1 N2 (%)',0,0,115),num('n2b','ENG 2 N2 (%)',0,0,115)),
    group('Pack / Zone / Heating Faults',
      ...[1,2].flatMap(n=>[num('compressor'+n,'PACK '+n+' Compressor (°F)',150,-20,450),num('turbine'+n,'PACK '+n+' Turbine Inlet (°F)',90,-20,400),
        num('discharge'+n,'PACK '+n+' Discharge (°F)',70,-20,400),sel('fcsov'+n,'FCSOV '+n+' 固着','NORMAL',['NORMAL','OPEN','CLOSED']),
        sw('primary'+n,'PACK '+n+' Primary故障'),sw('backup'+n,'PACK '+n+' Standby故障'),sw('ramFault'+n,'Ram Door 閉塞 '+n)]),
      sw('cockpitFail','Flight Compartment Trim故障'),sw('passFail','Passenger Trim故障'),num('doorTemp','Door Heater (°F)',65,0,350),
      num('overwingTemp','Overwing Heater (°F)',65,0,350),num('liningTemp','Lining Trim (°F)',65,0,350),sw('muffler','Muffler Crack'),
      sw('satcom','E6 SATCOM Cooling Fan Fault'),push('ventReset','Vent / Fuse 訓練Reset')),
    group('Pack Standby · Temperature Control',...[1,2].flatMap(n=>[sw('standby'+n,`Pack ${n} Standby Control`),
      num('condenser'+n,'Condenser ΔP 側弁要求 (%)',null,0,100),num('antiIce'+n,'Standby Anti-Ice 弁要求 (%)',null,0,100)])),
    group('Equipment / Smoke / CPC Faults',sw('equipPower','115 V AC Fan給電',true),sw('equipHigh','Equipment High Flow要求'),
      sw('supplyNorm','SUPPLY NORM 正常',true),sw('exhaustNorm','EXHAUST NORM 正常',true),sw('supplyBackup','SUPPLY ALTN 正常',true),sw('exhaustBackup','EXHAUST ALTN 正常',true),
      sw('supplyThermal','SUPPLY Thermal Switch正常',true),sw('exhaustThermal','EXHAUST Thermal Switch正常',true),
      sw('adAlign1','ADIRU L ALIGN/NAV'),sw('adAlign2','ADIRU R ALIGN/NAV'),sw('onDc1','ADIRU L ON DC'),sw('onDc2','ADIRU R ON DC'),
      sw('batSec2','BAT BUS SEC 2',true),sw('fwdFire','FWD Cargo Fire'),sw('aftFire','AFT Cargo Fire'),sw('cpcClose','CPC OEV Close Enable'),
      sw('cpc1','CPC 1 正常',true),sw('cpc2','CPC 2 正常',true),sw('cpcPower','CPC 電源',true),sw('manualPower','MAN Motor 28 V',true),
      sw('outflowFault','Outflow Valve閉固着'),num('cabinAlt','Cabin Alt Fixture (ft)',null,-1000,45000),
      num('diff','Cabin差圧 Fixture (psid)',null,-3,14),num('cabinRate','Cabin rate Fixture (slfpm)',null,-4000,4000),
      num('cargoDiff','Cargo / Passenger 差圧 (psid)',0,-3,5),sel('warnings','Cabin Warning Profile','JA315J以降',['JA315J以降','JA306J–314J']),
      sw('s128','S128 有効',true),sw('s1153','S1153 有効',true),sel('temperatureSource','全Zone OFF 比較','SG',['SG','AOM']),
      push('biteCurrent','BITE PRESS/TEST'),push('bitePrev','BITE PREV FLT'),push('biteVerify','BITE VERIFY'))
  ],
  memory:stand,
  act(s,id) {
    const {fields:f,memory:m}=s;
    if(id==='reset') {
      for(const n of [1,2]) if(hotPack(f,n)===false) m.pack[n-1]=false;
      zones.forEach((z,i)=>{if(f[z+'Duct']!==null&&f[z+'Duct']<190) m.zone[i]=false;});
    }
    if(id==='horn'&&m.warning) m.hornCut=true;
    if(id==='ventReset'&&Math.abs(f.cargoDiff)<1&&f.overwingTemp<=200) {m.blowout=false;m.thermalFuse=false;}
    if(id.startsWith('bite')) m.biteMode=id==='bitePrev'?'PREV FLT':id==='biteVerify'?'VERIFY':'CURRENT';
  },
  step(s,dt) {
    const {fields:f,memory:m}=s;
    const q=f.air===false&&f.n1a>=60&&f.n1b>=60&&f.n2a>=89&&f.n2b>=89;
    m.takeoff=timer(m.takeoff,q,dt,1500);
    m.ground=timer(m.ground,f.air===false&&f.n1a<=50&&f.n1b<=50&&f.n2a<=84&&f.n2b<=84,dt,1500);
    for(const n of [1,2]) if(hotPack(f,n)===true) m.pack[n-1]=true;
    zones.forEach((z,i)=>{if(f[z+'Duct']>=190) m.zone[i]=true;});
    if(f.cpcClose===true) m.closeHold=300000; else m.closeHold=Math.max(0,m.closeHold-dt);
    if(f.air===true) {
      m.flightMs+=dt;
      if(f.alt>=f.fltAlt) m.cruise=true;
      if(f.phaseInput==='DESCENT'&&!m.cruise&&m.phase==='CLIMB'&&f.cpcMode!=='MAN') m.offSched=true;
      if(f.phaseInput==='CLIMB'||f.cpcMode==='MAN'||f.alt===f.fltAlt) m.offSched=false;
      m.phase=f.phaseInput==='DESCENT'?'DESCENT':m.cruise?'CRUISE':'CLIMB';
    } else if(f.air===false) {
      if(m.wasAir) {
        if(m.flightMs>=30000) m.flights=[{duration:m.flightMs,pack:m.pack.some(Boolean),zone:m.zone.some(Boolean)},...m.flights].slice(0,9);
        m.flightMs=0;m.cruise=false;m.offSched=false;m.active=m.active===1?2:1;m.alternate=false;
      }
      if(m.takeoff>=1500) m.phase='TAKEOFF';
      else if(m.ground>=1500||(f.n2a===0&&f.n2b===0)) m.phase='GROUND';
    }
    m.wasAir=f.air;
    if(f.cpcMode==='AUTO'&&f['cpc'+m.active]===false&&f['cpc'+(3-m.active)]===true) {m.active=3-m.active;m.alternate=true;}
    const d=read(s);
    if(f.outflowFault) m.outflow=0;
    else if(f.cpcMode==='MAN'&&f.manualPower&&Boolean(s.held.outOpen)!==Boolean(s.held.outClose)) {
      m.outflow=clamp(m.outflow+(s.held.outOpen?1:-1)*dt/150,0,100);
    } else if(f.cpcMode!=='MAN'&&!d.bothFailed) {
      if(m.phase==='GROUND') m.outflow=100;
      else if(d.forcesClose) m.outflow=0;
      else {
        const outside=pressureAt(f.alt??0);
        const ceiling=f.fltAlt<18500?0:f.fltAlt<28000?7.45:f.fltAlt<37000?7.8:8.35;
        const target=m.phase==='TAKEOFF'?outside+.1:m.phase==='DESCENT'?pressureAt(m.offSched?m.field:f.landAlt)+.15:
          ceiling>0?outside+ceiling:pressureAt(f.landAlt);
        const targetAlt=altitudeFor(target);
        const limit=m.phase==='TAKEOFF'?350:m.phase==='DESCENT'?(f.fwdFire||f.aftFire?750:500):750;
        m.altitude=changeToward(m.altitude,targetAlt,dt*limit/60000);
        m.outflow=changeToward(m.outflow,pressureAt(m.altitude)>target?75:25,dt/150);
      }
    }
    m.diff=pressureAt(m.altitude)-pressureAt(f.alt??0);
    if(m.phase==='GROUND') {m.altitude=f.alt??0;m.diff=0;m.field=f.alt??0;}
    const altitude=f.cabinAlt??m.altitude;
    if(altitude>=10000 && (f.s128===true || f.warnings==='JA315J以降' && f.s1153===true)) m.warning=true;
    else {m.warning=false;m.hornCut=false;}
    if(Math.abs(f.cargoDiff)>=1) m.blowout=true;
    if(f.doorTemp>=95)m.heatingTrip=true;else if(f.doorTemp<=50)m.heatingTrip=false;
    if(f.overwingTemp>=230) m.overwingTrip=true;else if(f.overwingTemp<=200)m.overwingTrip=false;
    if(f.overwingTemp>=300)m.thermalFuse=true;
    if(f.liningTemp>=100)m.trimTrip=true;else if(f.liningTemp<=80)m.trimTrip=false;
    if(f.doorTemp>=80)m.heater=false;else if(f.doorTemp<=70)m.heater=true;
    [1,2].forEach((n,i)=>{
      m.onDC[i]=timer(m.onDC[i],f.air===false&&f['adAlign'+n]&&f['onDc'+n],dt,20000);
      m.fanAlert[i]=timer(m.fanAlert[i],f.air===false&&(f.adAlign1||f.adAlign2)&&d.fanOff[i]&&!d.inhibit,dt,20000);
    });
  },
  meters:[['packs','L/R PACK · Flow'],['packLamp','PACK · L/R'],['ram','RAM DOOR FULL OPEN'],['recirc','RECIRC · L / R'],
    ['external','Ground Conditioned Air'],['temp','AIR TEMP'],['trimOut','Zone Trim · C / F / A'],['zone','ZONE TEMP'],
    ['fans','EQUIP COOLING · SUPPLY / EXHAUST'],['valve','OEV / Smoke'],['groundHorn','Ground Crew Horn'],['cpc','CABIN PRESS'],
    ['flight','FLT ALT / LAND ALT'],['outflow','Outflow Valve'],['cabin','Cabin Alt / ΔP'],['phase','Cabin Phase'],['sched','OFF SCHED DESCENT'],
    ['warning','CABIN ALTITUDE / Horn'],['relief','Relief / Blowout Panel'],['heater','Door Heater / Muffler'],
    ['p7','MASTER CAUTION'],['temperatureGuide','全Zone OFF · 温度資料差'],['cpcHold','R645 · 解除まで'],['standbyPack','Standby Mix Valve Demand'],['bite','BITE']].map(([id,name])=>({id,name})),
  snapshot(s) {
    const d=read(s),f=s.fields,m=s.memory;
    const mixValve=[1,2].map(n=>standbyValve(f,d.actual[n-1],n));
    const tempSources={'CONT CAB DUCT':f.CockpitDuct,'FWD DUCT':f.FwdDuct,'AFT DUCT':f.AftDuct,'FWD CAB':f.FwdActual,'AFT CAB':f.AftActual,'L PACK':f.discharge1,'R PACK':f.discharge2};
    return {...d,packs:d.flow.map(v=>r(v,'ppm')).join(' / '),packLamp:[1,2].map(n=>lamps(d.lighting&&(m.pack[n-1]||
      f['primary'+n]&&f['backup'+n]||Boolean(s.held.recall)&&(f['primary'+n]||f['backup'+n])))).join(' / '),
      ram:[1,2].map(n=>lamps(!f['ramFault'+n]&&(f.air===false||f.flapUp===false))).join(' / '),
      recirc:d.recirc.map(pos).join(' / '),external:f.groundCart&&f.air===false?'地上配気有':'—',
      temp:r(tempSources[f.tempSource],'°F'),trimOut:d.trimMode+' · '+d.trim.map(pos).join('/'),
      zone:m.zone.map(lamps).join(' / '),fans:d.fanOff.map((v,i)=>!d.inhibit&&d.lighting&&v?'OFF点灯':d.fan[i]?'FLOW':'停止').join(' / '),
      valve:(d.oev?'OPEN':'CLOSED')+' · '+(d.smokeOpen?'SMOKE':'NORMAL'),
      groundHorn:lamps([...m.onDC,...m.fanAlert].includes(20000)),
      cpc:f.cpcMode==='MAN'?'MANUAL':d.bothFailed?'AUTO FAIL':(d.automaticFail&&f.cpcMode==='AUTO'?'AUTO FAIL / ':'')+(d.alternate?'ALTN · CPC '+m.active:'AUTO · CPC '+m.active),
      flight:d.bothFailed?'----- / -----':f.fltAlt+' / '+f.landAlt+' ft',outflow:r(m.outflow,'%'),
      cabin:r(d.effectiveCab,'ft')+' · '+r(d.effectiveDiff,'psid'),phase:m.phase,sched:lamps(m.offSched),
      warning:(f.warnings==='JA315J以降'&&m.warning?'CABIN ALTITUDE · ':'')+(m.warning&&!m.hornCut?'HORN':'静音'),
      relief:[d.effectiveDiff>=8.95?'POSITIVE OPEN':d.effectiveDiff<=-1?'NEGATIVE OPEN':'CLOSED',m.blowout?'Blowout RELEASE':'Panel intact'].join(' · '),
      heater:(f.air&&d.actual.some(Boolean)&&m.heater&&!m.heatingTrip?'HEAT':'DOOR OFF')+' · '+(m.thermalFuse?'Fuse open':m.overwingTrip?'Overwing stop':'Standby')+' · '+(f.muffler?'騒音上昇':''),
      p7:[d.p7Air?'AIR COND':null,d.p7Overhead?'OVERHEAD':null].filter(Boolean).join(' / ')||'消灯',
      temperatureGuide:zones.every(z=>f[z+'Off']===true) ? f.temperatureSource==='AOM' ?
        'AOM · L 75°F / R 65°F 指示例' : 'SG 21 p.80–81 · 75°F Demand' : '—',
      cpcHold:r(m.closeHold/1000,'s'),
      standbyPack:mixValve.map(v=>`${v.cause} · ${r(v.request,'%')}`).join(' ｜ '),mixValve,
      bite:(m.biteMode==='PREV FLT'?m.flights.length+' 件':m.biteMode)+' · '+(f.satcom?'E6 SDU/HPA BITE':'') };
  },
  nodes:[
    o('FCSOV / Pack Flow','供給、FCSOV、Flow Mode。公称75／105／131 ppmは同じ換算点。','SG 21 p.26–30, 86',(s,d)=>d.packs),
    o('Heat Exchanger / ACM','Primary → Compressor → Secondary → Turbine。除湿系とRam Airは熱交換の相手側。','SG 21 p.20–64',(s,d)=>d.ram),
    o('Reheater / Condenser','Water Extractor、Reheaterの再通過、冷側→Condenser。水はSpray Nozzleへ。','SG 21 p.50–64'),
    o('Mix Manifold / Recirc','Pack、地上Conditioned Air、Recircを別途合流。Mix温度下限制御35°F。','SG 21 p.78–82, 92–117',(s,d)=>d.external+' · '+d.recirc+' · Mix '+r(d.mix,'°F')),
    o('Zone / Trim Valve','最冷需要、Passenger平均、独立Zone過熱。P1/P3のFoot・Windshieldは個別Cable操作。','SG 21 p.100–101, 122–154',(s,d)=>d.trimOut),
    o('Equipment / OEV','供給と排気の代替ファン、Smoke、Cargo Fire優先、5分保持。','SG 21 p.170–190',(s,d)=>d.fans+' · '+d.valve),
    o('Doors / Heating / Vent','Door Area、Overwing Fuse、Lining、Galley排気。差圧と騒音は別観測。','SG 21 p.194–201',(s,d)=>d.heater),
    o('CPC / Outflow Valve','AUTO・ALTN・MAN、選定高度、非常閉側の指令を比較。','SG 21 p.206–232',(s,d)=>d.cpc+' · '+d.outflow),
    o('Relief / Cabin Alert','正・負差圧、区画間Blowout、警報高度とHorn Cutoutを分離。','SG 21 p.234–245',(s,d)=>d.cabin+' · '+d.relief+' · '+d.warning)
  ],
  routes:[[0,1,null,(s,d)=>d.actual.some(Boolean)],[1,2,null,(s,d)=>d.flow.some(x=>x>0)],[2,3,null,(s,d)=>d.flow.some(x=>x>0)],
    [3,4,null,(s,d)=>d.actual.some(Boolean)||s.fields.groundCart],[3,5,null,(s,d)=>d.oev],[4,6,null,(s,d)=>s.fields.air],
    [4,7,'signal',(s,d)=>!d.bothFailed],[7,8,'return',(s,d)=>d.effectiveDiff>0]],
  exercises:[
    e('E21-01','Pack Flow',{...supply,pack2:'OFF'},'L PACKをHIGHにして105 ppmを確認。',(s,d)=>d.flow[0]===105),
    e('E21-02','APU High',{...supply,pack1:'HIGH',apuBleed:true,apuRpm:94},'APUを95%にして131 ppmを確認。',(s,d)=>d.flow[0]===131),
    e('E21-03','Auto High',{...supply,air:true},'R PACK OFF。残るL AUTOのFlowを比較。',(s,d)=>d.flow[0]===105&&d.flow[1]===0),
    e('E21-04','Pack Overheat',supply,'L Compressorへ390°Fを入力。',s=>s.memory.pack[0]),
    e('E21-05','Zone Trim',supply,'C/FWD/AFTの温度設定を変更し、最冷ZoneとHot Trimを比較。',(s,d)=>new Set(d.demand).size>1&&d.trim.some(Boolean)),
    e('E21-06','地上Cart',{},'Ground Conditioned AirをONにし、両PACK Flowは0のまま確認。',(s,d)=>s.fields.groundCart&&d.flow.every(x=>x===0)),
    e('E21-07','Equipment Alarm',{adAlign1:true},'SUPPLY NORM故障で20秒。OFFとGround Crew Hornを確認。',(s,d)=>d.groundHorn==='点灯'),
    e('E21-08','OEV Delay',{air:true,equipHigh:true,cpcClose:true},'一旦時刻を進めてCPC Closeを外し、5分の保持を確認。',(s,d)=>!s.fields.cpcClose&&s.memory.closeHold>0&&!d.oev),
    e('E21-09','Heating / Vent',{...supply,air:true},'Door Heater 95°Fで過熱停止を観察。',s=>s.memory.heatingTrip),
    e('E21-10','AUTO Flight Profile',{},'両N1 60%、両N2 89%で1.50秒進める。',s=>s.memory.phase==='TAKEOFF'),
    e('E21-11','CPC代替',{},'CPC 1を故障させ、CPC 2への移行を確認。',(s,d)=>d.alternate&&s.memory.active===2),
    e('E21-12','Cabin Alt Warning',{},'10,000 ftに到達後、ALT HORN CUTOUT。',s=>s.memory.warning&&s.memory.hornCut),
    e('E21-13','Blowout',{},'Cargo / Passenger差圧を1.0 psidにする。',s=>s.memory.blowout),
    e('E21-14','Pack Backup',supply,'L PrimaryとStandbyを故障させ、PACK表示と実供給を比較。',(s,d)=>s.fields.primary1&&s.fields.backup1&&d.packLamp.startsWith('点灯'))
  ]
});
