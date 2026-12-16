import { defineModel, group, sel, sw, num, push, and, or, not, compare, clamp, timer, observation as o, exercise as e, status, reading } from '../training-kit/model.mjs';

const lamps = condition => condition === null ? '不明' : condition ? '点灯' : '消灯';
const valve = (value,fault) => fault === 'OPEN' ? true : fault === 'CLOSED' ? false : value;
const pos = value => value === null ? '不明' : value ? 'OPEN' : 'CLOSED';
const failures=['NORMAL','OPEN','CLOSED'];
const pack=['OFF','AUTO','HIGH'];
const engine = n=>group('Engine '+n+' · 5th / 9th / BAR / Precooler',
  sw('available'+n,'Engine 抽気可能'), num('low'+n,'5th Stage (psig)',0,0,300),num('high'+n,'9th Stage (psig)',0,0,300),
  num('inlet'+n,'BAR 入口 (psi)',80,0,300),num('outTemp'+n,'Precooler出口 (°F)',390,-40,600),
  sw('fire'+n,'Engine Fire UP'),sw('start'+n,'Start Valve OPEN'),sw('bleedDC'+n,'BAR DC制御給電',true),
  sw('wing'+n,'Wing Anti-Ice Ground'),sel('prsovFault'+n,'PRSOV固着','NORMAL',failures),
  sel('pcvFault'+n,'Precooler Control Valve','NORMAL',failures),sw('checkFault'+n,'5th Check Stuck Open'));

function build(s) {
  const { fields:f,memory:m }=s;
  const cmdIso = f.isolation === 'OPEN' ? true : f.isolation === 'CLOSE' ? false :
    or(compare(f.packL, x=>x==='OFF'),compare(f.packR, x=>x==='OFF'),not(f.bleed1),not(f.bleed2));
  const iso = valve(f.ac === true ? cmdIso : m.iso,f.isoFault);
  const altitudeAllowed=compare(f.altitude,z=>z<18000);
  const apuCommand=and(f.apuBleed,not(f.apuFire),not(f.apuCooldown),compare(f.apuRpm,rpm=>rpm>=95),f.apuAltSource==='ADIRU' ? altitudeAllowed :
    f.apuAltSource==='P2' ? compare(f.altitude,z=>z<(f.apuDescending ? 19000 : 21000)) : null);
  const operatingLimit=compare(f.altitude,z=>z<=(f.apuGen ? 10000 : 17000));
  const apu = valve(and(apuCommand,f.apuSource), f.apuFault);
  const sides=[1,2].map((n,i)=>{
    const temp=f['outTemp'+n], low=f['low'+n], high=f['high'+n];
    const hasEngine=f['available'+n];
    const stage=hasEngine===false?'NONE':hasEngine===null||low===null||high===null?'不明':low>=32||high>=110?(low>0?'5th':'NONE'):high>0?'9th':low>0?'5th':'NONE';
    const command=and(f['bleed'+n],not(f['fire'+n]),not(f['start'+n]),!m.trip[i]);
    const available=stage==='不明'?null:stage!=='NONE';
    const bleed=valve(and(m.bar[i],available),f['prsovFault'+n]);
    const limiting=temp==null?null:clamp((temp-450)/40,0,1);
    const cold=temp==null?null:clamp((temp-390)/50,0,1);
    const precooler=f['pcvFault'+n]==='OPEN'?1:f['pcvFault'+n]==='CLOSED'?0:f.air===false&&f['wing'+n]===true?1:cold;
    const sourcePressure=bleed===null?null:!bleed||available===false?0:stage==='9th'?Math.min(42,32,high):Math.min(42,low);
    return {stage,command,bleed,limiting,precooler,sourcePressure,reverse:f['checkFault'+n]===true&&stage==='9th'&&high>low};
  });
  const apuPressure=apu===null?null:apu&&f.apuSource ? f.apuPressure : 0;
  const groundPressure=f.groundSupply===true&&f.air===false?f.groundPressure:0;
  const incoming = [apuPressure,groundPressure].map((value,i)=>value===null||sides[i].sourcePressure===null?null:Math.max(value,sides[i].sourcePressure));
  const ducts=incoming.map((value,i)=>{
    let computed=value;
    if(iso===true && !incoming.includes(null)) computed=Math.max(...incoming);
    if(iso===null && incoming[0]!==incoming[1]) computed=null;
    const ownLeak=f[i===0?'leakL':'leakR']===true;
    const oppositeLeak=iso===true && f[i===0?'leakR':'leakL']===true;
    return computed===null?null:computed*(ownLeak?.25:oppositeLeak?.70:1);
  });
  const dual=and(f.ac,apu,or(f.bleed1,and(f.bleed2,iso)));
  const test=and(f.detectorAC,Boolean(s.held.test),m.testMs>=5000);
  const logicalWing=[and(f.detectorAC,f.detectorL),and(f.detectorAC,f.detectorR)];
  const wing=logicalWing.map(v=>or(v,test));
  return {sides,cmdIso,iso,apu,apuCommand,dual,wing,logicalWing,test,ducts,incoming,groundPressure,apuPressure,operatingLimit};
}
export const model=defineModel({
  database: { name:'training.ata36.v1', store:'sessions', record:'active' },
  id:'pneumatic-power',key:'b737.training.ata36.v1',
  legacyDefaults:{fields:{apuAltSource:'ADIRU',apuDescending:false,apuGen:false,apuRpm:95,apuCooldown:false},memory:{testMs:0}},
  intro:'エンジン・APU・地上空気の供給をP5-10から切り替えます。BAR、PRSOV、Isolation Valve、左・右Ductを選び、操作、実位置、圧力、警報を見比べます。',
  references:'ATA21/36/75 第1〜7冊のATA 36を採用。SG 36 p.11–74。110 psiの等号、温度センサーの公差、OVHT TESTの実回路は未確認。機体モデルのDuct損失と漏れは定性的な教材値です。',
  groups:[
    group('P5-10 · Air Conditioning / Bleed Air',sw('recircL','L RECIRC FAN AUTO',true), sw('recircR','R RECIRC FAN AUTO',true),
      sel('packL','L PACK','OFF',pack),sel('isolation','ISOLATION VALVE','AUTO',['CLOSE','AUTO','OPEN']),sel('packR','R PACK','OFF',pack),
      {...push('test','OVHT TEST',true),transient:true},push('reset','TRIP RESET'),sw('bleed1','1 BLEED'),sw('apuBleed','APU BLEED'),sw('bleed2','2 BLEED')),
    engine(1),engine(2),
    group('他ATA入力・Duct故障',sw('air','PSEU Air'),num('altitude','高度 (ft)',0,-1000,45000),sw('ac','AC Indicator / Isolation 給電',true),
      sw('apuSource','APU供給有'),num('apuPressure','APU供給 (psig)',40,0,80),sw('apuFire','APU Fire'),
      sel('apuAltSource','BAV 高度信号','ADIRU',['ADIRU','P2']),sw('apuDescending','P2 高度下降'),sw('apuGen','APU GEN 併用（運用範囲）'),
      num('apuRpm','APU RPM (%)',95,0,110),sw('apuCooldown','APU Cool Down'),
      sel('apuFault','APU Bleed Valve固着','NORMAL',failures),sw('groundSupply','地上Pneumatic接続'),
      num('groundPressure','Ground source (psig)',35,0,80),sel('isoFault','Isolation Valve固着','NORMAL',failures),
      sw('packActualL','L FCSOV実位置（境界入力）'),sw('packActualR','R FCSOV実位置（境界入力）'),
      sw('leakL','L Duct 漏れ'),sw('leakR','R Duct 漏れ'),sw('detectorAC','ATA26 Detector AC',true),
      sw('detectorL','L Detector反応'),sw('detectorR','R Detector反応'),sw('txL','L Transmitter 28 V・信号',true),sw('txR','R Transmitter 28 V・信号',true))
  ],
  memory:()=>({bar:[false,false],trip:[false,false],iso:true,testMs:0}),
  act(s,id) {
    if(id==='test') s.memory.testMs=0;
    if(id==='reset') for(const n of [1,2]) {
      const f=s.fields;
      if(f['inlet'+n]!==null && f['outTemp'+n]!==null && f['inlet'+n]<220 && f['outTemp'+n]<=490) s.memory.trip[n-1]=false;
    }
  },
  step(s,dt) {
    const {fields:f,memory:m}=s;
    m.testMs=timer(m.testMs,f.detectorAC===true&&Boolean(s.held.test),dt,5000);
    for(const n of [1,2]) {
      if(f['inlet'+n]>=220||f['outTemp'+n]>490) m.trip[n-1]=true;
    }
    const d=build(s);
    for(const n of [1,2]) if(f['bleedDC'+n]===true) m.bar[n-1]=d.sides[n-1].command;
    if(f.ac===true) m.iso=d.iso;
  },
  meters:[
    ['ductL','DUCT PRESS · L'],['ductR','DUCT PRESS · R'],['stages','抽気Stage · 1 / 2'],['bars','BAR 指令 / Solenoid'],
    ['isolation','ISOLATION 指令・実位置'],['act','PRSOV / APU 実位置'],['pcv','Precooler / 450°F制限'],
    ['dualBleed','DUAL BLEED'],['tripL','BLEED TRIP OFF · L'],['tripR','BLEED TRIP OFF · R'],['wingL','WING-BODY OVERHEAT · L'],
    ['wingR','WING-BODY OVERHEAT · R'],['caution','MASTER CAUTION / AIR COND'],['testDisplay','ATA26 OVHT TEST'],['apuLimit','APU 運用範囲とBAV']
  ].map(([id,name])=>({id,name})),
  snapshot(s) {
    const d=build(s), f=s.fields;
    return {...d,ductL:f.ac===true&&f.txL===true?reading(d.ducts[0],'psi'):'—',ductR:f.ac===true&&f.txR===true?reading(d.ducts[1],'psi'):'—',
      stages:d.sides.map(x=>x.stage).join(' / '), bars:d.sides.map((x,i)=>pos(x.command)+' / '+pos(s.memory.bar[i])).join(' · '),
      isolation:pos(d.cmdIso)+' / '+pos(d.iso),act:[...d.sides.map(x=>x.bleed),d.apu].map(pos).join(' / '),
      pcv:d.sides.map(x=>reading(x.precooler===null?null:100*x.precooler,'%')+' · '+reading(x.limiting===null?null:100*x.limiting,'%')).join(' / '),
      dualBleed:lamps(d.dual),tripL:lamps(and(f.ac,s.memory.trip[0])),tripR:lamps(and(f.ac,s.memory.trip[1])),
      wingL:lamps(d.wing[0]),wingR:lamps(d.wing[1]),caution:lamps(or(and(f.ac,...[or(...s.memory.trip)]),...d.wing)),
      testDisplay:`${s.memory.testMs} ms · ${lamps(d.test)}`,
      apuLimit:`SG36／APU単独17,000 ft・併用10,000 ft ${status(d.operatingLimit)} ｜ SG49 ${f.apuAltSource ?? '不明'} ${pos(d.apuCommand)}` };
  },
  nodes:[
    o('5th Check / 9th Stage','5thは逆止、9thはHigh Stage Valve。9th下流32、PRSOV下流42 psigは異なる検出点。','SG 36 p.13–29',(s,d)=>d.stages),
    o('BAR / PRSOV','Fire、Start、BLEED、Tripが閉要求。DC断でSolenoidは保持し、圧力は供給空気に依存。','SG 36 p.25–37',(s,d)=>d.bars),
    o('Precooler / PCV','390～440°FのFan Airと450～490°Fの流量制限を分離。','SG 36 p.39–49',(s,d)=>d.pcv),
    o('APU / Left Manifold','APUは左側へ、Ground Connectorは右側へ供給。逆止弁で逆流を防ぐ。','SG 36 p.52, 63–68',(s,d)=>reading(d.apuPressure,'psi')),
    o('Isolation Valve','AUTOはPACK・BLEEDのスイッチ位置で決まる。FCSOVの実位置は別境界。','SG 36 p.51, 59–62',(s,d)=>d.isolation),
    o('Ground / Right Duct','地上コネクターと右Duct、漏洩とDetector電源は独立。','SG 36 p.53, 57',(s,d)=>d.ductR),
    o('DUAL BLEED','APU実位置とENG BLEEDスイッチを用いる。','SG 36 p.67–68',(s,d)=>d.dualBleed),
    o('L/R Duct Transmitters','各28VとIndicator 115Vを個別に扱う。欠測は空白の代わりに—で示す。','SG 36 p.70–74',(s,d)=>d.ductL+' · '+d.ductR),
    o('Leak / Protection','Duct圧低下はDetector表示から独立。温度490°F超またはBAR入口220 psiでTrip保持。','SG 36 p.29–35, 53–57',(s,d)=>d.tripL+' / '+d.tripR)
  ],
  routes:[[0,1,null,(s,d)=>d.sides.some(x=>x.bleed)],[1,2,null,(s,d)=>d.sides.some(x=>x.bleed)],[2,4,null,(s,d)=>d.ducts.some(x=>x>0)],
    [3,4,null,(s,d)=>d.apu===true],[4,5,null,(s,d)=>d.iso===true],[4,6,'signal',(s,d)=>d.dual===true],[5,7,'signal',(s,d)=>d.ducts[1]>0],
    [7,8,'signal',(s,d)=>d.wing.some(Boolean)]],
  exercises:[
    e('E36-01','抽気Stage',{available1:true,bleed1:true,high1:70,isolation:'CLOSE'},'5th入力を42、9thを110 psiより上にして5thへの切替を確認。',(s,d)=>d.sides[0].stage==='5th'),
    e('E36-02','AUTO Isolation',{bleed1:true,bleed2:true,packL:'AUTO',packR:'AUTO'},'右FCSOV実位置とR PACK OFFを比較。',(s,d)=>s.fields.packR==='OFF'&&d.iso===true),
    e('E36-03','DUAL BLEED',{apuSource:true,apuBleed:true,bleed2:true,isolation:'CLOSE'},'IsolationをOPEN、APUをOFF指令にし、固着OPENで点灯が残ることを確認。',(s,d)=>!s.fields.apuBleed&&d.dual===true),
    e('E36-04','Protection / Reset',{available1:true,bleed1:true,low1:45},'490°F超でTrip。温度を下げてTRIP RESET。',(s,d)=>s.journal.some(x=>x.label.includes('TRIP RESET'))&&!s.memory.trip[0]&&d.sides[0].bleed===true),
    e('E36-05','Start / Fire / Power',{available1:true,bleed1:true,low1:45},'Start ValveをOPEN。BAR閉とTrip未成立を確認。',(s,d)=>s.fields.start1===true&&d.sides[0].bleed===false&&!s.memory.trip[0]),
    e('E36-06','漏れ・計器の分離',{available1:true,bleed1:true,low1:45,groundSupply:true,isolation:'CLOSE'},'右Leakを入れDetector電源と右Transmittersを無効にする。',(s,d)=>d.ducts[1]>0&&d.ducts[1]<s.fields.groundPressure&&d.ductR==='—'&&!d.wing[1])
  ]
});
