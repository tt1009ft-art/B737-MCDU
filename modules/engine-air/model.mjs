import { defineModel, group, sw, sel, num, push, observation as o, exercise as e, reading, changeToward, timer } from '../training-kit/model.mjs';
import { airDevices, hptaccMode, airCommands } from './schedules.mjs';

const fields=group('EEC / HMU · 訓練入力',
  sel('side','Engine','1',['1','2']),sw('running','Engine回転'),sw('eec','EEC有効',true),sw('servo','HMU Servo Fuel'),
  sel('phase','Phase','STOP',['STOP','START','IDLE','ACCEL','STEADY']),num('n1','N1 (%)',0,0,125),num('n2','N2 (%)',0,0,125),
  num('cn2','補正N2 (%)',0,0,125),num('n1Red','N1 Red Line Fixture (%)',105,80,125),num('n2Red','N2 Red Line Fixture (%)',105,80,125),
  num('t3','T3 (°C)',20,-60,800),num('t25','T25 (°C)',20,-60,500),num('tat','TAT (°C)',15,-70,80),num('pt','PT (psia)',14.7,0,70),
  num('p0','ADIRU P0 (psia)',14.7,0,30),num('eecP0','EEC Sensor P0 (psia)',14.7,0,30),sw('adiru','ADIRU P0有効',true),
  num('egt','EGT (°C)',20,-40,1200),num('tra','TRA (°)',0,0,90),sw('rapid','Rapid Deceleration'),sw('reverse','Reverse Deploy'),
  sw('icing','Potential Icing'),sw('overspeed','Overspeed Close Signal'),num('hpt','HPTACC教材Preset (%)',0,0,100),num('lpt','LPTACC教材Demand (%)',0,0,100));
const faultTypes=['NORMAL','STUCK','LINK LOST'];
const base={running:true,servo:true,phase:'STEADY',n1:50,n2:79,cn2:82};
const initialSide=()=>({act:[0,null,null,null,null],tail:[0,null,null,null,null]});
const newFields={air:false,t12:15,t25B:20,t25Estimator:null,tatValid:true,hmuFault:false,channelA:true,channelB:true};
const newMemory={airMs:0,channels:['A','A'],previousRun:[false,false],qualified:[false,false],activeFault:['',''],faultHistory:[]};
export const model=defineModel({
  database: { name:'training.ata75.v1', store:'sessions', record:'active' },
  id:'engine-air',key:'b737.training.ata75.v1',
  legacyDefaults:{fields:newFields,memory:newMemory},
  intro:'EECの指令、HMU Servo Fuel、Actuator、実部品、A/B Feedbackを追います。機体へ送るEngine Bleedの操作はATA 36で観察できます。',
  references:'ATA21/36/75 第1〜7冊のATA 75。SG 75 p.7–54。VSVの95%・HPTACC教材区分は出典付き。完全なEECマップ、補正N2式、VBVのおよその閉止点、競合入力の優先は未確認。',
  groups:[fields,group('故障注入 · Actuator と Feedback',...airDevices.map(x=>sel(x+'Fault',x+' 故障','NORMAL',faultTypes)),
    sw('sensorA','Feedback A有効',true),sw('sensorB','Feedback B有効',true),num('biasB','B Feedback偏差 (%)',0,-30,30),sw('hmuFault','HMU Malfunction')),
    group('温度・EEC訓練診断',sw('air','Air mode'),num('t12','T12 (°C)',15,-70,100),sw('tatValid','ADIRU温度有効',true),
      num('t25B','T25 B (°C)',20,-60,500),num('t25Estimator','T25 Estimator Fixture (°C)',null,-60,500),
      sw('channelA','Channel A 使用可',true),sw('channelB','Channel B 使用可',true),push('clearHistory','教材履歴Clear'))],
  memory:()=>({sides:[initialSide(),initialSide()],...structuredClone(newMemory)}),
  act(s,id) { if(id==='clearHistory'&&!s.fields.running)s.memory.faultHistory=[]; },
  step(s,dt) {
    const {fields:f,memory:m}=s;
    const index=f.side==='2'?1:0;
    const side=m.sides[index];
    m.airMs=timer(m.airMs,f.air,dt,300000);
    if(f.running===true&&!m.previousRun[index]&&m.qualified[index]&&f.channelA&&f.channelB) {
      m.channels[index]=m.channels[index]==='A'?'B':'A';
      m.qualified[index]=false;
    }
    if(f.running===true&&f.n2>=76&&f.channelA&&f.channelB) m.qualified[index]=true;
    if(!f['channel'+m.channels[index]]&&f['channel'+(m.channels[index]==='A'?'B':'A')]) m.channels[index]=m.channels[index]==='A'?'B':'A';
    m.previousRun[index]=f.running===true;
    const faults=['A','B'].filter(c=>f['channel'+c]===false).map(c=>'EEC '+c).join(' / ');
    if(faults&&faults!==m.activeFault[index]) m.faultHistory=[{engine:index+1,time:s.time,source:faults},...m.faultHistory].slice(0,16);
    m.activeFault[index]=faults;
    const demands=airCommands(f);
    if(f.hmuFault) demands[0]=0;
    if(!f.running) {side.act[0]=0;side.tail[0]=0;}
    if(!f.eec || !f.servo || !f.running) return;
    for(const [index,demand] of demands.entries()) {
      if(demand===null||f[airDevices[index]+'Fault']==='STUCK'||f.hmuFault&&index!==0) continue;
      // Motion rate is a training fixture. The downstream linkage can fail independently.
      if(dt>0) side.act[index]=changeToward(side.act[index]??0,demand,dt/20);
      if(f[airDevices[index]+'Fault']!=='LINK LOST') side.tail[index]=side.act[index];
    }
  },
  meters:[...airDevices.map(x=>({id:x,name:x+' · 指令 / Actuator / 実位置 / '+(x==='LPTACC'?'RVDT A / B':'A / B')})),{id:'p0Display',name:'HPTACC P0 Source'},
    {id:'hptDisplay',name:'HPTACC 流路'},{id:'tbvDisplay',name:'TBV 補正N2区間'},
    {id:'temperatures',name:'T12 / ADIRU・T25'},{id:'channel',name:'Active Channel'},{id:'history',name:'Recent Faults / Fault History'}],
  snapshot(s) {
    const {fields:f,memory:m}=s, index=f.side==='2'?1:0, side=m.sides[index], commands=airCommands(f);
    if(f.hmuFault) commands[0]=0;
    const tatSelected=m.airMs>=300000&&f.tatValid===true&&f.tat!==null;
    const probes=[f.t25,f.t25B].filter(Number.isFinite);
    const t25=probes.length ? probes.reduce((sum,t)=>sum+t,0)/probes.length : f.t25Estimator;
    const lines={};
    airDevices.forEach((id,i)=>{
      const sensor=side.act[i];
      lines[id]=[f.eec?commands[i]:null,sensor,side.tail[i],f.sensorA?sensor:null,f.sensorB&&sensor!==null?sensor+(f.biasB??0):null].map(x=>reading(x,'%')).join(' / ');
    });
    return {...lines,commands,actual:side.tail,actuator:side.act,p0Display:(f.adiru?'ADIRU · ':'EEC P0 Sensor · ')+reading(f.adiru?f.p0:f.eecP0,'psia'),
      temperatures:`${tatSelected?'ADIRU':'T12'} ${reading(tatSelected?f.tat:f.t12,'°C')} · T25 ${reading(t25,'°C')} (${probes.length===2?'平均':probes.length===1?'片側':t25===null?'不明':'教材Estimator'})`,
      channel:f['channel'+m.channels[index]]?m.channels[index]:'—',
      history:m.faultHistory.map(entry=>`ENG ${entry.engine} · ${entry.source} · ${entry.time} ms`).join('\n')||'—',
      hptDisplay:hptaccMode(Math.round(side.tail[0]??0)),tbvDisplay:f.phase==='ACCEL'&&f.cn2>=76&&f.cn2<80?'遷移帯・一意の位置は未確認':side.tail[4]===100?'OPEN':side.tail[4]===0?'CLOSED':'—'};
  },
  nodes:[
    o('EEC A / B・P0','ADIRU P0と内蔵P0からHPTACCの参照元を選択。Feedbackはチャンネル別。','SG 75 p.15–20',(s,d)=>d.p0Display),
    o('HMU / Servo Fuel','燃料駆動と調整される空気を別経路として表示。','SG 75 p.7–8, 25, 33',(s)=>s.fields.servo?'Servo Fuel供給':'供給なし'),
    o('HPTACC','4th／9thのButterfly、PistonとGear、Shroud Supportへの冷却。','SG 75 p.11–20',(s,d)=>d.HPTACC+'\n'+d.hptDisplay),
    o('LPTACC · RVDT A/B','Fan Discharge AirからLPT Caseを冷却。実位置と各RVDTは別の観測点。','SG 75 p.21–28',(s,d)=>d.LPTACC),
    o('VSV・4 Rings','IGVと3段のVane Ring。95% N2で通常Full Open。Overspeed教材は閉側。','SG 75 p.29–36',(s,d)=>d.VSV),
    o('VBV・12 Doors','2 Master＋10 Door。Bellcrank・Actuation Ringの切離しは実DoorとActuatorを分ける。','SG 75 p.37–46',(s,d)=>d.VBV),
    o('TBV','Start時の9th抽気、IdleでClose、加速の76～80%は遷移帯。','SG 75 p.47–54',(s,d)=>d.TBV+'\n'+d.tbvDisplay),
    o('LVDT / RVDT Feedback','A/Bの有効性・偏差を別に観測。Linkage切離し後もActuator側検出は残り得る。','SG 75 p.17, 27, 35, 45, 53',(s)=>'A '+(s.fields.sensorA?'VALID':'失効')+' / B '+(s.fields.sensorB?'VALID':'失効'))
  ],
  routes:[[0,1,'signal',s=>s.fields.eec],[1,2,null,s=>s.fields.servo],[1,3,null,s=>s.fields.servo],[1,4,'shaft',s=>s.fields.servo],
    [1,5,'shaft',s=>s.fields.servo],[1,6,null,s=>s.fields.servo],[6,7,'signal',s=>s.fields.sensorA||s.fields.sensorB]],
  exercises:[
    e('E75-01','HPTACCとP0',{...base},'HPTACCを37%とし、ADIRU P0を無効にして進める。',(s,d)=>d.actual[0]===37&&!s.fields.adiru),
    e('E75-02','LPTACC Servo断',{...base,lpt:60},'一度Valveを進めてからServoを切り、Demandを増やす。',(s,d)=>!s.fields.servo&&d.actual[1]!==null&&d.actual[1]<s.fields.lpt),
    e('E75-03','VSV 95% N2',{...base},'N2を95.0%にしFull Openを確認。',(s,d)=>s.fields.n2===95&&d.actual[2]===100),
    e('E75-04','VBV Linkage切離し',{...base,n1:85},'VBV Link LostとRapid Decelerationを入れ、ActuatorとDoorを比較。',(s,d)=>s.fields.VBVFault==='LINK LOST'&&d.actuator[3]===100&&d.actual[3]!==100),
    e('E75-05','TBV遷移帯',{...base,phase:'START'},'Start/Idleを比べ、ACCELで補正N2 78%とする。',(s,d)=>s.fields.cn2===78&&d.commands[4]===null&&s.fields.phase==='ACCEL')
  ]
});
