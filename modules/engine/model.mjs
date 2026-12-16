import { defineModel, group, sw, sel, num, push, clamp, timer, and, or, compare, changeToward, reading as r, observation as o, exercise as e } from '../training-kit/model.mjs';
import { airCommands, hptaccMode } from '../engine-air/schedules.mjs';

const startModes=['GRD','AUTO','CONT','FLT'];
const valveModes=['NORMAL','OPEN','CLOSED'];
const blank='—';
const lamp=x=>x===null?'不明':x?'点灯':'消灯';
const pos=x=>x===null?'不明':x?'OPEN':'CLOSED';
const fix=(command,fault)=>fault==='OPEN'?true:fault==='CLOSED'?false:command;
const side=n=>'e'+n;
const sd=n=> (id)=>side(n)+id;
const eauState=()=>({display:false,heldMs:0,verifyMs:0,latched:[]});
const engineFields=n=>{
  const id=sd(n);
  return [
    group('P5／P10 · ENGINE '+n,sel(id('start'),'START SWITCH','AUTO',startModes),sel(id('lever'),'START LEVER','CUTOFF',['CUTOFF','IDLE']),
      sel(id('ign'),'IGNITION SELECT','IGN L',['IGN L','IGN R','BOTH']),num(id('forward'),'Forward Thrust (%)',0,0,100),
      sw(id('reverse'),'REVERSE Lever Lift'),sw(id('fire'),'Fire Handle UP'),push(id('eauFaults'),'EAU FAULTS',true),
      push(id('eauReset'),'EAU FAULT RESET',true),push(id('eecReset'),'EEC 訓練Reset')),
    group('ENGINE '+n+' · EEC・供給・測定',sel(id('airSource'),'始動空気の出所','NONE',['NONE','APU','GROUND','OPPOSITE']),
      sw(id('duct'),'Start Duct Pressure有'),sw(id('fuel'),'Fuel source有',true),sw(id('eec'),'EEC Switch ON',true),
      sw(id('altA'),'Alternator A品質',true),sw(id('altB'),'Alternator B品質',true),sw(id('channelA'),'EEC A正常',true),sw(id('channelB'),'EEC B正常',true),
      sw(id('ccdl'),'CCDL valid',true),sw(id('pt'),'PT valid',true), sw(id('thrustMatch'),'Alternate推力差小'),
      num(id('n1'),'N1 Fixture (%)',null,0,125),num(id('n2'),'N2 Fixture (%)',null,0,125),
      num(id('egt'),'EGT Fixture (°C)',null,-60,1300),num(id('burner'),'Burner Pressure (psia)',100,0,350),
      sw(id('icing'),'Cowl Anti-Ice'),sw(id('hot'),'EEC Hot Start予測'),sw(id('noRise'),'EGT上昇なし'),
      sw(id('analog'),'Analog Lever入力有効',true),sw(id('speed'),'Direct Speed Sensor valid',true),sw(id('maint'),'Engine Maintenance表示要求'),
      sel(id('svFault'),'Start Valve Actual固着','NORMAL',valveModes),sel(id('svSense'),'Start Valve Feedback','NORMAL',valveModes),
      sel(id('hpFault'),'HPSOV固着','NORMAL',valveModes),sel(id('spar'),'Spar Valve固着','NORMAL',valveModes),
      num(id('fuelDP'),'Fuel Filter ΔP (psid)',0,0,40),sw(id('fuelMismatch'),'Fuel Filter 接点不一致'),sw(id('fuelBypass'),'Fuel Bypass Actual Open'),
      sw(id('fmvA'),'FMV Resolver A有効',true),sw(id('fmvB'),'FMV Resolver B有効',true),sw(id('ff'),'Fuel Flow Transmitter valid',true)),
    group('ENGINE '+n+' · ATA 75 / 78 / 79',
      sw(id('servo'),'Servo Fuel有',true),num(id('hpt'),'HPTACC Demand (%)',8,0,100),num(id('lpt'),'LPTACC Duty (%)',40,0,100),
      num(id('cn2'),'補正N2 Fixture (%)',null,0,120),sel(id('airPhase'),'Engine Air Phase','IDLE',['START','IDLE','ACCEL','STEADY']),
      sw(id('noDispatch'),'No Dispatch Fault Fixture'),sw(id('rapid'),'Rapid Deceleration'),
      sw(id('hyd'),'通常Hydraulic供給'),sw(id('stbyHyd'),'Standby Hydraulic供給'),sw(id('shutoff'),'T/R Manual Shutoff OPEN',true),sw(id('fuse'),'T/R Volume Fuse 通過',true),
      sw(id('fcc'),'FCC Ground許可'),sw(id('lockVolt'),'Sync Lock電圧回路正常',true),sw(id('lockStuck'),'Sync Lock NOT LOCKED固着'),
      sw(id('sleeveFault'),'Sleeve固着'),sw(id('positionFault'),'Switch / Valve不一致'),num(id('positionL'),'Sleeve L Fixture (%)',null,0,100),
      num(id('positionR'),'Sleeve R Fixture (%)',null,0,100),sw(id('lvdtA'),'LVDT A valid',true),sw(id('lvdtB'),'LVDT B valid',true),num(id('lvdtBias'),'LVDT B偏差 (%)',0,-30,30),
      num(id('oilQty'),'Tank Quantity (%)',100,0,120),num(id('oilP'),'Oil Pressure Fixture (psi)',null,0,200),num(id('oilRed'),'Oil Red Line Fixture (psi)',13,0,200),
      sw(id('scavenge'),'Scavenge Filter Clog'),sw(id('supplyPop'),'Supply Filter Pop-Out'),sw(id('supplyBypass'),'Supply Bypass Actual'),
      sw(id('oilValve'),'Anti-Leakage Valve通過',true),sw(id('oilTx'),'Oil Data valid',true),num(id('oilTemp'),'Oil Temperature (°C)',20,-40,200),
      num(id('egtLimit'),'EGT Red Line Fixture (°C)',950,500,1200),num(id('vibration'),'AVM Vibration Fixture',0,0,10))
  ];
};
const startMemory=()=>({
  n1:0,n2:0,egt:20, mode:'AUTO',startInput:'AUTO',startHold:false,starter:false,phase:'OFF',burned:false,abort:'',
  wetMs:0,egtAtFuel:20,valveFlash:0,softMs:0,alternate:'NORMAL',active:'A',priorHigh:false,filterMs:0,
  sleeve:[0,0],locked:true,tr:'STOWED',deployMs:0,stowMs:0,deployFault:false,stowFault:false,restow:false,
  reverseFaultMs:0,lvdtMs:0,oilQtyMs:0,oilClogMs:0,oilLowMs:0,elapsedEgt:0,peakEgt:0,peakN1:0,peakN2:0,peakVib:0,
  egtBoxMs:0,armedTakeoff:false,takeoffMs:0,maintenance:[],sinceReset:0 });
function engine(s,n) {
  const f=s.fields,id=sd(n),m=s.memory.engines[n-1],v=k=>f[id(k)];
  const n1=v('n1')??m.n1,n2=v('n2')??m.n2,egt=v('egt')??m.egt;
  const mode=m.mode;
  const poweredTransfer=f['ac'+n]===true;
  const relay=v('lever')==='IDLE'||['GRD','CONT'].includes(mode)||v('maint')===true;
  const a=v('channelA')===true?(n2>=15&&v('altA')===true?'ALTERNATOR':poweredTransfer&&relay?'TRANSFER':''): '';
  const b=v('channelB')===true?(n2>=15&&v('altB')===true?'ALTERNATOR':poweredTransfer&&relay?'TRANSFER':''): '';
  const eec=Boolean(a||b);
  const leverSource=f.deu===true?'DEU DIGITAL':v('analog')===true?'ANALOG':'不明';
  const idle=v('lever')==='IDLE'&&leverSource!=='不明';
  const valveCommand=mode==='GRD'&&f.battery===true&&!v('fire');
  const startValve=fix(valveCommand,v('svFault'));
  const sensed=fix(startValve,v('svSense'));
  const airSupply=v('duct')===true&&v('airSource')!=='NONE';
  const starter=startValve&&airSupply;
  const aom=f.sourceProfile==='AOM';
  const cutout=aom?56:55;
  const approach=f.air===true&&(v('icing')===true||(compare(f.alt,z=>z<(aom?19000:15500))===true&&
    (f.gear===true||f.flap>=15)));
  const idleN2=f.air===true?(approach?74:72):(f.tatF>=125?66:58);
  const autoIgnition=f.deu===true&&n2>=20&&v('burner')!==null&&v('burner')<=175&&
    (v('forward')>=50||f.air===true)&&(v('icing')===true||(f.alt<=18000&&f.flap>0));
  const both=mode==='FLT'||(f.air===true&&['GRD','CONT'].includes(mode)&&n2<idleN2)||(mode==='AUTO'&&f.air===true&&n2>=5&&n2<idleN2);
  const chosen=mode==='GRD'||mode==='CONT'||autoIgnition;
  const canIgnite=idle&&eec&&!m.abort&&!v('fire');
  const spark=[canIgnite&&poweredTransfer&&(both||chosen&&v('ign')!=='IGN R'),
    canIgnite&&f.acStandby===true&&(both||chosen&&v('ign')!=='IGN L')];
  const hpCmd=idle&&eec&&!m.abort&&!v('fire');
  const hp=fix(hpCmd,v('hpFault'));
  const spar=fix(idle&&!v('fire'),v('spar'));
  const fuel=v('fuel')===true&&spar&&hp;
  const reversePermission=and(compare(v('forward'),x=>x===0), f.dcStandby, v('fire')===false,
    or(compare(f.air,x=>!x),v('fcc'),and(f.raValid,compare(f.ra,x=>x<10))));
  const revRequest=and(v('reverse'),reversePermission);
  const hyd=v('hyd')?'SYSTEM '+(n===1?'A':'B'):v('stbyHyd')?'STANDBY':'';
  const supply=Boolean(hyd)&&v('shutoff')&&v('fuse');
  const half=m.sleeve.map((x,i)=>v(i?'positionR':'positionL')??x);
  const feedback=v('lvdtA')||v('lvdtB')?half.map(x=>clamp(x+(v('lvdtB')?(v('lvdtBias')??0)/(v('lvdtA')?2:1):0),0,100)):[null,null];
  const rev=aom?(v('revStatus')==='DEPLOYED'?'GREEN':v('revStatus')==='TRANSIT'?'AMBER':v('revStatus')==='STOWED'?'OFF':'—'):
    feedback.includes(null)?'—':feedback.every(x=>x>=90)?'GREEN':feedback.some(x=>x>=10&&x<=90)?'AMBER':'OFF';
  const interlock=feedback.every(x=>x!==null&&(aom?x>60:x>=60));
  const oil=v('oilP')??(v('oilValve')?clamp(n2*.65,0,85):0);
  const oilAlert=v('oilTx')===true&&n2>10&&compare(v('oilRed'),limit=>aom?oil<=limit:oil<limit)===true;
  const highN1=f.n1Red!==null&&n1>f.n1Red, highN2=f.n2Red!==null&&n2>f.n2Red;
  const schedules=airCommands({running:n2>0,n1,n2,n1Red:f.n1Red,n2Red:f.n2Red,phase:v('airPhase'),cn2:v('cn2'),hpt:v('hpt'),lpt:v('lpt'),
    rapid:v('rapid'),reverse:feedback.some(x=>x!==null&&x>=10),icing:v('icing')});
  return {m,n1,n2,egt,mode,a,b,eec,idle,idleN2,approach,cutout,oilAlert,leverSource,valveCommand,startValve,sensed,starter,airSupply,
    spark,hpCmd,hp,spar,fuel,reversePermission,revRequest,hyd,supply,half,feedback,rev,interlock,oil,highN1,highN2,schedules};
}
export const model=defineModel({
  database: { name:'b737-training-engine', store:'sessions', record:'session' },
  initialTab:'panel', id:'engine',key:'b737.training.engine.v1',
  legacyDefaults:{fields:{sourceProfile:'SG',e1revStatus:'UNKNOWN',e2revStatus:'UNKNOWN',e1startDone:false,e2startDone:false},
    memory:{takeoffWindow:false,takeoffWindowDone:false,takeoffWindowMs:0,eau:[eauState(),eauState()]}},
  intro:'左右のCFM56-7Bを独立に操作し、構造、空気始動、制御、点火、油、表示、Thrust Reverserを追います。Engine 1/2、ReverserのHalf、EEC A/Bは別の単位です。',
  references:'ATA70–80全7冊の各参照台帳。ATA70は見出し。ATA71–80とStructure General 08のCowl識別を参照し、機関・構造の荷重経路と観測点を掲載。動力・回転・温度の時間応答は訓練用、型式別EECマップ、実機限界・整備判定は未確認。',
  groups:[
    group('P2 / CDS · Engine side / Display',sel('side','表示するEngine','1',['1','2']),sel('display','Engine Display','PRIMARY',['PRIMARY','SECONDARY','COMPACT','BITE']),
      sel('n1set','N1 SET','AUTO',['AUTO','BOTH','1','2']),sw('used','Fuel Flow USED'),push('fuelReset','FUEL FLOW RESET')),
    ...engineFields(1),...engineFields(2),
    group('ATA 24 / 27 / 29 / 31 / 32 / 34 · 境界条件',sw('battery','Battery Bus',true),sw('ac1','Transfer Bus 1',true),
      sw('ac2','Transfer Bus 2',true),sw('acStandby','AC Standby / R Ignition',true),sw('dcStandby','DC Standby / TR',true),
      sw('deu','DEU / CDS有効',true), sw('air','PSEU Air'),sw('gear','Main Gear Down and Locked'),num('flap','Flap (°)',0,0,40),
      num('alt','Pressure Altitude (ft)',0,-1000,45000),num('ra','Radio Altimeter (ft)',0,0,3000),sw('raValid','RA有効',true),
      num('tatF','TAT (°F)',65,-70,160),num('gs','Ground Speed (kt)',0,0,400),num('airspeed','Airspeed (kt)',0,0,450),
      num('n1Red','N1 Red Line Fixture (%)',105,80,120),num('n2Red','N2 Red Line Fixture (%)',105,80,120)),
    group('構成識別・Cowling',sel('structure','構成選択','FAN CASE',['FAN CASE','MOUNTS','BEARING','ROTORS','AGB','FAN COWL','T/R COWL','DRAINS']),
      sel('cowl','教材Fan Cowl状態','LATCHED',['LATCHED','UNLATCHED','OPEN SUPPORTED']),sel('takeoff','Takeoff Display Fixture','NONE',['NONE','TAKEOFF']),
      sel('sourceProfile','始動・REVの採用資料','SG',['SG','AOM']),
      ...[1,2].flatMap(n=>[sel('e'+n+'revStatus',`ENG ${n} · AOM Reverser状態`,'UNKNOWN',['UNKNOWN','STOWED','TRANSIT','DEPLOYED']),
        sw('e'+n+'startDone',`ENG ${n} · AOM Start Sequence終了`) ]))
  ],
  memory:()=>({engines:[startMemory(),startMemory()],bothRan:false,flightLeg:false, controlMs:0, controlQualified:false, fuelUsed:[0,0],
    takeoffWindow:false,takeoffWindowDone:false,takeoffWindowMs:0,eau:[eauState(),eauState()]}),
  act(s,id) {
    if(id==='fuelReset') s.memory.fuelUsed=[0,0];
    for(const n of [1,2]) {
      const field=sd(n),m=s.memory.engines[n-1];
      const d=engine(s,n),eau=s.memory.eau[n-1];
      if(id===field('eauFaults')&&s.held[id])eau.heldMs=0;
      if(id===field('eecReset')&&s.fields[field('lever')]==='CUTOFF') {m.abort='';m.wetMs=0;}
      if(id===field('eauReset')) {
        if(s.held[id]) m.sinceReset=0;
        else if(m.sinceReset>2000&&m.halfValid!==false) {
          if(d.revRequest&&d.half.every(p=>p>=90)&&s.fields[field('positionFault')]===false&&s.fields[field('lockVolt')]) m.deployFault=false;
          if(d.half.every(p=>p<=0)&&m.locked) {m.restow=false;m.stowFault=false;}
          if(!m.deployFault&&!m.stowFault&&!m.restow) {eau.latched=[];eau.verifyMs=30000;}
        }
      }
    }
  },
  step(s,dt) {
    const f=s.fields;
    for(const n of [1,2]) {
      const id=sd(n),m=s.memory.engines[n-1],v=k=>f[id(k)];
      if(v('start')!==m.startInput) {
        m.startInput=v('start');
        m.mode=v('start')??'AUTO';
        m.startHold=m.mode==='GRD'&&f.battery===true;
        if (m.startHold) {m.phase='MOTOR';m.burned=false;m.wetMs=0;}
      }
      let d=engine(s,n);
      if(m.mode==='GRD'&&d.n2>=d.cutout&&f.deu===true) {m.mode='AUTO';m.startHold=false;d=engine(s,n);}
      if(v('lever')==='CUTOFF') {
        if(m.abort) {m.abort='';m.wetMs=0;}
        if(!d.starter) m.burned=false;
      }
      if(d.hpCmd&&!m.burned&&(m.phase==='MOTOR'||m.phase==='START')&&f.air===false) {
        if(m.phase!=='START') {m.wetMs=0;m.egtAtFuel=d.egt;}
        m.phase='START';
        m.wetMs=timer(m.wetMs,d.egt<=m.egtAtFuel+5,dt,15000);
        if(v('hot')===true) m.abort='HOT START';
        else if(m.wetMs>=15000) m.abort='WET START';
        if(m.abort) {m.phase='ABORT';m.maintenance=[m.abort,...m.maintenance].slice(0,20);}
      }
      if(d.fuel&&!m.abort&&(m.burned||d.spark.some(Boolean))&&v('noRise')===false) m.burned=true;
      if(!d.fuel||m.abort) m.burned=false;
      if(dt>0) {
        let target=d.starter?28:0;
        if(m.burned) target=d.idleN2+(v('forward')??0)*.35;
        m.n2=changeToward(m.n2,target,dt*(target>=m.n2?.004:.0015));
        m.n1=changeToward(m.n1, m.burned?25+(v('forward')??0)*.8:d.starter?7:0,dt*.003);
        m.egt=changeToward(m.egt,m.burned?470+(v('forward')??0)*3.5:20,dt*.10);
      }
      if(m.burned&&d.n2>=d.cutout) m.phase='RUN';
      if(!m.burned&&!d.starter&&!m.abort) m.phase='OFF';
      m.valveFlash=timer(m.valveFlash,d.sensed&&m.mode!=='GRD',dt,10000);
      m.softMs=timer(m.softMs,v('pt')===false&&v('eec')===true,dt,15000);
      if(v('eec')===false||(m.softMs>=15000&&(v('forward')??0)<19&&!v('thrustMatch'))) m.alternate='HARD ALTN';
      else if(v('pt')===false) m.alternate='SOFT ALTN';
      else if(v('thrustMatch')||(v('forward')??0)<51.6|| m.alternate==='NORMAL') m.alternate='NORMAL';
      if(d[m.active.toLowerCase()]==='') m.active=d.a?'A': d.b?'B':m.active;
      if(d.n2>=76&&d.a&&d.b) m.priorHigh=true;
      if(m.priorHigh&&v('lever')==='CUTOFF'&&d.n2<10) {m.active=m.active==='A'?'B':'A';m.priorHigh=false;}
      m.filterMs=timer(m.filterMs,f.air===false&&v('fuelMismatch')===true,dt,90000);

      if(d.revRequest===true) {
        m.tr='DEPLOY';
        m.deployMs+=dt;m.stowMs=0;
        m.locked=!v('lockVolt');
        if(d.supply&&!m.locked&&m.deployMs>=100&&!v('sleeveFault')) m.sleeve=m.sleeve.map(x=>clamp(x+dt/35,0,100));
        if(m.deployMs>=2000&&!v('lockVolt')||m.deployMs>=6000&&(v('positionFault')||d.half.some(x=>x<90))) m.deployFault=true;
      } else {
        if(m.tr==='DEPLOY') {m.tr='STOW';m.deployMs=0;m.stowMs=0;}
        if(m.tr==='STOW'||m.restow) {
          m.stowMs+=dt;
          if(d.supply&&!v('sleeveFault')&&(m.stowMs<=10500||m.restow)) m.sleeve=m.sleeve.map(x=>clamp(x-dt/35,0,100));
          if(m.stowMs>=10500&&(d.half.some(x=>x>0)||v('lockStuck'))) m.restow=true;
          if(m.stowMs>=18000&&d.half.every(x=>x<=0)&&!v('lockStuck')) m.locked=true;
          m.stowFault=m.stowMs>=10000&&d.half.some(x=>x>0)||m.stowMs>=15000&&v('positionFault')||m.stowMs>=26000&&!m.locked;
          if(m.locked&&m.stowMs>=18000&&!m.restow&&!m.stowFault) m.tr='STOWED';
        }
      }
      m.reverseFaultMs=timer(m.reverseFaultMs,m.deployFault||m.stowFault,dt,13000);
      const eau=s.memory.eau[n-1];
      if(s.held[id('eauFaults')]) {
        eau.heldMs=Math.min(1001,eau.heldMs+dt);
        if(eau.heldMs>1000)eau.display=true;
      }
      if(m.deployFault&&!eau.latched.includes('DEPLOY'))eau.latched.push('DEPLOY');
      if(m.stowFault&&!eau.latched.includes('STOW'))eau.latched.push('STOW');
      eau.verifyMs=Math.max(0,eau.verifyMs-dt);
      m.lvdtMs=timer(m.lvdtMs,Math.abs(v('lvdtBias')??0)>=12||(!v('lvdtA')&&!v('lvdtB')),dt,5000);
      m.oilQtyMs=timer(m.oilQtyMs,v('oilTx')===true&&v('oilQty')!==null&&v('oilQty')<=18.8,dt,35000);
      m.oilClogMs=timer(m.oilClogMs,v('scavenge')===true,dt,10000);
      m.oilLowMs=timer(m.oilLowMs,d.oilAlert,dt,10000);
      if(f.takeoff==='TAKEOFF'&&!m.armedTakeoff) {m.armedTakeoff=true;m.takeoffMs=0;}
      if(m.armedTakeoff) m.takeoffMs=timer(m.takeoffMs,true,dt,300000);
      if(d.egt>v('egtLimit')) m.elapsedEgt+=dt;
      if(d.egt>v('egtLimit')||d.highN1||d.highN2) m.egtBoxMs=10000;else m.egtBoxMs=Math.max(0,m.egtBoxMs-dt);
      m.peakEgt=Math.max(m.peakEgt,d.egt);m.peakN1=Math.max(m.peakN1,d.n1);m.peakN2=Math.max(m.peakN2,d.n2);
      if(f.ac2===true) m.peakVib=Math.max(m.peakVib,v('vibration')??0);
      if(d.fuel) s.memory.fuelUsed[n-1]+=dt*(m.burned?0.00008:0);
      if(s.held[id('eauReset')]) m.sinceReset+=dt;
    }
    const sides=[1,2].map(n=>engine(s,n));
    if(f.air===false&&f.gs!==null&&f.gs<80) {
      s.memory.takeoffWindow=false;s.memory.takeoffWindowDone=false;s.memory.takeoffWindowMs=0;
    }
    if(f.air===false&&f.gs>=80&&!s.memory.takeoffWindowDone)s.memory.takeoffWindow=true;
    if(s.memory.takeoffWindow) {
      s.memory.takeoffWindowMs+=dt;
      if(s.memory.takeoffWindowMs>=30000||f.raValid===true&&f.ra>=400) {
        s.memory.takeoffWindow=false;s.memory.takeoffWindowDone=true;
      }
    }
    s.memory.controlMs=timer(s.memory.controlMs,f.air===false&&f.gs!==null&&f.gs<=30,dt,30000);
    if(f.air===true) s.memory.controlQualified=false;
    if(s.memory.controlMs>=30000) s.memory.controlQualified=true;
    if(sides.every(d=>d.idle&&d.n2>=d.idleN2)) s.memory.bothRan=true;
    if(f.airspeed>80)s.memory.flightLeg=true;
    if(sides.every(d=>!d.idle))s.memory.bothRan=false;
  },
  meters:[['engine1','ENGINE 1 · N1 / N2 / EGT'],['engine2','ENGINE 2 · N1 / N2 / EGT'],['modeDisplay','Start Switch / Starter Valve'],
    ['startAnn','START VALVE OPEN'],['starterDisplay','Starter / Pneumatic'],['eecDisplay','EEC A / B / Active'],['alts','ALTN'],
    ['ignition','IGN L / IGN R'],['fuelDisplay','Spar / HPSOV · Feed'],['startFault','Start ABORT'],['idleDisplay','Idle schedule'],
    ['filter','FILTER BYPASS'],['reverse','REV'],['reverser','REVERSER'],['tr','T/R · Hydraulic / Sleeve L / R'],['interlockDisplay','Reverse Interlock'],
    ['oilDisplay','Oil PRESS / TEMP / QTY'],['oilAlert','Oil warnings'],['air','Engine Air Command'],['control','ENGINE CONTROL'],
    ['avm','AVM'],['exceed','Exceedance / Fuel'],['p7','MASTER CAUTION / ENG'],['engineFail','ENG FAIL'],['oilColor','OIL PRESS 数字'],
    ['eauDisplay','EAU STOW / DEPLOY Faults']].map(([id,name])=>({id,name})),
  snapshot(s) {
    const f=s.fields,n=f.side==='2'?2:1,d=engine(s,n),m=d.m,v=k=>f[sd(n)(k)];
    function primary(x,i) {
      const speed=f.deu&&(x.eec||f[sd(i+1)('speed')]);
      return [r(speed?x.n1:null,'%'),r(speed?x.n2:null,'%'),r(f.deu&&x.eec?x.egt:null,'°C')].join(' / ');
    }
    const positions=[1,2].map(k=>engine(s,k));
    const noDispatch=v('noDispatch')||(!v('ccdl')&&!(v('altA')&&v('altB')))||(!v('altA')&&(!v('channelB')||!v('altB')))||m.lvdtMs>=5000;
    const engControl=f.deu===true&&noDispatch&&f.air===false&&f.gs!==null&&f.gs<80&&s.memory.controlQualified;
    const aom=f.sourceProfile==='AOM',eau=s.memory.eau[n-1];
    const engFail=f.deu===true&&d.idle&&!v('fire')&&(v('speed')||d.eec)&&
      (aom?v('startDone')===true&&d.n2<50:s.memory.bothRan&&d.n2<d.idleN2);
    const filter=v('fuelDP')>=11.5||m.filterMs>=90000;
    return {...d,positions,engine1:primary(positions[0],0),engine2:primary(positions[1],1),
      modeDisplay:d.mode+' · '+pos(d.valveCommand)+' / '+pos(d.startValve)+' / '+pos(d.sensed),
      startAnn:!f.deu||!d.sensed?'消灯':d.mode!=='GRD'&&m.valveFlash<10000&&!(aom&&s.memory.takeoffWindow)?'点滅':'点灯',
      engineFail:lamp(engFail),oilColor:f.deu&&v('oilTx')?compare(v('oilRed'),limit=>d.oil<=limit)?'RED':'NORMAL':'—',
      eauDisplay:eau.display?`${eau.latched.join(' / ')||'NO RECORDED FAULT'}${eau.verifyMs?` · VERIFY ${eau.verifyMs} ms`:''}`:'—',
      starterDisplay:(d.starter?'ROTATION':'STOP')+' · '+(d.airSupply?v('airSource'):'NO SUPPLY')+` · ${f.sourceProfile} ${d.cutout}% N2`+
        (d.starter&&d.n2<25?' · 燃料投入の参照 25% N2':''),
      eecDisplay:[d.a||blank,d.b||blank,m.active].join(' / ')+' · '+d.leverSource,
      alts:m.alternate==='HARD ALTN'?'点灯':m.softMs>=15000?'点灯':'消灯',
      ignition:d.spark.map(x=>x?'SPARK':'OFF').join(' / '),fuelDisplay:pos(d.spar)+' / '+pos(d.hp)+' · '+(d.fuel?'FEED':'NO FEED'),
      startFault:m.abort||blank,idleDisplay:(d.approach?'APPROACH':f.air?'FLIGHT':'GROUND')+' · '+r(d.idleN2,'% N2'),
      filter:lamp(f.deu&&filter), reverse:f.deu?d.rev:blank,
      reverser:lamp(f.deu&&(m.deployFault||m.stowFault||m.restow||(m.tr==='STOW'&&m.stowMs<10500))),
      tr:(d.hyd||'NO HYD')+' · '+d.half.map(x=>r(x,'%')).join(' / ')+' · '+(m.locked?'LOCKED':m.tr),
      interlockDisplay:d.interlock?'解除':'保持',
      oilDisplay:v('oilTx')&&f.deu?[r(d.oil,'psi'),r(v('oilTemp'),'°C'),r(v('oilQty'),'%')].join(' / '):blank,
      oilAlert:[m.oilQtyMs>=35000?'OIL QTY LO':null,v('scavenge')?'OIL FILTER BYPASS '+(m.oilClogMs<10000?'FLASH':'STEADY'):null,
        d.oilAlert?'LOW OIL PRESSURE '+(m.oilLowMs<10000?'FLASH':'STEADY'):null,v('supplyPop')?'SUPPLY POP OUT':null].filter(Boolean).join(' · ')||blank,
      air:hptaccMode(d.schedules[0])+' · VSV '+r(d.schedules[2],'%')+' · TBV '+r(d.schedules[4],'%'),
      control:lamp(engControl),
      avm:f.ac2&&f.deu?r(v('vibration'),'')+' · Peak '+r(m.peakVib,''):blank,
      exceed:['Peak EGT '+r(m.peakEgt,'°C'), 'Exceed '+r(m.elapsedEgt/1000,'s'),
        f.used?'USED '+r(s.memory.fuelUsed[n-1],'kg'):d.fuel&&v('ff')?'FLOW 有効':'FLOW —'].join(' · '),
      p7:lamp(f.deu&&(engFail||engControl||filter||m.softMs>=15000||m.reverseFaultMs>=13000)) };
  },
  nodes:[
    o('71 Fan Cowl / Pylon','Fan Cowl、Latch、Rod。Fan Caseの前側支持とAft MountからStrutを経てWingへ荷重を伝える。','ATA70–80 03 · 71-00 D0-01～05 / Structure 08',(s)=>s.fields.cowl),
    o('72 Rotor / Bearings','FanとBooster・LPTがN1、HPC・HPTがN2。Bearingの支持と軸方向を識別。','ATA70–80 03 · 72-00 D0-02～07',(s,d)=>d.engine1),
    o('72 IGB → AGB','IGB → Radial Drive Shaft → Transfer Gearbox → Horizontal Drive Shaft → AGB。Starter側は逆方向に駆動。','ATA70–80 03 · 72-00 D0-07',(s,d)=>d.starterDisplay),
    o('73 Fuel / EEC A/B','Wing Supply → Spar → LP Pump → Filter → HMU/FMV → HPSOV → Nozzles。Filter接点とBypass実位置は別。','ATA70–80 03–06 · 73-01/02/03',(s,d)=>d.fuelDisplay),
    o('74 Ignition','左Exciterは該当Transfer、右はAC Standby。DEU位置入力と直接Analogを比較。','ATA70–80 04–06 · 74-00 D0-07–09',(s,d)=>d.ignition),
    o('75 Engine Air','HPTACC、LPTACC、VSV、VBV、TBV。Servo Fuelは駆動、抽気は別流路。','ATA70–80 03–04 · 75-20/31/32',(s,d)=>d.air),
    o('76 Levers / Switch Pack','TRAはForward Leverの要求。Reverseの許可と60% Interlockを分離。','ATA70–80 05 · 76-00 D0-04–08',(s,d)=>d.interlockDisplay),
    o('77 DEU / Common Display','N1/N2の直接センサー代替、EGT空欄、AVM Peak、Fault表示を別々に追う。','ATA70–80 02–06 · 77-01/02/31',(s,d)=>d.exceed),
    o('78 T/R HIV・DCV・EAU','Sync Lock→0.1秒→HIV/DCV。3 Actuatorを同期するHalfが左右にある。REVとREVERSERは異なる入力。','ATA70–80 03–06 · 78-34 D4-11–20',(s,d)=>d.tr+' · '+d.reverse),
    o('79 Oil / Scavenge / Drain','Tank→Supply→Bearing/Gearbox→Scavenge→Tank。Supply Pop-OutとScavenge Clog、Drain候補を区別。','ATA70–80 03–06 · 79-02/03',(s,d)=>d.oilAlert),
    o('80 Start Valve / Starter','ValveはStarterへの空気を制御。25%燃料、55%Cutout、Valve位置の検出は独立。','ATA70–80 04–06 · 80-00 D0-07–10',(s,d)=>d.modeDisplay),
    o('ATA24/29/36境界','各Bus、正常A/BとStandby T/R供給、APU・地上・対側空気は独立した教材入力。','ATA70–80 05',(s,d)=>d.eecDisplay+' · '+d.hyd)
  ],
  routes:[[0,1,'shaft'],[1,2,'shaft',(s,d)=>d.n2>0],[2,10,'shaft',(s,d)=>d.starter],[3,4,'signal',(s,d)=>d.fuel],
    [3,5,null,(s,d)=>d.fuel],[4,7,'signal',(s,d)=>d.eecDisplay.includes('ALTERNATOR')],[6,8,'shaft',(s,d)=>d.revRequest===true],
    [7,8,'signal',(s,d)=>d.rev!=='OFF'],[9,2,'return',(s,d)=>d.n2>0],[11,10,null,(s,d)=>d.airSupply],[11,8,null,(s,d)=>d.supply]],
  exercises:engineExercises()
});

function engineExercises() {
  const air={e1duct:true,e1airSource:'APU'};
  const on={...air,e1start:'GRD'};
  const reverse={e1hyd:true,e1reverse:true};
  return [
    e('E01','構造・荷重',{},'構成入力でMOUNTSを選択し、Fan CaseからPylonまでを見る。',s=>s.fields.structure==='MOUNTS'),
    e('E02','RotorとAGB',{},'構成入力でAGBを選択し、N1/N2の軸とStarterからの駆動を区別。',s=>s.fields.structure==='AGB'),
    e('E03','CowlとDrain',{},'停止状態でCowl教材状態をOPEN SUPPORTEDに変更、Drainと支持を識別。',s=>s.fields.cowl==='OPEN SUPPORTED'),
    e('E04','Normal Start',air,'GRD、N2を25%以上でIDLE、55%でCutout確認。',(s,d)=>d.n2>=55&&d.mode==='AUTO'&&d.fuel),
    e('E05','Start Valve検出',{...on,e1n2:55},'実Valvesと異なるOPEN Feedbackを注入。',(s,d)=>!d.startValve&&d.sensed),
    e('E06','Wet / Hot',{...on,e1n2:26,e1noRise:true},'IDLE、無上昇を15秒進めるかHot予測を与える。',s=>Boolean(s.memory.engines[0].abort)),
    e('E07','Ignition境界',{e1n2:20,e1lever:'IDLE',flap:15},'Forwardを50%以上にしてAUTO選択点火。',(s,d)=>d.spark[0]&&!d.spark[1]),
    e('E08','EEC ALTN',{e1pt:false,e1forward:60,e1lever:'IDLE'},'PT失効を15秒継続。',(s,d)=>d.alts==='点灯'&&s.memory.engines[0].alternate==='SOFT ALTN'),
    e('E09','EEC給電',{e1n2:35,e1lever:'IDLE'},'A Alternatorを失い、TRANSFER A／ALTERNATOR Bを確認。',(s,d)=>d.a==='TRANSFER'&&d.b==='ALTERNATOR'),
    e('E10','Fuel Filter DP',{e1fuelBypass:false},'11.5 psidで表示とBypass実位置を比較。',(s,d)=>d.filter==='点灯'&&!s.fields.e1fuelBypass),
    e('E11','Approach Idle',{air:true,gear:true,alt:15500},'高度を15,500 ftより下に変更。',(s,d)=>d.approach),
    e('E12','HPTACC / LPTACC',{e1n2:75},'HPTACC教材Demandを37%へ変更。',(s,d)=>d.schedules[0]===37),
    e('E13','VSV / VBV / TBV',{e1n2:94.9,e1airPhase:'ACCEL',e1cn2:78},'N2を95%にしVSV全開、TBV遷移帯を比較。',(s,d)=>d.schedules[2]===100&&d.schedules[4]===null),
    e('E14','T/R 許可',{...reverse,air:true,ra:10},'RAを9.9 ftに変更後、0.1秒以上でDeployを見る。',(s,d)=>d.revRequest===true&&s.memory.engines[0].deployMs>=100),
    e('E15','T/R Interlock',reverse,'両Sleeveが60%以上になるまで進める。',(s,d)=>d.interlock),
    e('E16','Auto-Restow',reverse,'展開後ReverseをOFF、Not Lockedを注入し10.5秒。',s=>s.memory.engines[0].restow),
    e('E17','EAU Deploy Fault',{...reverse,e1lockVolt:false},'2秒進めSync Lock無電圧を確認。',s=>s.memory.engines[0].deployFault),
    e('E18','Oil Clog識別',{},'Supply Pop-Outだけを設定、Scavenge ALERTと区別。',(s,d)=>d.oilAlert==='SUPPLY POP OUT'),
    e('E19','Oil Quantity LO',{e1oilQty:18.8},'35秒進める。',(s,d)=>d.oilAlert.includes('OIL QTY LO')),
    e('E20','超過記録',{e1n2:72,e1lever:'IDLE',takeoff:'TAKEOFF'},'EGTを教材Red Line以上へ上げてピークを記録。',s=>s.memory.engines[0].elapsedEgt>0),
    e('E21','EAU Stow',reverse,'Deploy後にSleeve固着を入れてStowへ。10秒の不一致を観察。',s=>s.memory.engines[0].stowFault),
    e('E22','Pneumatic供給源',{e1start:'GRD'},'地上源か対側源とDuct圧ありに変更しStarterを確認。',(s,d)=>d.starter&&['GROUND','OPPOSITE'].includes(s.fields.e1airSource)),
    e('E23','No Dispatch表示',{e1noDispatch:true,gs:31},'30 kt以下で30秒保持し、80 kt未満のENGINE CONTROLを比較。',(s,d)=>d.control==='点灯')
  ];
}
