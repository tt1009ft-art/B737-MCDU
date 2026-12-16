import { defineModel, and, or, status, reading, observation as observe, exercise } from '../training-kit/model.mjs';
import { controls } from './controls.mjs';
import { updateHydraulics } from './hydraulics.mjs';
import { updateHighLift, recycleFseu } from './high-lift.mjs';
import { updatePrimary } from './primary.mjs';
import { updateSpeedbrake } from './speedbrake.mjs';
import { updateStall } from './stall.mjs';
import { mountStructure } from './structure.mjs';

const stored = {
  actual:[0,0,0], te:0, le:0, spoiler:[0,0,0], touchMs:0, autoSpeedbrake:false, alternateExtended:false,
  flightValves:[true,true], spoilerValves:[true,true], lowSwitch:[false,false], standbyLowSwitch:true,
  ffmMs:0, ffmLatched:false, altLE:false, ptu:false, ptuMs:0, cruiseMs:0,
  reliefLever:null, asymmetry:false, skewLatched:false, skewObserved:false, skewSide:'L', skewBias:0, teUcm:false, bypass:false,
  leFlap:0, slat:0, leTarget:0, slatTarget:0, leReached:true, leUcm:false, lastAutoslat:false, autoslatHoldMs:0,
  ailTrim:0, rudTrim:0, stab:4, yawLast:true, yawTrip:false, yawOnMs:2000, yawOffMs:0, tabMs:0, feelMs:0,
  speedHandle:'DOWN', speedHandleLast:'DOWN', speedActuator:false, groundAngle:0,
  flightSpoilers:{2:0,3:0,4:0,5:0,8:0,9:0,10:0,11:0},
  disagreeMs:0, disagreeLatched:false, lowWheelLatched:false,
  stallAir:false, taiMs:0, taiLatched:false, shakerTestMs:[0,0], leftShakerTestObserved:false, efsLatched:false, efsActive:false,
  recall:false, acknowledged:false, lastCaution:false
};
const pos = v => reading(v,'%');
const deg = v => reading(v,'°');
const on = v => v===null?'入力不足':v?'点灯':'消灯';
const active = values => values.map(status).join(' / ');
const surfaceQuiz = ['2','4','9','11','1','6','7','12'];
const duo = (l,r) => [l,r].map(deg).join(' / ');
const examples = [
  exercise('F27-02','NormalとAlternate',{te:50,hydB:0,alt:true,skew:true},
    'DOWNを保持し、B主圧がなくても代替電動でTEが動くことを確認。',s=>s.memory.te>0,'N16、N18 · 04 / 05'),
  exercise('F27-03','LE Extend-only',{alt:true,standby:3000,leValve:true},
    'DOWNを保持してLEのRelayをラッチ。解放してLEが伸展し続けることを確認し、UPでTEだけを格納。',s=>s.memory.alternateExtended&&s.memory.slat===100&&s.memory.te===0,'N21 · 04 / 06'),
  exercise('F27-04','着陸時Speedbrake',{speedbrake:'ARMED',ra:10,ground:false},
    'Landing Wheelを60 ktにし、Leverと実舵面を比較。',s=>s.memory.autoSpeedbrake&&s.memory.spoiler.some(v=>v>0),'N05 · 04 / 02'),
  exercise('A07','主油圧の低圧ヒステリシス',{hydA:1301},
    'Aを1,300 psiにしてから1,599 psiまで戻し、A LOW PRESSUREが残ることを確認。',s=>s.fields.hydA===1599&&s.derived.h.warnings.lowA===true,'N02 · 04 / 01'),
  exercise('A13','Flap Load Relief',{te:100,vcas:162.9},
    'VCASを163 ktにし、Lever 40のまま実目標が30になることを確認。',s=>s.derived.high.te.lever===40&&s.derived.high.te.target===30,'N17 · 04 / 05'),
  exercise('A20','PTUの供給とHold',{sys1Air:true,ground:false,te:12.5},
    'TEを伸ばしてからB EDPを2,350 psiにし、0.5秒経過後に圧を戻してHoldを確認。',s=>s.memory.ptu&&s.fields.bEdp>2350&&s.derived.high.le.ptuSupply===true,'I03 · 05 / 01'),
  exercise('A21','Standby Rudderの実開',{fltA:'STBY RUD',fltB:'OFF',standby:3000},
    'STBY RUD ONとA LOW PRESSUREの同時点灯を確認。Rudder Valveを実開にし、Yaw Damperが切り替わるまで2秒進める。',
    s=>s.derived.h.standbyRudder===true&&s.derived.yawState.mode==='STANDBY'&&s.derived.yawState.yawLamp===false,'F02、F03 · 06 / 01'),
  exercise('A24','左右Shakerの地上試験',{},
    'NO.1を保持して左側だけの作動を確認。解放してから、この画面で結果を判定します。',
    s=>s.memory.leftShakerTestObserved,'N25 · 04 / 07'),
  {...exercise('E01','A系Spoilerの分類',{},
    '「構造図」でA系のFlight Spoiler 4枚とGround Spoiler 4枚を選ぶ。',
    s=>surfaceQuiz.every(id=>s.memory.surfaceQuiz.includes(id))&&s.memory.surfaceQuiz.length===surfaceQuiz.length,'C06、C07 · 03 / 02'),
    setup:s=>{s.memory.structureQuiz=true;}},
  exercise('E02','警報は舵面角を示すか',{groundSpoilerJam:true,groundPressure:749},
    'Ground Spoilerを固着させたまま、Interlock下流圧を750 psiに変更。警報の検出元と実位置を比較。',
    s=>s.derived.speed.extended===true&&s.memory.groundAngle===0&&s.fields.groundPressure===750&&
      s.fields.warningBasis==='PRESSURE SWITCH','F11 · 06 / 03'),
  exercise('E03','SkewとAsymmetry',{te:50},
    'TEをNormalで選択し、Skew差28.1°とTX差9°を別々に観察。最後にSkewを解除してAsymmetryで停止させる。',
    s=>s.memory.skewObserved&&s.memory.asymmetry&&!s.memory.skewLatched&&s.derived.high.te.hydraulic===false&&
      s.fields.flapBasis==='SKEW BIAS / ASYMMETRY TX','F13、F14 · 06 / 04')
];
const measurements = [
  ['primary','Aileron / Elevator / Rudder'],['supplies','FLT CONTROL A / B / Standby Rudder'],
  ['te','TE Lever / Target / Actual'],['tePosition','TE 左右指針 / 実測差'],['le','LE Flap / Slat'],
  ['spoilers','Flight / Ground Spoilers'],['brake','Speedbrake 指令 / Actuator / 実位置'],
  ['warnings','警報・不成立の理由'],['standby','Standby Pump / Rudder / LE'],['ptu','PTU / Cruise Valve'],
  ['yaw','Yaw Damper / WTRIS'],['trim','Stabilizer / Wheel / Pedal'],['neutral','Elevator Neutral Shift / Tab'],
  ['stall','Shaker / EFS / AUTO SLAT FAIL'],['takeoff','PSEU Takeoff Warning Inputs']
].map(([id,name])=>({id,name}));

function derived(s,dt) {
  const {fields:f,memory:m,held}=s;
  const h=updateHydraulics(s,dt);
  const high=updateHighLift(s,h,dt);
  const primary=updatePrimary(s,h,high,dt);
  const speed=updateSpeedbrake(s,h,primary,dt);
  const stall=updateStall(s,h,high.le,dt);
  const slatFailure=[f.smyd1===false,f.smyd2===false];
  const autoSlatFail=and(f.lampPower,or(and(...slatFailure),and(m.recall,or(...slatFailure))));
  const caution=or(h.cautionRequest,primary.feelLamp,autoSlatFail,f.machTrimFail,f.speedTrimFail);
  if (caution===false || (caution===true && m.lastCaution===false)) m.acknowledged=false;
  m.lastCaution=caution;
  const masterCaution=and(f.lampPower,or(and(caution,!m.acknowledged),and(m.recall,caution)));
  const lamps={
    ...h.warnings, yaw:primary.yaw.yawLamp, feel:primary.feelLamp, autoSlatFail,
    speedTrim:and(f.lampPower,f.speedTrimFail),machTrim:and(f.lampPower,f.machTrimFail),
    masterCaution,fltControl:masterCaution,armed:speed.armed,doNotArm:speed.doNotArm,extended:speed.extended,
    leTransit:high.le.transit, leExtended:high.le.extended
  };
  if (held.lampTest && f.lampPower===true) for(const name of Object.keys(lamps)) lamps[name]=true;
  const takeoffInputs={speedbrake:speed.handle,teUcm:high.te.takeoffUcm,leUcm:high.le.leUcm,stabLimit:primary.trim.stabWarning,
    tePosition:m.te*.4,leFlap:m.leFlap,slat:m.slat};
  const why=Object.entries(speed.reasons).filter(([,flag])=>flag===true).map(([id])=>({
    antiskid:'ANTISKID',actuator:'ACTUATOR NOT RETRACTED',module:'MODULE FAULT',signals:'AIR/GROUND 不一致',
    timeout:'GROUND 3 s 超過',lowWheel:'接地後低車輪速・UP'
  })[id]).join(' / ');
  const flapStage=m.leFlap===0?'RETRACT':m.leFlap===100?'EXT':'TRANSIT';
  const slatStage=m.slat===0?'RETRACT':m.slat===50?'EXT':m.slat===100?'FULL EXT':'TRANSIT';
  return {h,high,yawState:primary.yaw,primaryState:primary,speed,stallState:stall,lamps,takeoffInputs,why,flapStage,slatStage,
    primary:m.actual.map(pos).join(' / '),supplies:active([...h.flight,h.standbyRudder]),
    te:[high.te.lever,high.te.target,m.te*.4].map(v=>reading(v,'unit')).join(' / '),
    tePosition:duo(high.te.indicatedLeft,high.te.indicatedRight)+' · 実測 '+duo(high.te.left,high.te.right),
    le:flapStage+' / '+slatStage+' · P2 TRANSIT '+on(lamps.leTransit),
    spoilers:Object.entries(m.flightSpoilers).map(([n,v])=>n+' '+deg(v)).join(' / ')+' · GND 1/6/7/12 '+deg(m.groundAngle),
    brake:(speed.handle??'入力不足')+' · Actuator '+(m.speedActuator?'EXTENDED':'RETRACTED')+' · 下流 '+reading(speed.pressureObserved,'psi'),
    warnings:'ARMED '+on(lamps.armed)+' · DO NOT ARM '+on(lamps.doNotArm)+(why?' · '+why:'')+' · EXTENDED '+on(lamps.extended),
    standby:active([h.pumpRequest,h.rudderRequest,m.altLE])+' · 実圧 '+reading(f.standby,'psi'),
    ptu:'PTU 指令 '+status(high.le.ptu)+' / 実供給 '+status(high.le.ptuSupply)+' · Cruise Valve '+(high.le.cruiseClosed?'CLOSED':'OPEN'),
    yaw:(primary.yaw.mode??'不明')+' · WTRIS '+deg(primary.yaw.wtris)+' · YAW DAMPER '+on(lamps.yaw),
    trim:reading(m.stab,'unit')+' · '+primary.trim.drive+' · Wheel '+deg(primary.wheelBackdrive)+' · Pedal '+reading(primary.rudderBackdrive,'unit'),
    neutral:'機械 '+deg(primary.trim.mechanicalShift)+' · FCC '+status(primary.trim.fccShift)+' · Tab Anti-balance '+active(primary.tab),
    stall:'Shaker 1/2 '+active(stall.shaker)+' · EFS '+reading(stall.efsPressure,'psi')+
      ' · 相対Bias '+deg(stall.bias)+' · AUTO SLAT FAIL '+on(lamps.autoSlatFail),
    takeoff:'TE UCM '+status(takeoffInputs.teUcm)+' · LE UCM '+status(m.leUcm)+' · STAB Limit '+status(takeoffInputs.stabLimit)};
}

function step(s,dt) {
  const previous = s.derived;
  s.derived = derived(s,dt);
  if (!previous || dt===0) return;
  const current = s.derived;
  for (const [label,before,after] of [
    ['PTU',previous.high.le.ptu,current.high.le.ptu],
    ['Ground Spoiler供給',previous.speed.flow,current.speed.flow],
    ['TE Bypass',previous.high.te.valve,current.high.te.valve],
    ['LE UCM',previous.high.le.leUcm,current.high.le.leUcm],
    ['Autoslat',previous.high.le.autoslat,current.high.le.autoslat],
    ['Standby Rudder要求',previous.h.rudderRequest,current.h.rudderRequest],
    ['FEEL DIFF PRESS',previous.lamps.feel,current.lamps.feel],
    ['Shaker 1',previous.stallState.shaker[0],current.stallState.shaker[0]],
    ['Shaker 2',previous.stallState.shaker[1],current.stallState.shaker[1]]
  ]) {
    if (before!==after) s.journal.unshift({time:s.time,label:label+' '+status(after)});
  }
  if (s.journal.length>32) s.journal.length=32;
}

export const model = defineModel({
  id:'flight-control', key:'b737.training.ata27.v1', contentVersion:3,
  database:{name:'b737.training.ata27',store:'checkpoints',record:'b737.training.ata27.v1',migrateLocal:true},
  intro:'操縦入力から供給、指令、実位置、検出、警報を順に確認します。外部の油圧・電源・計測値はATA27内の訓練入力です。',
  references:'ATA27 実装仕様 1.0（2026-12-14）第1〜7冊。番号L・P・C・N・I・F・A・Eは同仕様を参照。基準値や機番差の扱いはATA27検証記録に記載。',
  groups:controls, meters:measurements, exercises:examples, mountStructure,
  memory:()=>({...structuredClone(stored),surfaceQuiz:[],structureQuiz:false}),
  step,
  refresh(s) { s.derived=derived(s,0); },
  validateState({memory:m}) {
    const inRange = (n,min,max) => Number.isFinite(n) && n>=min && n<=max;
    const spoilerIds = new Set(['1','2','3','4','5','6','7','8','9','10','11','12']);
    return [m.te,m.le,m.leFlap,m.slat,...m.spoiler].every(value=>inRange(value,0,100)) &&
      m.actual.every(value=>inRange(value,-100,100)) && inRange(m.stab,0,17) &&
      inRange(m.groundAngle,0,60) && Object.values(m.flightSpoilers).every(value=>inRange(value,0,65)) &&
      [m.touchMs,m.ptuMs,m.ffmMs,m.yawOnMs,m.yawOffMs,m.cruiseMs,m.feelMs,m.autoslatHoldMs,
        m.shakerTestMs[0],m.shakerTestMs[1]].every(value=>inRange(value,0,30000)) &&
      m.surfaceQuiz.every(id=>spoilerIds.has(id)) && new Set(m.surfaceQuiz).size===m.surfaceQuiz.length;
  },
  migrateCheckpoint(checkpoint) {
    const modelDefaults = model.create();
    for (const state of [checkpoint.free,checkpoint.exercise]) {
      if (!state) continue;
      for (const key of ['fields','memory']) {
        if (!state[key]||typeof state[key]!=='object'||Array.isArray(state[key])) return false;
        for (const [name,value] of Object.entries(modelDefaults[key])) {
          if (!Object.hasOwn(state[key],name)) state[key][name]=structuredClone(value);
        }
      }
      if (state.memory.le>0 && state.memory.slat===0) {
        state.memory.leFlap=state.memory.le;
        state.memory.slat=state.memory.le;
      }
    }
    checkpoint.contentVersion=3;
    return true;
  },
  act(s,id) {
    if (id==='fseuRecycle') recycleFseu(s.fields,s.memory,s.derived.h);
    if (id==='recall') {s.memory.recall=true;s.memory.acknowledged=false;}
    if (id==='cautionReset') {s.memory.recall=false;s.memory.acknowledged=true;}
  },
  snapshot(s) { return s.derived; },
  nodes:[
    observe('Hydraulic A / B','FLT CONTROLと個別のShutoff Valveの下流を比較。','C01・N01・N02',(s,d)=>d.supplies),
    observe('Standby Rudder','Pump・Valveへの要求と、実位置・圧力を比較。','C14・F02・F03',(s,d)=>d.standby),
    observe('Wheel / Column / Pedals','機械入力と選択、中立位置を確認。','C02・C03・C05',(s,d)=>d.primary,'SIMULATED'),
    observe('Primary PCU / Surface','主系または代替で成立する経路を確認。','N03・N09・F01',(s,d)=>d.primary),
    observe('TE Flap PDU / FSEU','通常B圧、代替電動、保護、二針。','C10・N16〜N18・F13〜F16',(s,d)=>d.te+' · '+d.tePosition),
    observe('LE Flap / Slat','Normal・PTU・Standbyと段階位置。','C12・N19〜N22・I03',(s,d)=>d.le+' · '+d.ptu),
    observe('Auto Speedbrake','作動条件とActuator、Lever、圧力。','N05〜N08・F09〜F12',(s,d)=>d.brake+' · '+d.warnings),
    observe('Flight / Ground Spoiler','左右Flight Spoilerと右MLG Interlockで許可されるGround Spoiler。','C06・C07・C08',(s,d)=>d.spoilers),
    observe('Elevator Feel / Trim','機械中立、FCC、Tabの遅延、STAB Trim。','N12〜N15・F07',(s,d)=>d.neutral+' · '+d.trim),
    observe('Yaw Damper / WTRIS','MainとStandbyの選択、Machと舵角制限。','N10・N11・F06',(s,d)=>d.yaw),
    observe('SMYD / Stall / Shaker','有効信号、左右Shaker、地上TestとEFS。','C13・N23〜N26・F20',(s,d)=>d.stall),
    observe('CDS / FDAU / PSEU','表示、記録相当の値と警報要求の観察。','I09・I10',(s,d)=>d.takeoff,'SIMULATED')
  ],
  routes:[[0,3,'pressure',(s,d)=>or(...d.h.flight)],[1,3,'pressure',(s,d)=>d.h.standbyRudder],[2,3,'mechanical'],
    [0,4,'pressure',(s,d)=>d.high.te.hydraulic],[0,5,'pressure',(s,d)=>d.high.le.normal],[1,5,'pressure',(s,d)=>d.high.le.alternate],
    [6,7,'signal',(s,d)=>d.speed.flow],[0,7,'pressure',(s,d)=>or(...d.h.spoilers)],[2,8,'mechanical'],[9,3,'signal',(s,d)=>d.yawState.mode!=='OFF'],
    [10,5,'signal',(s,d)=>d.high.le.autoslat],[7,11,'signal'],[10,11,'signal']]
});
