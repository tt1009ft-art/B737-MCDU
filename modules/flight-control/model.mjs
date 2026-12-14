import { defineModel, group, sel, num, sw, push, timer, and, or, not, compare, changeToward, observation as o, exercise as e, reading, status } from '../training-kit/model.mjs';

const positions = ['ON', 'OFF', 'STBY RUD'];
const fsp = ['2 / 4 / 9 / 11', '3 / 5 / 8 / 10'];
const position = value => reading(value,'%');
const press = value => compare(value, x=>x>1600);
function inputs(s) {
  const {fields:f,memory:m}=s;
  const a=press(f.hydA), b=press(f.hydB), standby=press(f.standby);
  const flight=[and(a,compare(f.fltA,x=>x==='ON')),and(b,compare(f.fltB,x=>x==='ON'))];
  const standbyRudder=and(standby,f.standbyValve,or(compare(f.fltA,x=>x==='STBY RUD'),compare(f.fltB,x=>x==='STBY RUD')));
  const normalTE=and(not(f.alt),b,not(f.teJam),not(f.skew),not(f.fseuUcm));
  const alternateTE=and(f.alt,f.electric,not(f.teJam));
  const groundSpool=or(m.touchMs>=4000,compare(f.wheel,x=>x>=60));
  const allowed=and(compare(f.ra,x=>x<=10),groundSpool,compare(f.speedbrake,x=>x==='ARMED'),f.idle1,f.idle2);
  const speedbrake=and(f.idle1,f.idle2,or(m.autoSpeedbrake,compare(f.speedbrake,x=>x==='UP')));
  const fccShift=and(m.te>0,or(compare(f.n1a,x=>x>=18),compare(f.n1b,x=>x>=18)),
    or(compare(f.trim,x=>x==='ELEC'),f.flapMotion));
  return {a,b,standby,flight,standbyRudder,normalTE,alternateTE,allowed,speedbrake,fccShift};
}
export const model=defineModel({
  id:'flight-control',key:'b737.training.ata27.v1',
  intro:'操縦入力、油圧経路、実舵面、代替Flap、着陸時Speedbrakeの成立を別々に観察します。油圧はこの教材内で指定します。',
  references:'QSG-001-S F27-01～06 · SG 27-00 D0-02、27-51 D6-02、27-81 D7-02、27-62 D2-27、27-31 D4-19。舵面の角度・速度、RTO、Autoslat、Manual Reversionの細部は未検証。作動率はSIMULATED。',
  groups:[
    group('P5 · FLIGHT CONTROL',sel('fltA','FLT CONTROL A','ON',positions),sel('fltB','FLT CONTROL B','ON',positions),sw('spoilerA','SPOILER A ON',true),sw('spoilerB','SPOILER B ON',true)),
    group('操縦入力',num('aileron','Aileron demand (%)',0,-100,100),num('elevator','Elevator demand (%)',0,-100,100),num('rudder','Rudder demand (%)',0,-100,100),
      sel('speedbrake','Speedbrake Lever','DOWN',['DOWN','ARMED','UP']),sel('trim','Trim input','NONE',['NONE','ELEC','MANUAL','AP','SPEED TRIM']),sw('flapMotion','Flap setting change')),
    group('TE / LE FLAPS',num('te','TE Lever (%)',0,0,100),sw('alt','ALTERNATE FLAPS ARM'),push('up','Alternate UP',true),push('down','Alternate DOWN',true),
      sw('leValve','Standby LE Valve 実OPEN'),sw('electric','Alternate TE電源',true),sw('skew','FSEU Skew / Asymmetry'),sw('fseuUcm','FSEU UCM'),sw('teJam','TE位置固着')),
    group('ATA29 / PSEU / RA 訓練入力',num('hydA','System A (psi)',3000,0,4000),num('hydB','System B (psi)',3000,0,4000),num('standby','Standby outlet (psi)',0,0,4000),
      sw('standbyValve','Rudder Valve 実OPEN'),num('ra','Radio Altitude (ft)',0,0,2500),sw('ground','MLG Ground',true),num('wheel','Main Wheel (kt)',0,0,200),
      sw('idle1','Thrust Lever 1 IDLE',true),sw('idle2','Thrust Lever 2 IDLE',true),num('n1a','N1 1 (%)',0,0,120),num('n1b','N1 2 (%)',0,0,120))],
  memory:()=>({actual:[0,0,0],te:0,le:0,spoiler:[0,0,0],touchMs:0,autoSpeedbrake:false,alternateExtended:false}),
  step(s,dt) {
    const {fields:f,memory:m}=s;
    m.touchMs=timer(m.touchMs,f.ground,dt,4000);
    const d=inputs(s);
    if(f.speedbrake==='DOWN'||f.idle1===false||f.idle2===false) m.autoSpeedbrake=false;
    else if(d.allowed===true)m.autoSpeedbrake=true;
    [or(...d.flight),or(...d.flight),or(...d.flight,d.standbyRudder)].forEach((power,i)=>{
      const request=[f.aileron,f.elevator,f.rudder][i];
      if(power===true&&request!==null)m.actual[i]=changeToward(m.actual[i],request,dt/8);
    });
    if(d.normalTE===true&&f.te!==null)m.te=changeToward(m.te,f.te,dt/160);
    if(d.alternateTE===true&&Boolean(s.held.up)!==Boolean(s.held.down)) {
      m.te=changeToward(m.te,s.held.down?100:0,dt/600);
      if(s.held.down&&m.te>0)m.alternateExtended=true;
    }
    if(f.alt===false&&d.b===true&&f.te!==null)m.le=changeToward(m.le,m.te>0?100:0,dt/200);
    if(f.alt===true&&f.leValve===true&&d.standby===true)m.le=changeToward(m.le,100,dt/320);
    const offer=and(f.idle1,f.idle2,or(m.autoSpeedbrake,compare(f.speedbrake,x=>x==='UP')));
    const spoilerPower=[and(d.a,f.spoilerA),and(d.b,f.spoilerB),and(d.a,f.ground)];
    spoilerPower.forEach((power,i)=>{if(power!==null&&offer!==null)m.spoiler[i]=changeToward(m.spoiler[i],power&&offer?100:0,dt/15);});
  },
  meters:[['primary','Aileron / Elevator / Rudder'],['supplies','FLT CONTROL A / B / Standby Rudder'],['te','TE Flap'],['le','LE Flap / Slat'],['spoilers','Flight / Ground Spoilers'],['brake','ARMED / Landing / Actual'],['neutral','Elevator Neutral Shift']].map(([id,name])=>({id,name})),
  snapshot(s) {
    const {fields:f,memory:m}=s,d=inputs(s);
    return {...d,primary:m.actual.map(position).join(' / '),supplies:[...d.flight,d.standbyRudder].map(status).join(' / '),
      te:`${position(m.te)} · ${f.alt?'ELEC ALTN':'SYS B'} · FSEU ${f.alt?'対象外':f.skew||f.fseuUcm?'停止要求':'監視'}`,
      le:`${position(m.le)} · ${f.alt?'STBY EXTEND ONLY':'SYS B'}`,
      spoilers:`A ${fsp[0]} · ${position(m.spoiler[0])} ｜ B ${fsp[1]} · ${position(m.spoiler[1])} ｜ GND 1 / 6 / 7 / 12 · ${position(m.spoiler[2])}`,
      brake:`${f.speedbrake} · Landing ${status(d.allowed)} · Auto ${status(m.autoSpeedbrake)}`,
      neutral:`FCC ${status(d.fccShift)} · 機械経路は独立`};
  },
  nodes:[o('Hydraulic A / B','左右の主圧とFLT CONTROLの許可。','QSG F27-01 · D0-02',(s,d)=>d.supplies),
    o('Standby Rudder','Standby圧とRudder SOV実位置。','QSG F27-01 · ATA29 F3-10',(s,d)=>d.supplies),
    o('Manual Inputs','指令を機械位置と独立に観測。','QSG F27-06',(s,d)=>d.primary,'SIMULATED'),
    o('Surface Actual','左右給電喪失時は教示モデルの位置保持。','QSG F27-06',(s,d)=>d.primary,'SIMULATED'),
    o('TE Normal / Alternate','通常はB、代替は電動。代替のLimit Stopは機械側。','QSG F27-02 · 27-51 D6-02',(s,d)=>d.te),
    o('LE Extend-only','StandbyでExtend。代替UPでRetractしない。','QSG F27-03 · 27-81 D7-02',(s,d)=>d.le),
    o('Landing Arm','RA、WheelまたはMLG時間、両Idleを分離。','QSG F27-04 · 27-62 D2-27',(s,d)=>d.brake),
    o('Spoiler Groups','GroundとFlightの番号を区別。','QSG F27-01 · 27-09 D0-06',(s,d)=>d.spoilers),
    o('FCC / Mechanical','電動Trimと機械連結の入口を区別。','QSG F27-05 · 27-31 D4-19',(s,d)=>d.neutral)],
  routes:[[0,3,'pressure',(s,d)=>or(...d.flight)],[1,3,'pressure',(s,d)=>d.standbyRudder],[2,3,'signal'],[0,4,'pressure',(s,d)=>d.normalTE],
    [1,5,'pressure',(s,d)=>d.standby&&s.fields.leValve],[6,7,'signal',(s,d)=>d.speedbrake],[0,7,'pressure',(s,d)=>d.a||d.b],[2,8,'signal',(s,d)=>d.fccShift]],
  exercises:[e('F27-02','NormalとAlternate',{te:50,hydB:0,alt:true,skew:true},'DOWNを保持して、無圧でも代替TEが動くことを観察。',s=>s.memory.te>0),
    e('F27-03','LE Extend-only',{alt:true,standby:3000,leValve:true},'DOWNを保持してTEを伸ばす。LEが伸びた後にUPを保持し、TEだけを戻す。',
      s=>s.fields.alt===true&&s.memory.alternateExtended&&s.memory.le>=100&&s.memory.te===0),
    e('F27-04','着陸時Speedbrake',{speedbrake:'ARMED',ra:10,ground:false},'Wheelを60 ktにして、入力と実位置を比較。',s=>s.memory.autoSpeedbrake&&s.memory.spoiler.some(v=>v>0))]
});
