import { defineModel, group, sw, sel, num, push, timer, observation as o, exercise as e, reading as r, status } from '../training-kit/model.mjs';

const openClose = val => val ? 'CLOSED' : 'OPEN';
const lamp = val => val ? '点灯' : '消灯';
const sources = ['GPU','APU','IDG1','IDG2'];
const ids = ['EPC','APB','GCB1','GCB2','BTB1','BTB2'];
const contacts = ['NORMAL','STUCK OPEN','STUCK CLOSED','UNKNOWN'];
const eps = power => power ? '給電' : '無給電';
const blank = '—';
const rule = [
  ['ov', (v) => v.volts >= 130, 0], ['uv', (v) => v.volts <= 101, 7000],
  ['ofFast', (v) => v.hz > 435, 35], ['of', (v) => v.hz > 425, 1500],
  ['ufFast', (v) => v.hz < 355, 150], ['uf', (v) => v.hz < 375, 1500],
  ['dp', (v) => v.diff >= 20, 70], ['unbalance', (v) => v.imbalance >= 140, 6300],
  ['overload', (v) => v.amps >= 340, 5100]
];
const sample = (f, src) => ({ volts:f[src+'V'], hz:f[src+'Hz'], diff:f[src+'Diff'], amps:f[src+'Amp'], imbalance:f[src+'Imb'] });
const rotor = (f,m,n) => f['run'+n] === true && f['fire'+n] === false && !m.disconnected[n-1] && f['gcu'+n] === true;
const phaseSense = ['ACTUAL','LOST','UNKNOWN'];
const indicatedPhase = (input,actual) => input==='ACTUAL' ? actual : input==='LOST' ? false : null;
function sourceAvailable(s, source) {
  const { fields:f, memory:m } = s;
  if (source === 'GPU') return f.gpu === true && f.ef === true && f.gpuQuality === true && f.bpcu === true;
  if (source === 'APU') return f.apuRpm >= 95 && f.apuProtected === false && f.agcu === true && !m.trip.APU;
  return rotor(f,m,Number(source[3])) && !m.trip[source];
}
function quality(f, source) {
  const v = sample(f,source);
  return f[source+'Phase'] === true && v.volts > 101 && v.volts < 130 && v.hz >= 375 && v.hz <= 425;
}
function intent(s) {
  const { fields:f, memory:m } = s;
  const dedicated = [1,2].map(n => m.selected[n-1] === 'IDG'+n && sourceAvailable(s,'IDG'+n));
  const central = m.central && sourceAvailable(s,m.central) ? m.central : '';
  const onlyIdg = dedicated.filter(Boolean).length === 1 && !central;
  const tie = [0,1].map(i => {
    if (m.lock[i]) return false;
    if (central) return !dedicated[i] && (m.selected[i] === central || central === 'APU' && m.selected[i] === '');
    return !!(onlyIdg && f.transfer === true);
  });
  return { EPC:central === 'GPU', APB:central === 'APU', GCB1:dedicated[0], GCB2:dedicated[1], BTB1:tie[0], BTB2:tie[1] };
}
function electric(s) {
  const { fields:f, memory:m } = s;
  const command = intent(s);
  const actual = Object.fromEntries(ids.map(id => [id, f[id+'Fault'] === 'STUCK CLOSED' ||
    (f[id+'Fault'] !== 'STUCK OPEN' && command[id])]));
  const feedback = Object.fromEntries(ids.map(id => [id, f[id+'Fault'] === 'UNKNOWN' ? null : actual[id]]));
  const tie = new Set();
  if (actual.EPC && sourceAvailable(s,'GPU')) tie.add('GPU');
  if (actual.APB && sourceAvailable(s,'APU')) tie.add('APU');
  for (const n of [1,2]) if (actual['BTB'+n] && actual['GCB'+n] && sourceAvailable(s,'IDG'+n)) tie.add('IDG'+n);
  const bus = [1,2].map(n => {
    const candidates = new Set(actual['BTB'+n] ? tie : []);
    if (actual['GCB'+n] && sourceAvailable(s,'IDG'+n)) candidates.add('IDG'+n);
    return candidates.size > 1 ? 'CONFLICT' : [...candidates][0] ?? '';
  });
  const ac = bus.map(src => Boolean(src && src !== 'CONFLICT'));
  const r622 = f.transfer === true && ac[0] && !ac[1];
  const r9 = f.transfer === true && (ac[0] || ac[1]) && !(f.approach === true && f.gs === true);
  const tru = [ac[0] && f.tru1 === true, ac[1] && f.tru2 === true, (r622 ? ac[0] : ac[1]) && f.tru3 === true];
  const dc = [tru[0] || (r9 && (tru[1] || tru[2])), tru[1] || tru[2] || (r9 && tru[0])];
  const bat = f.batteryAvailable === true;
  const normal = f.stby === 'AUTO' && ac[0] && dc[0];
  const alternate = f.stby === 'BAT' || (f.stby === 'AUTO' && f.bat === true && !normal);
  const inverter = alternate && bat && f.inverter === true;
  const batteryBus = m.k === 'K2' ? tru[2] : m.k === 'K1' && bat;
  const acStandby = normal || inverter;
  const dcStandby = normal || (alternate && bat);
  const direct = f.air === false && m.service && !ac.every(Boolean) && sourceAvailable(s,'GPU');
  const groundBus = ac.map(v => v || direct);
  const config = f.air === true && bus.includes('APU') && ac.every((v,i) => !v || bus[i] === 'APU');
  const shed = bus.map((src,i) => m.shed[src] || ((m.stages[src] ?? 0) >= (i === 1 ? 1 : 2)) || (src === 'APU' && f.apuShed === true));
  const galley = ac.map((v,i) => v && f.cab === true && !m.configShed && !shed[i] && f.bpcu === true);
  const seats = ac.map((v,i) => v && f.ife === true && f.bpcu === true && !(config && f.apuShed === true) &&
    !m.ifeShed[i]);
  const trWarning = f.tru1 === false || (f.air ? f.tru2 === false && f.tru3 === false : f.tru2 === false || f.tru3 === false);
  const blockCharge = f.fuelPanel === true || f.apuStart === true || f.stby === 'BAT' ||
    (f.stby === 'AUTO' && f.bat === true && !dc[0] && !ac[0]) || f.batHot === true;
  return { command,actual,feedback,bus,ac,r9,r622,tru,dc,bat,normal,alternate,inverter,batteryBus,acStandby,dcStandby,
    hotBattery:bat,switchedHot:bat&&f.bat===true,
    direct,groundBus,config,galley,seats,trWarning,blockCharge };
}

function cautionCauses(s,d) {
  const {fields:f,memory:m}=s;
  return {
    standby:m.lowStandby>=2000,
    rectifier:d.trWarning,
    discharge:m.dischargeLatch>0&&!f.apuStart,
    control:f.air===false&&(!f.spcu||!f.charger||(d.alternate&&!d.inverter)||Object.values(d.feedback).includes(null))
  };
}

function metering(s,d) {
  const {fields:f,memory:m}=s;
  const selected={'GEN1':'IDG1','GEN2':'IDG2','APU GEN':'APU'}[f.acMeter];
  let ac={};
  if (selected&&sourceAvailable(s,selected)) ac=sample(f,selected);
  if (selected==='APU'&&f.apuStart&&f.apuRpm<95) ac={volts:0};
  if ((f.acMeter==='GRD PWR'&&sourceAvailable(s,'GPU'))||(f.acMeter==='INV'&&d.inverter)) ac={volts:115,hz:400};
  if (f.acMeter==='STBY PWR'&&d.acStandby) ac={volts:f.standbyV??115,hz:400};
  const dcSupply={'STBY PWR':d.dcStandby,BAT:d.bat,'BAT BUS':d.batteryBus,TR1:d.tru[0],TR2:d.tru[1],TR3:d.tru[2]};
  const voltage={'STBY PWR':f.standbyDcV??(d.normal?27.5:f.batV),BAT:f.batV,'BAT BUS':m.k==='K1'?f.batV:27.5,TR3:f.tru3V??27.5};
  return { acHz:ac.hz??null,acAmp:ac.amps??null,acV:ac.volts??null,
    dcAmp:f.dcMeter==='BAT'&&d.bat?(m.charge&&d.groundBus[0]&&!d.blockCharge?50:-f.batAmp):null,
    dcV:f.dcMeter==='AUX BAT'&&f.profile==='INT'?f.auxBatV:dcSupply[f.dcMeter]?(voltage[f.dcMeter]??27.5):null };
}

const meters = [['sources','AC Transfer Bus 1 / 2'],['gcb','GCB 1 / 2'],['btb','BTB 1 / 2'],['epc','EPC / APB'],['meter','AC / DC Meter'],
  ['ground','Ground Service AC / DC'],['rectifier','TRU 1 / 2 / 3'],['dc','DC BUS 1 / 2 & R9 / R622'],
  ['battery','Battery Bus · K1 / K2'],['standby','AC / DC Standby'],['groundAvailable','GRD POWER AVAILABLE'],
  ['source1','SOURCE OFF · 1'],['source2','SOURCE OFF · 2'],['transfer1','TRANSFER BUS OFF · 1'],['transfer2','TRANSFER BUS OFF · 2'],
  ['apuOffBus','APU GEN OFF BUS'],['drive1','DRIVE · 1'],['drive2','DRIVE · 2'],['elec','P5-13 ELEC'],['tru','TR UNIT'],
  ['stdWarning','STANDBY PWR OFF'],['discharge','BAT DISCHARGE'],['charger','Charger · CHARGER / BATTERY'],
  ['loads','Galley/Main · IFE/PASS SEAT'],['p7','MASTER CAUTION / ELEC'],['sense','Phase C Sense'],['groundButton','P13 Ground Service'],['protection','Protection / BITE']];

export const model = defineModel({
  database: { name:'training.ata24', store:'sessions', record:'active' },
  id:'electric-power', key:'b737.training.ata24.v1', quantum:5,
  legacyDefaults:{memory:{apuTakeoff:false,acknowledged:[]},fields:{sense1:'ACTUAL',sense2:'ACTUAL',lamp1:true,lamp2:true,auxBatV:null}},
  intro:'電源の利用可否、選択、Breakerの実位置、Busへの到達を追います。地上・無給電から始まり、P5、P13、P19の教材入力で機内給電と地上サービスを比較できます。',
  references:'ATA24 実装仕様書 全7冊 Rev.1.0。各冊のD0～D7・F参照台帳に対応。公称周波数・電圧、電源経路と確認済みの保護条件を使用。U01～U12に残る接点の全組合せ、負荷遮断の段間時刻、充電の温度曲線は教材値または判定保留です。',
  groups:[
    group('P5-13 · Meters / Battery / Galley', sel('profile','機体構成','STANDARD',['STANDARD','INT']),
      sel('dcMeter','DC Meter','STBY PWR',['STBY PWR','BAT BUS','BAT','AUX BAT','TR1','TR2','TR3','TEST']),
      sel('acMeter','AC Meter','STBY PWR',['STBY PWR','GRD PWR','GEN1','APU GEN','GEN2','INV','TEST']),
      sw('batGuard','BAT Guard 開',true), sw('bat','BAT'), sw('cab','CAB/UTIL',true), sw('ife','IFE/PASS SEAT',true)),
    group('P5-5 · Generator Drive / Standby', sw('stbyGuard','STANDBY POWER Guard 開'),
      sel('stby','STANDBY POWER','AUTO',['AUTO','OFF','BAT']), sw('driveGuard1','DRIVE 1 Guard 開'), push('disconnect1','DRIVE 1 DISCONNECT'),
      sw('driveGuard2','DRIVE 2 Guard 開'), push('disconnect2','DRIVE 2 DISCONNECT')),
    group('P5-4 · AC Systems / APU', sw('transferGuard','BUS TRANSFER Guard 開'), sw('transfer','BUS TRANSFER AUTO',true),
      push('gpuOn','GRD PWR ON'),push('gpuOff','GRD PWR OFF'),
      push('gen1On','GEN 1 ON'),push('gen1Off','GEN 1 OFF'),push('apu1On','APU GEN 1 ON'),push('apu1Off','APU GEN 1 OFF'),
      push('apu2On','APU GEN 2 ON'),push('apu2Off','APU GEN 2 OFF'),push('gen2On','GEN 2 ON'),push('gen2Off','GEN 2 OFF')),
    group('P19 · External Power / P13 · Ground Service', sw('gpu','GPU 接続・Feeder給電'),sw('ef','E–F Interlock',true),
      sw('gpuQuality','GPU BPCU許容',true),sw('gpuOverload','GPU 過電流Fixture'),push('groundService','GROUND SERVICE'),sw('fuelPanel','Fueling Station Door Open')),
    group('P7 · Annunciation / Sense',push('cautionReset','MASTER CAUTION RESET'),push('cautionRecall','ELEC System Recall',true),
      sel('sense1','Transfer 1 Phase C Sense','ACTUAL',phaseSense),sel('sense2','Transfer 2 Phase C Sense','ACTUAL',phaseSense),
      sw('lamp1','表示回路 1 有効',true),sw('lamp2','表示回路 2 有効',true)),
    group('機体・ATA境界の訓練入力',sw('air','PSEU Air'),sw('run1','Engine 1・AGB回転'),sw('run2','Engine 2・AGB回転'),
      sw('idle1','Start Lever 1 IDLE'),sw('idle2','Start Lever 2 IDLE'),sw('fire1','Fire 1 PULL'),sw('fire2','Fire 2 PULL'),
      sw('rtl1','DEU 1 Ready to Load'),sw('rtl2','DEU 2 Ready to Load'),num('apuRpm','APU rpm (%)',0,0,110),
      sw('apuProtected','APU Cooldown / Protective Shutdown'),sw('apuStart','APU DC Start'),sw('approach','DFCS Approach'),sw('gs','Glideslope Capture')),
    group('故障・保護・復帰',sw('bpcu','BPCU正常',true),sw('gcu1','GCU 1 正常',true),sw('gcu2','GCU 2 正常',true),sw('agcu','AGCU 正常',true),
      ...ids.map(id=>sel(id+'Fault',id+' 異常','NORMAL',contacts)),num('driveP1','IDG 1 油圧 (psi)',165,0,400),
      num('driveP2','IDG 2 油圧 (psi)',165,0,400),num('driveT1','IDG 1 油温 (°F)',120,0,450),num('driveT2','IDG 2 油温 (°F)',120,0,450),
      num('diode1','IDG 1 Ripple (A)',0,0,30),num('diode2','IDG 2 Ripple (A)',0,0,30),sw('apuDiode','APU Single Diode Fault'),
      push('idgReset1','IDG 1 手動切離し 訓練Reset'),push('idgReset2','IDG 2 手動切離し 訓練Reset'),push('bpcuReset','BPCU 再投入（教材）'),push('nextLoad','過電流の継続サンプル')),
    ...['IDG1','IDG2','APU'].map(src=>group(src+' · 相品質・負荷',num(src+'V','POR (V)',115,0,200),num(src+'Hz','Frequency (Hz)',400,0,500),
      num(src+'Diff','Differential (A)',0,0,350),num(src+'Amp','Phase Load (A)',0,0,500),num(src+'Imb','Unbalance (A)',0,0,500),sw(src+'Phase','Phase Sequence 正常',true))),
    group('DC / Standby / Load Shed',sw('tru1','TRU 1 正常',true),sw('tru2','TRU 2 正常',true),sw('tru3','TRU 3 正常',true),
      num('tru3V','TRU 3 検出電圧 (V) · 空欄はモデル',null,0,45),sw('inverter','Static Inverter 正常',true),sw('spcu','SPCU 正常',true),
      num('standbyV','AC Standby 電圧 · 空欄はモデル',null,0,170),num('standbyDcV','DC Standby 電圧 · 空欄はモデル',null,0,40),
      sw('batteryAvailable','Main Battery 使用可',true),num('batV','Battery (V)',24,0,35),num('batAmp','放電電流 (A)',0,0,250),
      num('auxBatV','INT AUX Battery Fixture (V)',null,0,35),
      sw('batHot','Battery過熱'),sw('charger','Charger正常',true),sw('chargeFinish','充電完了Fixture'),sw('apuShed','APU Load Shed Command'))
  ],
  meters:meters.map(([id,name])=>({id,name})),
  memory:()=>({ selected:['',''],central:'', trip:{APU:false,IDG1:false,IDG2:false}, tripReason:{APU:'',IDG1:'',IDG2:''},
    lock:[false,false], disconnected:[false,false], thermal:[false,false], service:false, quality:[0,0],
    timings:Object.fromEntries(['IDG1','IDG2','APU'].map(src=>[src,Object.fromEntries(rule.map(([n])=>[n,0]))])),
    k:'',kHigh:0,kLow:0, configMs:0,configShed:false, lastCab:true, lastAir:false, autoTried:false, apuTakeoff:false, acknowledged:[],
    shed:{APU:false,IDG1:false,IDG2:false,GPU:false}, ifeShed:[false,false],
    stages:{APU:0,IDG1:0,IDG2:0,GPU:0}, sourceLoad:{APU:0,IDG1:0,IDG2:0},
    charge:false, chargerOff:0, chargeMs:0, discharge:[0,0,0], dischargeLatch:0, recovery:0, lowStandby:0, latest:'' }),
  act(s,id) {
    const {fields:f,memory:m}=s;
    const d=electric(s);
    if (id==='cautionReset') m.acknowledged=Object.entries(cautionCauses(s,d)).filter(([,value])=>value).map(([name])=>name);
    if (id==='cautionRecall'&&!s.held.cautionRecall) m.acknowledged=[];
    function request(source,i) {
      const relevant = i == null ? ids : ['GCB'+(i+1),'BTB'+(i+1)];
      if (relevant.some(k=>d.feedback[k] === null || f[k+'Fault'] === 'STUCK CLOSED')) {
        m.latest = 'Open確認待ち・Close保留';
        return;
      }
      if (!sourceAvailable(s,source)) { m.latest='源が使用不可'; return; }
      if (source === 'GPU') { m.central=source; m.selected=[source,source]; }
      else if (source === 'APU') {
        if (!quality(f,source) || f.EPCFault==='STUCK CLOSED') {m.latest='APB投入保留';return;}
        m.selected=m.selected.map(x=>x==='GPU'?'':x);
        m.selected[i]=source;
        m.central=source;
      } else {
        if (!quality(f,source) || !(f['rtl'+(i+1)] || m.quality[i]>=20000)) {m.latest='RTL／連続品質不足';return;}
        m.selected[i]=source;
        if (m.central==='APU' ? m.selected.every(x=>x.startsWith('IDG')) : !m.selected.includes(m.central)) m.central='';
      }
      m.latest='Open確認 → Close → Bus評価';
    }
    if (id==='gpuOn' && f.air===false) request('GPU');
    if (id==='gpuOff' && m.central==='GPU') { m.selected=m.selected.map(x=>x==='GPU'?'':x); m.central=''; }
    if (id==='groundService' && f.air===false) m.service=!m.service;
    if (id==='bpcuReset' && f.bpcu===true) {
      m.lock=[false,false];
      m.shed.GPU=false;
      m.stages.GPU=0;
      m.ifeShed=[false,false];
    }
    if(id==='nextLoad') {
      for(const src of new Set(d.bus.filter(value=>sources.includes(value)))) {
        const q=m.sourceLoad[src]??0;
        if(src==='GPU' ? f.gpuOverload!==true : q<300000 && !(f[src+'Amp']>=340 && m.timings[src].overload>=5000)) continue;
        m.stages[src]=Math.min(5,m.stages[src]+1);
        const stage=m.stages[src];
        if(stage>=3) d.bus.forEach((active,i)=>{if(active===src)m.ifeShed[i]=true;});
        if(stage>=4) d.bus.forEach((active,i)=>{if(active===src&&(stage===5||i===1))m.lock[i]=true;});
        if(stage===5 && src==='GPU') m.central='';
        if(stage===5 && src!=='GPU') {m.trip[src]=true;m.tripReason[src]='load shed sample';}
      }
    }
    for (const n of [1,2]) {
      const i=n-1;
      if (id==='gen'+n+'Off') {m.selected[i]='';m.trip['IDG'+n]=false;m.tripReason['IDG'+n]='';}
      if (id==='gen'+n+'On') request('IDG'+n,i);
      if (id==='apu'+n+'On') request('APU',i);
      if (id==='apu'+n+'Off') {
        if (m.selected[i]==='APU') m.selected[i]='';
        if (!m.selected.includes('APU')) { if (m.central==='APU') m.central=''; m.trip.APU=false;m.tripReason.APU=''; }
      }
      if (id==='disconnect'+n && f['driveGuard'+n] && f['idle'+n]) m.disconnected[i]=true;
      if (id==='idgReset'+n && f['run'+n]===false && !m.thermal[i]) m.disconnected[i]=false;
    }
  },
  step(s,dt) {
    const {fields:f,memory:m}=s;
    if (f.profile!=='INT' && f.dcMeter==='AUX BAT') f.dcMeter='BAT';
    if (f.stbyGuard!==true && f.stby!=='AUTO') f.stby='AUTO';
    if (f.batGuard!==true) f.bat=true;
    if (f.transferGuard!==true) f.transfer=true;
    for(const n of [1,2]) {
      const i=n-1;
      if(f['driveT'+n]>=363 && rotor(f,m,n)) m.thermal[i]=m.disconnected[i]=true;
      m.quality[i]=timer(m.quality[i],rotor(f,m,n) && quality(f,'IDG'+n),dt,20000);
    }
    for (const src of sources.slice(1)) {
      const sourceReady = src==='APU' ? f.apuRpm>=95 : rotor(f,m,Number(src[3]));
      if (!sourceReady) {
        for (const [id] of rule) m.timings[src][id]=0;
        continue;
      }
      const v=sample(f,src);
      for (const [name,test,delay] of rule) {
        if (src==='APU' && name==='unbalance') continue;
        const target=src==='APU' && name==='of' ? 1501 : delay;
        const condition=Object.values(v).every(Number.isFinite) && test(v);
        m.timings[src][name]=timer(m.timings[src][name],condition,dt,target);
        if (!m.trip[src] && condition && m.timings[src][name]>=target) {m.trip[src]=true;m.tripReason[src]=name;}
      }
      if (src.startsWith('IDG') && f['diode'+src[3]]>=5) {m.trip[src]=true;m.tripReason[src]='diode';}
    }
    if (f.air===false) { m.autoTried=false; m.apuTakeoff=false; }
    if (f.air===true && m.lastAir===false) {
      m.apuTakeoff=m.central==='APU' && m.selected.every(src=>src==='APU'||src==='') && m.selected.includes('APU');
    }
    if(f.air===true && m.apuTakeoff && m.central==='APU' && !sourceAvailable(s,'APU') && !m.autoTried) {
      m.autoTried=true;
      m.central='';
      m.selected=[1,2].map(n=>sourceAvailable(s,'IDG'+n) && quality(f,'IDG'+n) && f['BTB'+n+'Fault']==='NORMAL'?'IDG'+n:'');
    }
    m.lastAir=f.air;
    const d=electric(s);
    const volts=f.tru3V ?? (d.tru[2]?27.5:0);
    m.kHigh=timer(m.kHigh,volts>18 && f.bat===true && f.stby!=='BAT',dt,150);
    m.kLow=timer(m.kLow,volts<18 && f.bat===true,dt,100);
    if(f.stby==='BAT') m.k='K1';
    else if(!f.bat) m.k='';
    else if(m.kHigh>=150) m.k='K2';
    else if(m.kLow>=100) m.k='K1';
    m.configMs=timer(m.configMs,d.config,dt,100);
    if(m.configMs>=100) m.configShed=true;
    if(d.ac.every(Boolean) && new Set(d.bus).size>1) m.configShed=false;
    if(f.cab===true && m.lastCab===false && !d.config) {
      m.configShed=false;
      for(const k of sources) {
        m.shed[k]=false;
        if(m.stages[k]<3) m.stages[k]=0;
      }
    }
    m.lastCab=f.cab;
    for(const src of sources.slice(1)) {
      const amps=f[src+'Amp'];
      m.sourceLoad[src]=timer(m.sourceLoad[src],d.bus.includes(src)&&amps>=274,dt,300000);
      if(d.bus.includes(src)&&m.timings[src].overload>=5000) m.shed[src]=true;
      if(m.sourceLoad[src]>=300000&&m.stages[src]===0) m.stages[src]=1;
    }
    m.lowStandby=timer(m.lowStandby,(f.standbyV ?? (d.acStandby ?115:0))<=100 ||
      (f.standbyDcV ?? (d.dcStandby?24:0))<=17.5,dt,2000);
    const levels=[[5,95000],[15,25000],[100,1200]];
    levels.forEach(([a,ms],i)=> {
      m.discharge[i]=timer(m.discharge[i],d.bat&&f.batAmp>=a,dt,ms);
      if(m.discharge[i]>=ms) m.dischargeLatch=Math.max(m.dischargeLatch,a);
    });
    m.recovery=timer(m.recovery,m.dischargeLatch>0 && f.batAmp<m.dischargeLatch,dt,1000);
    if(m.recovery>=1000) m.dischargeLatch=0;
    if(!d.groundBus[0]) m.chargerOff=Math.min(1000,m.chargerOff+dt);
    else {
      if((m.chargerOff>=1000 || f.batV<=23) && !d.blockCharge && f.charger===true) m.charge=true;
      m.chargerOff=0;
    }
    if(m.charge && d.groundBus[0] && !d.blockCharge) m.chargeMs=Math.min(4500000,m.chargeMs+dt);
    if(d.blockCharge || f.chargeFinish===true || m.chargeMs>=4500000) m.charge=false;
    const causes=cautionCauses(s,d);
    m.acknowledged=m.acknowledged.filter(name=>causes[name]);
  },
  snapshot(s) {
    const {fields:f,memory:m}=s;
    const d=electric(s);
    const supply=src=>src?(src==='CONFLICT'?'競合':src):'無給電';
    const meterWindows=metering(s,d);
    const annunciatorPower=d.dc.map((bus,i)=>(bus||d.batteryBus) && f['lamp'+(i+1)]===true);
    const sense=d.ac.map((ac,i)=>indicatedPhase(f['sense'+(i+1)],ac));
    const sourceDemand=m.selected.map((selected,i)=>!selected||d.bus[i]!==selected);
    const source1=annunciatorPower[0] && sourceDemand[0];
    const source2=annunciatorPower[1] && sourceDemand[1];
    const stdWarning=m.lowStandby>=2000;
    const discharge=m.dischargeLatch>0;
    const drive=n=>lamp(f['run'+n]===true && ((f['driveP'+n]!==null&&f['driveP'+n]<165) || m.disconnected[n-1] || m.tripReason['IDG'+n].startsWith('uf')));
    const elec=f.air===false&&(!f.spcu || !f.charger || (d.alternate && !d.inverter) || Object.values(d.feedback).includes(null));
    return { ...d, sources:d.bus.map(supply).join(' / '), selection:m.selected.slice(), sourceDemand, annunciatorPower,
      gcb:[d.actual.GCB1,d.actual.GCB2].map(openClose).join(' / '), btb:[d.actual.BTB1,d.actual.BTB2].map(openClose).join(' / '),
      epc:[d.actual.EPC,d.actual.APB].map(openClose).join(' / '), ground:d.groundBus.map(eps).join(' / ')+' · DC '+(d.dc[0]?'DC BUS 1':d.direct?'HOT BAT BUS':blank),
      meterWindows,meter:[r(meterWindows.acV,'V'),r(meterWindows.acHz,'Hz'),r(meterWindows.dcV,'V')].join(' · '),
      rectifier:d.tru.map(eps).join(' / '), dc:d.dc.map(eps).join(' / ')+' · '+[d.r9,d.r622].map(openClose).join(' / '),
      battery:eps(d.batteryBus)+' · '+(m.k||'両方 OPEN'), standby:[eps(d.acStandby),eps(d.dcStandby),d.normal?'NORMAL':d.alternate?'ALTERNATE':'OFF'].join(' / '),
      groundAvailable:lamp(sourceAvailable(s,'GPU')), source1:lamp(source1),source2:lamp(source2),
      transfer1:lamp(annunciatorPower[0]&&sense[0]===false),transfer2:lamp(annunciatorPower[1]&&sense[1]===false),
      apuOffBus:lamp(sourceAvailable(s,'APU')&&!d.actual.APB), drive1:drive(1),drive2:drive(2), elec:lamp(elec),
      tru:lamp(d.trWarning),stdWarning:lamp(stdWarning),discharge:lamp(discharge),
      charger: !d.groundBus[0]?'入力なし':f.charger===false?'CHARGER OFF / BATTERY ON':f.batHot?'CHARGER ON / BATTERY OFF':m.charge?'CHARGE · 50 A':'TR · 27.5 V',
      loads:d.galley.map(eps).join(' / ')+' · '+d.seats.map(eps).join(' / '),
      p7:lamp(annunciatorPower.some(Boolean)&&(Boolean(s.held.cautionRecall)||
        Object.entries(cautionCauses(s,d)).some(([name,value])=>value&&!m.acknowledged.includes(name)))),
      sense:sense.map((value,i)=>`${i+1}: actual ${eps(d.ac[i])} / sense ${value===null?'不明':eps(value)} / 表示 ${eps(annunciatorPower[i])}`).join(' ｜ '),
      groundButton:lamp(d.direct),
      protection:[...Object.entries(m.stages).filter(([,v])=>v).map(([k,v])=>k+' LOAD SHED '+v), ...Object.entries(m.tripReason).filter(([,v])=>v).map(([k,v])=>k+' '+v), f.apuDiode?'APU MAINT':'',m.latest].filter(Boolean).join(' · ')||blank };
  },
  nodes:[
    o('P19 GPU → EPC','Feeder、E–F、BPCU品質とEPCを独立評価。Direct ServiceはEPCを閉じない。','ATA24 01–04 · D1-08/F4-04',(s,d)=>d.groundAvailable+' · '+d.epc),
    o('APU → APB','95% RTL、AGCU／SCU GCR、励磁とAPB位置。地上／空中の負荷は配電へ。','ATA24 03–06 · D3-17/D3-27',(s,d)=>d.apuOffBus),
    o('IDG → GCB','AGB → CSD → PMG → GCU → Exciter → Main Generator → POR。油路と励磁・出力を別に確認。','ATA24 03 · D2-09/D3-11',(s,d)=>d.gcb+' · '+d.protection),
    o('BTB / AC Transfer','Tie Busで到達できる源を評価。両IDG分割時は両BTB開。競合を表示。','ATA24 04 · D3-25/D3-28',(s,d)=>d.sources+' · '+d.btb),
    o('TRU / R9 / R622','TRU3のAC AlternateとDC側Tieは別条件。Approach＋G/SはR9を開く。','ATA24 03–05 · F4-04',(s,d)=>d.rectifier+' · '+d.dc),
    o('Battery / K1 / K2','18Vで保持。TRU3とBatteryは択一。INTは補助Batteryを備える教材プロファイル。','ATA24 04 · D5-09/F5-09',(s,d)=>d.battery),
    o('SPCU / Inverter','通常経路とBattery Alternate、AC/DCを個別に見る。','ATA24 03–06 · F6-06',(s,d)=>d.standby),
    o('P13 Ground Service','各側Transfer BusまたはGPU直結。Flight Deckの選択と独立。','ATA24 02–05 · D0-04/F4-04',(s,d)=>d.ground),
    o('Load / P7 / BITE','Galley/MainとIFE分離。SOURCE OFF、TRANSFER BUS OFF、ELECや保護を比較。','ATA24 05–07 · D7-06/D7-07',(s,d)=>d.loads+' · '+d.protection)
  ],
  routes:[[0,3,null,(s,d)=>d.actual.EPC],[1,3,null,(s,d)=>d.actual.APB],[2,3,null,(s,d)=>d.actual.GCB1||d.actual.GCB2],
    [3,4,null,(s,d)=>d.ac.some(Boolean)],[4,5,null,(s,d)=>d.batteryBus],[5,6,null,(s,d)=>d.alternate],
    [4,6,null,(s,d)=>d.normal],[0,7,'return',(s,d)=>d.direct],[3,8,null,(s,d)=>d.ac.some(Boolean)]],
  exercises:[
    e('E01','GPU投入',{},'GPUを接続しGRD PWR ON。両側のSourceを確認。',(s,d)=>d.bus.every(x=>x==='GPU')),
    e('E02','P13 Direct Service',{gpu:true},'P13を押し、GROUND SERVICEとEPCを比較。',(s,d)=>d.direct&&!d.actual.EPC),
    e('E03','APUとIDGの分割',{apuRpm:95,run1:true,rtl1:true},'APU GENの後にGEN 1を投入。',(s,d)=>d.bus[0]==='IDG1'&&d.bus[1]==='APU'),
    e('E04','RTLと連続20秒',{run1:true},'RTLなしで品質正常を20秒保持しGEN 1 ON。',(s,d)=>d.actual.GCB1&&s.memory.quality[0]>=20000),
    e('E05','Auto Close',{apuRpm:95,run1:true,run2:true},'APUからの給電を確立してAirへ変更。その後にAPU RTLを失わせ、左右GCBの一度限りの自動投入を観測。',(s,d)=>s.memory.autoTried&&d.actual.GCB1&&d.actual.GCB2),
    e('E06','BUS TRANSFER OFF',{run2:true,rtl2:true,air:true},'GEN 2投入後、Guardを開いてBUS TRANSFER OFF。',(s,d)=>d.bus[1]==='IDG2'&&!d.ac[0]&&!d.r9),
    e('E07','Standby Battery',{bat:true},'STANDBY AUTOで通常源を失った場合を確認。K1を確認するため0.10秒送る。',(s,d)=>d.alternate&&d.acStandby&&d.batteryBus),
    e('E08','INT構成',{bat:true},'INTを選び、Battery Alternateと装備の差を確認。',(s,d)=>s.fields.profile==='INT'&&d.alternate),
    e('E09','Meter Selector',{bat:true},'DC MeterをBATにして電圧を確認。',(s,d)=>s.fields.dcMeter==='BAT'&&d.meter.includes('24 V')),
    e('E10','Sourceと実給電',{run1:true,run2:true,rtl1:true,rtl2:true,air:true},'両GEN投入後、Engine 1回転を止める。',(s,d)=>d.source1==='点灯'&&d.transfer1==='消灯'),
    e('E11','DRIVE Disconnect',{run1:true,idle1:true},'Guardを開いてDISCONNECT。低油圧描写と異なる機械状態を確認。',s=>s.memory.disconnected[0]),
    e('E12','IDG低電圧の7秒',{run1:true,rtl1:true},'IDG1 PORを101Vとし7秒進める。',s=>s.memory.tripReason.IDG1==='uv'),
    e('E13','APU Diode',{apuRpm:95},'APU投入後、単一Diode故障で発電継続とAPU MAINTを比較。',(s,d)=>s.fields.apuDiode&&d.actual.APB),
    e('E14','EPCと品質',{gpu:true},'GRD PWR投入後E–Fを切り、Feeder入力とEPCを比較。',(s,d)=>s.fields.gpu&&!d.actual.EPC&&!s.fields.ef),
    e('E15','TR UNIT地空差',{air:true},'飛行中にTRU 2と3をともに故障とする。',(s,d)=>!s.fields.tru2&&!s.fields.tru3&&d.tru==='点灯'),
    e('E16','18V判定保持',{bat:true,tru3V:18.1},'0.15秒でK2を確立し、18Vに戻す。',s=>s.fields.tru3V===18&&s.memory.k==='K2'),
    e('E17','Standby監視',{bat:true},'AC Standby低電圧を2秒保持。',(s,d)=>d.stdWarning==='点灯'),
    e('E18','充電抑止',{gpu:true,batV:22},'GPUまたはP13給電で充電を観察後、Fueling Doorを開く。',(s,d)=>d.groundBus[0]&&d.blockCharge&&!s.memory.charge),
    e('E19','BAT DISCHARGE',{bat:true,batAmp:100,apuStart:true},'1.2秒後にBAT DISCHARGEを比較。',(s,d)=>d.discharge==='点灯'),
    e('E20','APU負荷',{air:true,apuRpm:95},'APUのみ給電してConfiguration Shed後にCommandを追加。',(s,d)=>s.memory.configShed&&d.seats.every(v=>!v)),
    e('E21','過電流保護',{run1:true,rtl1:true},'IDG1を給電し340Aで5.1秒。',s=>s.memory.tripReason.IDG1==='overload'),
    e('E22','BPCU Fail-Safe',{gpu:true},'GPU投入後にBPCU異常。',(s,d)=>s.fields.bpcu===false&&!d.actual.EPC)
  ]
});
