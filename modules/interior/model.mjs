import { defineModel, group, sel, num, sw, push, and, or, not, compare, observation as o, exercise as e, reading, status } from '../training-kit/model.mjs';

const lamp = value => value===null?'不明':value?'点灯':'消灯';
function circuit(s) {
  const {fields:f,memory:m} = s;
  const auto=and(f.emergency==='ARM',compare(f.busVoltage,v=>v<=12));
  const command=or(f.emergency==='ON',f.attendant==='ON',auto);
  const charging=and(f.emergency!==null&&f.emergency!=='ON',f.attendant==='NORMAL',compare(f.busVoltage,v=>v>12));
  const fasten=and(f.signPower,or(f.oxygenRelay,f.belts==='ON',and(f.belts==='AUTO',or(f.flapsNotUp,f.gearDown))));
  const galley=and(f.cabUtil,not(f.loadShed),f.galleyPower);
  return { command, charging, actual:and(command,f.emergencyBattery), fasten, galley, reading:and(f.psuPower,f.readingSwitch),
    signNoSmoking:f.signPower, oxygenRelay:f.oxygenRelay, oxygenMask:m.mask, generator:m.generator, cabinCall:and(f.psuPower,m.call),
    lowWater:compare(f.water,q=>q<=25) };
}
export const model = defineModel({
  id:'interior',key:'b737.training.interior.v1',
  intro:'Cabin機材構成、PSU、Passenger Signs、非常灯とGalleyの電源を観察します。No Smokingは指定教材機材の表示です。',
  references:'QSG-001-S I25／I33／I35／I38 · SG 25-20 D2-06、33-25 D2-08、33-51 D5-08、35-00 D0-01。水・廃液の容量と動特性、実機Oxygen自動展開条件は未検証。酸素・水は明示した教材入力。',
  groups:[group('Cabin Profile / PSU',sel('profile','Cabin configuration','DOM',['DOM','INT']),sw('psuPower','PSU 給電',true),sw('readingSwitch','READING LIGHT'),
    push('call','Cabin Call'),push('callReset','Call 確認'),sw('pa','PA 音声入力 fixture'),sw('gasper','Gasper 空気供給 fixture')),
    group('Passenger Signs',sel('belts','FASTEN SEAT BELT','AUTO',['OFF','AUTO','ON']),sw('flapsNotUp','TE FLAPS NOT UP'),sw('gearDown','Gear Lever DOWN',true),
      sw('signPower','Sign Power',true),sw('oxygenRelay','Oxygen indication relay')),
    group('Emergency Lights',sel('emergency','P5 EMERGENCY LIGHTS','ARM',['OFF','ARM','ON']),sel('attendant','ATTENDANT','NORMAL',['NORMAL','ON']),
      num('busVoltage','DC BUS 1 (V)',28,0,35),sw('emergencyBattery','Emergency Battery 使用可',true)),
    group('Galley / Oxygen / Waterの訓練入力',sw('cabUtil','CAB/UTIL ON',true),sw('loadShed','ATA 24 Load Shed'),sw('galleyPower','Galley給電可',true),
      sw('crewOxygen','Crew gaseous oxygen fixture',true),push('maskDeploy','Passenger Mask Door fixture'),push('generatorStart','Passenger Generator fixture'),
      num('water','Potable Water Fixture (%)',100,0,100),sw('waterHeat','Water Heater fixture'),sw('waste','Waste tank status fixture'))],
  memory:()=>({mask:false,generator:false,call:false}),
  act(s,id) {
    if(id==='maskDeploy')s.memory.mask=true;
    if(id==='generatorStart'&&s.memory.mask)s.memory.generator=true;
    if(id==='call'&&s.fields.psuPower)s.memory.call=true;
    if(id==='callReset')s.memory.call=false;
  },
  step() {},
  meters:[['seats','Cabin profile'],['psu','PSU / PA / Gasper'],['pass','Passenger Signs'],['emg','Emergency Lights / Power'],
    ['charger','Emergency Battery Charge'],['galleyDisplay','Galley Power'],['o2','Crew / Passenger Oxygen'],['waterDisplay','Potable Water / Waste']].map(([id,name])=>({id,name})),
  snapshot(s) {
    const f=s.fields,d=circuit(s);
    return {...d,seats:f.profile==='DOM'?'DOM 165 · Class J 20 / Economy 145':f.profile==='INT'?'INT 144 · Business 12 / Economy 132':'不明',
      psu:`READING ${lamp(d.reading)} · CALL ${lamp(d.cabinCall)} · PA ${status(f.pa)} · GASPER ${status(f.gasper)}`,
      pass:`FASTEN SEAT BELT ${lamp(d.fasten)} · NO SMOKING ${lamp(d.signNoSmoking)}`,
      emg:`要求 ${status(d.command)} · 実表示 ${lamp(d.actual)} · NOT ARMED ${lamp(and(compare(f.emergency,x=>x!=='ARM'),compare(f.busVoltage,v=>v>12)))}`,
      charger:status(d.charging),galleyDisplay:`CAB/UTIL ${status(f.cabUtil)} · 給電 ${status(d.galley)}`,
      o2:`CREW GAS ${status(f.crewOxygen)} · PASSENGER MASK ${status(d.oxygenMask)} · GENERATOR ${status(d.generator)}`,
      waterDisplay:`${reading(f.water,'%')} · HEAT ${status(f.waterHeat)} · WASTE Fixture ${status(f.waste)}`};
  },
  nodes:[o('Cabin Configuration','DOM/INTは提供教材の装備であり、座席位置・機番は未確定。','QSG I25-01 · SG 00-00 D0-01',(s,d)=>d.seats),
    o('PSU / PA / Gasper','照明・Call・空気を分離。','QSG I25-02 · 25-20 D2-06',(s,d)=>d.psu),
    o('Passenger Signs','Flap、Gear Lever、Oxygen Relayの状態。','QSG I33-01 · 33-25 D2-08',(s,d)=>d.pass),
    o('P5 / Attendant Switch','AttendantはP5 OFFでもON。','QSG I33-02 · 33-51 D5-08',(s,d)=>d.emg),
    o('Emergency Battery','充電と蓄電池からの出力は別。','QSG I33-03 · 33-51 D5-08',(s,d)=>d.charger),
    o('Emergency Lights','CommandとBattery有効性の双方を参照。','QSG I33-02 · 33-51 D5-09',(s,d)=>d.emg),
    o('Galley / Load Shed','CAB/UTIL ONでもLoad Shedで無給電。','QSG I25-03 · 25-30 D3-02',(s,d)=>d.galleyDisplay),
    o('Independent Oxygen','Crew GasとPassenger Generatorを分け、展開は手動Fixture。','QSG I35-01 · 35-00 D0-01',(s,d)=>d.o2,'SIMULATED'),
    o('Water / Waste','容量・加熱時間・放出条件は資料保留。','QSG I38-01 · 38-00 D0-01',(s,d)=>d.waterDisplay,'SIMULATED')],
  routes:[[0,1,'signal'],[1,2,'signal',(s,d)=>d.fasten],[3,5,'signal',(s,d)=>d.command],[4,5,'power',(s,d)=>d.actual],
    [7,2,'signal',(s,d)=>d.oxygenRelay]],
  exercises:[e('I25-03','Galley Load Shed',{},'CAB/UTILをONのままLoad Shedを選択。',(s,d)=>s.fields.cabUtil===true&&s.fields.loadShed===true&&d.galley===false),
    e('I33-02','Emergency Light Auto',{busVoltage:12.1},'ARMで12 Vまで下げ、蓄電池からの点灯を確認。',(s,d)=>s.fields.busVoltage===12&&d.actual===true),
    e('I33-03','Emergency Light Charging',{emergency:'OFF'},'P5 OFFで充電を確認し、ATTENDANT ONで点灯と充電停止を観察。',(s,d)=>s.fields.attendant==='ON'&&d.actual===true&&d.charging===false)]
});
