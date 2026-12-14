import { defineModel, group, sw, sel, num, push, and, or, not, compare, timer, observation as o, exercise as e, status, reading } from '../training-kit/model.mjs';

const cabinDoors=['L FWD ENTRY','L AFT ENTRY','R FWD SERVICE','R AFT SERVICE'];
const overwing=['L FWD OVERWING','L AFT OVERWING','R FWD OVERWING','R AFT OVERWING'];
const other=['FWD CARGO','AFT CARGO','FWD ACCESS','E/E','REFUELING','APU COWL','RAM AIR PANEL','FLT DK DOOR','CAPT NO. 2','FO NO. 2'];
const doorIds=[...cabinDoors,...overwing,...other];
const stages=['CLOSED / LATCHED','UNLATCHED','COCKED','FULL OPEN'];
const axisList=['STA','BL','WL','WING STATION','WING BL','V/STAB STATION','H/STAB BL','V/STAB WL'];
const zone=['100 · LOWER FUSELAGE','200 · UPPER FUSELAGE','300 · EMPENNAGE','400 · POWERPLANT','500 · LEFT WING','600 · RIGHT WING','700 · LANDING GEAR','800 · DOORS'];
const detectTypes=['NORMAL','CLOSED','OPEN','UNKNOWN'];
const light=(v)=>v===null?'不明':v?'点灯':'消灯';
const doorState=()=>({stage:0,slide:'STOWED',held:false});
const makeDoors=()=>Object.fromEntries(doorIds.map(id=>[id,doorState()]));
const latch=(value,override)=>override==='UNKNOWN'?null:override==='CLOSED'?true:override==='OPEN'?false:value;
const inputSide=(f,n)=>and(f['idle'+n], f['deu'+n]===true?f['eecRun'+n]:f['deu'+n]===false?compare(f['n2'+n],x=>x>50):null);
function read(s) {
  const {fields:f,memory:m}=s;
  const selected=m.doors[f.door]??m.doors[cabinDoors[0]];
  const selectedWing=overwing.indexOf(f.door);
  const closed=cabinDoors.map((id)=>latch(m.doors[id].stage===0,f.door===id?f.sensor:'NORMAL'));
  const min=closed.filter(x=>x===true).length,max=min+closed.filter(x=>x===null).length;
  const count=f.closedCount===null?(min>=3?true:max<3?false:null):f.closedCount>=3;
  const run=[inputSide(f,1),inputSide(f,2)];
  const relay=run.map((v,i)=>and(v,f['relay'+(i+1)]));
  const cmd=and(count,or(...run),or(f.air,and(compare(f.tra1,x=>x>53),compare(f.tra2,x=>x>53))));
  const power=and(f.r742,f.lockPower,or(...relay));
  const wings=overwing.map((id,i)=>{
    const actual=f.door===id&&f.pawlFault==='LOCKED'?true:f.door===id&&f.pawlFault==='UNLOCKED'?false:
      and(cmd,power,m.doors[id].stage===0);
    const fb=latch(actual,f.door===id?f.lockSensor:'NORMAL');
    const close1=latch(m.doors[id].stage===0,f.door===id?f.closed1:'NORMAL');
    const close2=latch(m.doors[id].stage===0,f.door===id?f.closed2:'NORMAL');
    return { actual,fb,close1,close2,request:or(not(close1),not(close2),m.lockMs[i]>=1500) };
  });
  const normalWarning=doorIds.slice(0,12).filter(id=>!overwing.includes(id)).map(id=>not(latch(m.doors[id].stage===0,f.door===id?f.sensor:'NORMAL')));
  const doorWarning=or(...normalWarning,...wings.map(x=>x.request));
  const access=and(f.access,f.accessPower);
  const powerRelease=access===true&&(m.request==='RELEASE' || (s.held.unlock&&m.unlockMs<45000));
  const strikeCmd=and(access,!powerRelease);
  const strike=f.strike==='LOCKED'?true:f.strike==='UNLOCKED'?false:strikeCmd;
  const strikeSense=latch(strike,f.strikeSensor);
  const deckWarning=and(access,strikeCmd,not(strikeSense));
  const caution=and(f.lampPower,or(doorWarning,m.pseu));
  return {selected,selectedWing,closed,count,run,relay,cmd,power,wings,doorWarning,access,powerRelease,strikeCmd,strike,strikeSense,deckWarning,caution};
}
const windowId=id=>id==='CAPT NO. 2'||id==='FO NO. 2';
const equipment=id=>['FWD ACCESS','E/E','REFUELING','APU COWL','RAM AIR PANEL'].includes(id);
const isOpenable=f=>and(compare(f.air,x=>!x),compare(f.diff,x=>x===0));

const loadDescriptions={
  'NONE':'静置状態',
  'PRESSURE':'Seal → Stop Pin / Pad → Frame。胴体はSkinからFrame／Stringerへ。',
  'WING':'Winglet／翼面 → Wing Box → Wing Root → 胴体。',
  'ENGINE':'Thrust / Weight → Mount → Pylon → Wing Box。',
  'TAIL':'Rudder／Elevator → Stabilizer Box → 胴体。'
};
export const model=defineModel({
  id:'structure-general',key:'b737.training.structure-general.v1',airframe:true,
  intro:'機体全体図とMajor Zoneから、座標、材料、荷重、Door・Window、警報をたどります。差圧と機械位置、Lock指令と実位置、検出と表示はそれぞれ別に観察できます。',
  references:'Structure General 01–07の出典台帳 G1–G5・M1–M2・D/E/C/V/K/L/F/T/W/Y。08はDoor部材、Flight Lock、Door Warning、非常脱出の一般分類、EntryとCowlingの観察項目の補助資料。認証条件や整備手順への外挿は対象外。U01～U08、指定版AOMや機番別表示差は未確認。',
  groups:[
    group('ATA 00 / 50–57 · 機体・荷重',
      sel('zone','Major Zone',zone[0],zone),sel('axis','座標軸','STA',axisList),sel('view','視点','LEFT',['LEFT','RIGHT','TOP','BOTTOM','SECTION']),
      sel('load','荷重ケース','NONE',Object.keys(loadDescriptions)),
      sel('component','材料・構成','RADOME',['RADOME','FAN COWL','THRUST REVERSER','WINGLET','PRESSURE BULKHEAD','WING BOX','EMPENNAGE','DRY BAY','SURGE TANK','WINDOW','PYLON']),
      sel('window','窓の断面','NO. 1',['NO. 1','NO. 2','NO. 3','CABIN'])),
    group('ATA 52 / 56 · Door・Window',sel('door','対象','L FWD ENTRY',doorIds),sel('handle','操作視点','INSIDE',['INSIDE','OUTSIDE']),
      push('forward','開方向の次段階'),push('back','閉方向の次段階'),push('hold','Open Hold 解放'),push('slide','Slide ARM / STOW'),
      push('trigger','No. 2 TRIGGER',true),push('caution','MASTER CAUTION RESET')),
    group('P8 / Access System 模擬要求',sw('access','FLIGHT DECK ACCESS SYSTEM NORM',true),
      sw('accessPower','Access 28 V DC',true),sw('deadbolt','Mechanical Deadbolt'),
      push('doorbell','Doorbell 模擬'),push('request','認証済み模擬要求'),push('unlock','UNLKD',true),push('deny','DENY'),
      num('delay','教材Access Delay (s)',30,30,60),num('denyMins','教材Deny Delay (min)',30,5,30),
      num('panelDiff','有効差圧 (psid)',0,0,2),push('panelReset','Decompression Panel 教材Reset')),
    group('PSEU / EEC / ATA31–32 境界入力',sw('air','Air mode'),num('diff','Cabin 差圧 (psid)',0,0,10),
      num('tra1','TRA 1 (°)',0,0,90),num('tra2','TRA 2 (°)',0,0,90),num('n21','N2 1 (%)',0,0,115),num('n22','N2 2 (%)',0,0,115),
      sw('idle1','Start Lever 1 IDLE'),sw('idle2','Start Lever 2 IDLE'),sw('deu1','DEU Run 1 有効',true),sw('deu2','DEU Run 2 有効',true),
      sw('eecRun1','DEU Engine Run 1'),sw('eecRun2','DEU Engine Run 2'),sw('relay1','R737電源',true),sw('relay2','R738電源',true),
      sw('r742','R742正常',true),sw('lockPower','Flight Lock給電',true),sw('lampPower','P5/P7電源',true),
      num('closedCount','4枚の閉検出数 Fixture · 空欄は実検出',null,0,4)),
    group('故障注入 · 機構 / 検出 / 構造',sw('jam','選択Doorの機構固着'),sel('sensor','選択Door Latch検出','NORMAL',detectTypes),
      sel('closed1','Overwing前Closed Switch','NORMAL',detectTypes),sel('closed2','Overwing後Closed Switch','NORMAL',detectTypes),
      sel('lockSensor','Overwing Lock検出','NORMAL',detectTypes),sel('pawlFault','Flight Lock機構固着','NORMAL',['NORMAL','LOCKED','UNLOCKED']),
      sel('strike','Strike固着','NORMAL',['NORMAL','LOCKED','UNLOCKED']),sel('strikeSensor','Strike Microswitch','NORMAL',detectTypes),
      sw('windowLatch','No. 2 Open Latch / Trigger故障'),sw('panelFault','Pressure Release Latch固着'),sw('paneLoss','Outer Paneの荷重支持喪失'),
      sw('breather','Breather Hole閉塞'),sw('defog','Window Heat給電',true),sw('sealLoss','Seal機能低下'),sw('structureDamage','選択部材損傷'),
      sw('pylonLine','Pylon Line機能喪失'),sw('sectionRelease','Section 48 Blowout Release fixture'),sw('counterbalance','Counterbalance / Snubber異常'))
  ],
  memory:()=>({ doors:makeDoors(), lockMs:[0,0,0,0], groundMs:0,pseu:false, ack:false,previousCaution:false,
    request:'IDLE', requestMs:0, denyMs:0, unlockMs:0, chime:0, panel:false, last:'', actions:0 }),
  act(s,id) {
    const {fields:f,memory:m}=s,d=read(s);
    const selected=f.door??cabinDoors[0];
    const item=m.doors[selected];
    if(id==='forward') {
      if(f.jam){m.last='機構固着・実位置保持';return;}
      if(isOpenable(f)!==true){m.last='空中・差圧あり・不明の操作は判定保留';return;}
      if(d.selectedWing>=0&&d.wings[d.selectedWing].actual!==false){m.last='Flight Lock 解除未成立';return;}
      if(selected==='FLT DK DOOR'&&(d.strike!==false||f.deadbolt===true)){m.last='Strike / Deadbolt';return;}
      if(windowId(selected)&&f.handle==='OUTSIDE'&&selected==='CAPT NO. 2'){m.last='外側操作はFO側を選択';return;}
      if(windowId(selected)&&item.stage===0&&!s.held.trigger){m.last='TRIGGER が必要';return;}
      item.stage=Math.min(3,item.stage+1);
      item.held=item.stage===3&&!(windowId(selected)&&f.windowLatch)&&!f.counterbalance;
      if(item.stage===3&&item.slide==='ARMED') item.slide='DEPLOYED';
      m.actions+=1;
      m.last=windowId(selected)?['','Inboard','Aft','Open Latch'][item.stage]:
        item.stage===1?'Latch Roller離脱':item.stage===2?'Cocked / Stops離脱':'Full Open';
    }
    if(id==='hold') item.held=false;
    if(id==='back') {
      if(f.jam||item.held){m.last='Open Hold解放、または固着を確認';return;}
      if(windowId(selected)&&item.stage===1&&f.windowLatch){m.last='Trigger Bolt故障';return;}
      item.stage=Math.max(0,item.stage-1);
      m.last=item.stage===0?'Closed / Latched':'閉位置へ復帰中';
      m.actions+=1;
    }
    if(id==='slide'&&cabinDoors.includes(selected)&&item.stage===0&&item.slide!=='DEPLOYED') item.slide=item.slide==='STOWED'?'ARMED':'STOWED';
    if(id==='caution') m.ack=true;
    if(id==='doorbell'&&d.access===true) m.chime=1000;
    if(id==='request'&&d.access===true&&m.request==='IDLE'&&m.denyMs===0){m.request='WAIT';m.requestMs=0;}
    if(id==='deny'&&m.request==='WAIT') {m.request='IDLE';m.requestMs=0;m.denyMs=(f.denyMins??30)*60000;}
    if(id==='unlock'&&!s.held.unlock) m.unlockMs=0;
    if(id==='panelReset'&&(f.panelDiff??0)<.5)m.panel=false;
  },
  step(s,dt) {
    const {fields:f,memory:m}=s;
    if(f.closedCount!==null&&!Number.isInteger(f.closedCount)) f.closedCount=null;
    const d=read(s);
    m.groundMs=timer(m.groundMs,f.air===false,dt,30000);
    d.wings.forEach((w,i)=>{
      m.lockMs[i]=timer(m.lockMs[i],d.cmd===true&&w.fb===false,dt,1500);
      if(m.groundMs>=30000&&f.tra1!==null&&f.tra2!==null&&f.tra1<53&&f.tra2<53&&d.cmd===false&&w.fb===true) m.pseu=true;
    });
    if(d.access!==true) {m.request='IDLE';m.requestMs=0;}
    if(m.request==='WAIT'||m.request==='RELEASE') {
      const limit=m.request==='WAIT'?(f.delay??30)*1000:5000;
      m.requestMs+=dt;
      if(m.requestMs>=limit) {m.request=m.request==='WAIT'?'RELEASE':'IDLE';m.requestMs=0;}
    }
    m.denyMs=Math.max(0,m.denyMs-dt);
    m.chime=Math.max(0,m.chime-dt);
    m.unlockMs=timer(m.unlockMs,Boolean(s.held.unlock),dt,45000);
    if(f.panelDiff>=.5&&!f.panelFault) m.panel=true;
    const caution=read(s).caution;
    if(caution===true&&m.previousCaution!==true) m.ack=false;
    m.previousCaution=caution;
  },
  meters:[['location','主要Zone・座標'],['loadLine','荷重経路'],['material','材料／断面'],['doorState','位置・ラッチ・検出'],
    ['slide','Slide / Open Hold'],['lock','Flight Lock 指令 / Actual / Detected'],['runSignal','Engine Run / R737 / R738'],
    ['ow','OVERWING · 選択側'],['equip','EQUIP'],['cargo','CARGO / Cargo light'],['doors','DOORS'],['pseu','PSEU / OVERHEAD'],
    ['master','MASTER CAUTION'],['access','FLT DK DOOR / Strike'],['unlk','AUTO UNLK'],['fail','LOCK FAIL'],
    ['pressure','Pressure Release / Section 48'],['effect','故障の観察点']].map(([id,name])=>({id,name})),
  snapshot(s) {
    const {fields:f,memory:m}=s,d=read(s);
    const selected=d.selected;
    const wing=d.selectedWing>=0?d.wings[d.selectedWing]:d.wings[0];
    const equip=or(...['FWD ACCESS','E/E'].map(id=>not(latch(m.doors[id].stage===0,f.door===id?f.sensor:'NORMAL'))));
    const cargo=or(...['FWD CARGO','AFT CARGO'].map(id=>not(latch(m.doors[id].stage===0,f.door===id?f.sensor:'NORMAL'))));
    const structural={'RADOME':'Fiberglass','FAN COWL':'Aluminium','THRUST REVERSER':'Graphite','WINGLET':'Graphite / Fiberglass',
      'PRESSURE BULKHEAD':'圧力境界','WING BOX':'Spar / Rib / Skin','EMPENNAGE':'Stabilizer Box','DRY BAY':'Surge Tank Outboard',
      'SURGE TANK':'Wing vent / Tank','WINDOW':'Pane / Seal','PYLON':'Engine-to-Wing Strut'};
    const windowLoad=f.window==='NO. 3'?(f.paneLoss?'Inner Pane Fail-Safe':'Outer Pane'):f.window==='CABIN'?
      (f.paneLoss?'Middle Pane Fail-Safe':'Outer Pane'):'Inner Glass / Structural Vinyl';
    const error=[f.sealLoss?'Seal 気密低下':null,f.breather?'Breather 均圧経路なし':null,f.defog===false?'Window Heat 無給電':null,
      f.structureDamage?'選択部材の荷重経路を再確認':null,f.pylonLine?'Pylon Line 供給なし':null,f.counterbalance?'開補助・減速異常':null,m.last].filter(Boolean);
    return {...d,location:[f.zone,f.axis,f.view].join(' · '),loadLine:loadDescriptions[f.load]??'不明',
      material:(structural[f.component]??'—')+' · '+windowLoad,
      doorState:(f.door??'—')+' · '+stages[selected.stage]+' · '+(latch(selected.stage===0,f.sensor)===true?'検出 LATCHED':latch(selected.stage===0,f.sensor)===false?'検出 NOT LATCHED':'検出不明'),
      slide:selected.slide+(selected.held?' / HOLD':'')+(f.door==='REFUELING'&&selected.stage>0?' · Door Flood / Fuel Quantity制御許可':''),
      lock:[d.cmd,wing.actual,wing.fb].map(x=>x===null?'不明':x?'LOCKED':'UNLOCKED').join(' / '),
      runSignal:[...d.run,...d.relay].map(status).join(' / '),ow:light(and(f.lampPower,wing.request)),
      equip:light(and(f.lampPower,equip)),cargo:light(and(f.lampPower,cargo))+' / '+status(and(not(f.air),cargo)),
      doors:light(and(f.lampPower,d.doorWarning)),pseu:light(and(f.lampPower,m.pseu)),master:light(and(d.caution,!m.ack)),
      access:(d.strike===true?'RED / LOCKED':d.access===false?'電源・選択を確認':d.strike===false?'GREEN / RELEASED':'不明')+
        (m.request==='WAIT'?' · AMBER / WAIT':m.chime>0?' · CHIME':'')+(f.deadbolt?' · DEADBOLT':''),
      unlk:m.request==='WAIT'?'点滅':'消灯',fail:light(d.deckWarning),pressure:[m.panel?'PANEL RELEASED':'CLOSED',f.sectionRelease?'SEC 48 RELEASE':'SEC 48保持'].join(' / '),
      effect:error.join(' · ')||'—' };
  },
  nodes:[
    o('00 Major Zones','100/200胴体、300尾翼、400Powerplant、500/600翼、700脚、800Door。外形例 39.5 m × 35.7 m、全高12.6 m。','Structure 01–03 · G1/G3',(s,d)=>d.location),
    o('00 STA / BL / WL','STAは前後、BLは機軸から左右、WLは水平基準から高さ。翼・尾翼の基準軸を別に扱う。','Structure 03 · G2',(s,d)=>d.location),
    o('50 / 51 Materials','Graphiteは3舵・T/R Half、FiberglassはRadome等、混合はWinglet。Fan Cowl SkinはAluminium。','Structure 03 · M1/M2',(s,d)=>d.material),
    o('52 Entry / Service','Plug Type、Gates、Guide、Hinge Arm。無与圧のLatchと与圧時のStop/Pad荷重を区別。','Structure 02–04 · D1/D2/V4・08',(s,d)=>d.doorState),
    o('52 Overwing','Vent Panel、Lock Roller、Stop Fittings、Counterbalance、SnubberとHinge Lock。Flight Lockとは別の保持点。','Structure 02–06 · E1–E4/L3/L4・08',(s,d)=>d.lock),
    o('52 Cargo / Access','Cargo Hinge・Latch、FWD ACCESS/E/EのEQUIP共有、P15 Refuel、APU Cowl・Ram Air Panel。','Structure 03–05 · C1/V1–V4',(s,d)=>d.cargo+' · '+d.equip),
    o('52 Door Warning / PSEU','Latch検出・前後のClosed SwitchからP5 Amber／DOORS。LOCK不一致1.5秒、Ground 30秒は別枝。','Structure 04–06 · L1–L4・08',(s,d)=>d.doors+' · '+d.pseu),
    o('52 Flight Deck Access','認証済み模擬要求を入力。Solenoid、Strike、Deadbolt、Release Panelを個別観察。','Structure 02–06 · K1–K4',(s,d)=>d.access+' · '+d.pressure),
    o('53 Fuselage','Semi-monocoque。Skin、Frame／Stringer、Floor Beam、Pressure Bulkhead。RadomeのLightning Diverter。','Structure 03/06 · F1/G4',(s,d)=>d.loadLine),
    o('54 Nacelle / Pylon','Mount→Strut→Wing、Nacelle Fairing、Fuel・Electrical・Hydraulic・PneumaticのLineは荷重経路と独立。','Structure 03/05 · P1・08',(s,d)=>d.loadLine),
    o('55 Stabilizer','Spar・Rib・SkinのBox。Elevator／Rudderの力は結合を経て胴体へ。垂直尾翼の座標原点はBody Crown Line。','Structure 03 · T1',(s,d)=>d.location),
    o('56 Window / Fail-Safe','No.1/2のInner Glass／Structural Vinyl、No.3のInner、CabinのMiddle Paneへの代替。No.2のみSliding。','Structure 02–06 · W1–W4',(s,d)=>d.material),
    o('57 Wing / Access','Wing Box、Dry Bay、Surge Tank、Rear Spar、Access PanelとWinglet。翼固有のStationを使う。','Structure 03 · Y1/Y2',(s,d)=>d.material),
    o('Section 48 Blowout','Aft Pressure Bulkhead後方。図示荷重の範囲は圧力に換算せず、Releaseの有無を観察。','Structure 06–07 · V1/G4',(s,d)=>d.pressure),
    o('Exit分類・観察項目','補足資料は出口型式・配置、Door機構、Flight Lock、Warning、Cowl支持の監査観点。型式別定員や実機整備可否の判定は対象外。','Structure General 08 · pp.1–16',null)
  ],
  routes:[[0,1,'signal'],[2,8,'shaft'],[3,6,'signal',(s,d)=>d.doorWarning===true],[4,6,'signal',(s,d)=>d.cmd===true],
    [5,6,'signal'],[6,7,'signal'],[8,9,'shaft',s=>s.fields.load==='ENGINE'],[9,12,'shaft',s=>s.fields.load==='ENGINE'||s.fields.load==='WING'],
    [8,10,'shaft',s=>s.fields.load==='TAIL'],[8,13,'signal',s=>s.fields.sectionRelease],[11,14,'signal']],
  exercises:[
    e('E01','座標とZone',{},'400または800を選び、座標軸を切り替える。',s=>s.fields.zone.includes('400')||s.fields.zone.includes('800')),
    e('E02','材料選択',{},'Wingletを選び材料を確認。',(s,d)=>s.fields.component==='WINGLET'&&d.material.includes('Graphite / Fiberglass')),
    e('E03','差圧荷重',{},'PRESSUREでSealからStop / Padへの経路を見る。',s=>s.fields.load==='PRESSURE'),
    e('E04','主翼と尾翼',{},'DRY BAYを翼下面の視点から選択。',s=>s.fields.component==='DRY BAY'&&s.fields.view==='BOTTOM'),
    e('E05','Entry開保持',{},'選んだEntryの開方向を3段階。ENTRY系警報を比較。',(s,d)=>d.selected.stage===3&&d.selected.held),
    e('E06','Overwing', {door:overwing[0]},'Ground・Unlockedで全開までの機構を確認。',(s,d)=>d.selected.stage===3&&d.ow==='点灯'),
    e('E07','CargoとEQUIP',{door:'FWD ACCESS'},'Forward AccessをUnlatchしてEQUIPを確認。',(s,d)=>d.equip==='点灯'),
    e('E08','Refueling Site',{door:'REFUELING'},'Refueling Doorを開き許可を観察。',(s,d)=>d.slide.includes('Fuel Quantity')),
    e('E09','Lock数とTRA',{tra1:54,tra2:54,idle1:true,eecRun1:true,closedCount:2},'閉枚数を3へ。',(s,d)=>d.cmd===true),
    e('E10','TRAとN2境界',{tra1:53.1,tra2:53.1,idle1:true,deu1:false,n21:50},'N2を50.1%に変更。',(s,d)=>d.cmd===true),
    e('E11','Lock不一致1.5秒',{door:overwing[0],air:true,idle1:true,eecRun1:true,pawlFault:'UNLOCKED'},'1,500 msで点灯を確認。',(s,d)=>s.memory.lockMs[0]===1500&&d.ow==='点灯'),
    e('E12','地上PSEU 30秒',{door:overwing[0],pawlFault:'LOCKED'},'30秒進めGround枝を確認。',s=>s.memory.pseu),
    e('E13','ラッチ検出固着',{sensor:'CLOSED'},'実DoorをUnlatchし検出との差を見る。',(s,d)=>d.selected.stage===1&&d.doorWarning===false),
    e('E14','Flight Deck Door',{door:'FLT DK DOOR'},'認証済み模擬要求後30秒でRelease窓を確認。',(s,d)=>s.memory.request==='RELEASE'&&d.strike===false),
    e('E15','差圧Release',{},'有効差圧を0.50 psidにする。',s=>s.memory.panel),
    e('E16','No.2窓',{door:'CAPT NO. 2'},'Triggerを押したまま最初の段階、その後AftとOpen Latch。',(s,d)=>d.selected.stage===3),
    e('E17','Fail-Safe Pane',{window:'NO. 3'},'Outer Paneの荷重支持を失わせる。',(s,d)=>d.material.includes('Inner Pane Fail-Safe')),
    e('E18','Section 48',{},'Section 48 Release FixtureでAft Pressure Bulkhead後方の保護経路を確認。',s=>s.fields.sectionRelease)
  ]
});
