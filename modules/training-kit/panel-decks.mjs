const svgNs = 'http://www.w3.org/2000/svg';
const create = (tag, text, className) => {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
};

function section(host, title, reference) {
  const panel = create('section',null,'panel-plate');
  const heading = create('h3',title);
  panel.append(heading);
  const note = create('p',reference,'panel-basis');
  host.append(panel, note);
  return panel;
}

function buttons(host, label, field, options, commands) {
  const control = create('fieldset',null,'panel-selector');
  control.append(create('legend',label));
  const inputs = options.map(option => {
    const [text,value] = Array.isArray(option) ? option : [option,option];
    const button = create('button',text);
    button.type='button';
    button.setAttribute('aria-label',`${label} ${text}`);
    button.dataset.faceControl=field;
    button.onclick=()=>commands.set(field,value);
    control.append(button);
    return [button,value];
  });
  host.append(control);
  return state=>{
    for (const [button,value] of inputs) button.setAttribute('aria-pressed',String(state.fields[field]===value));
  };
}

function momentary(host,label,id,commands,hold=false) {
  const el=create('button',label);
  el.type='button';el.dataset.faceControl=id;
  host.append(el);
  if (!hold) { el.onclick=()=>commands.act(id,true);return; }
  const begin=()=>commands.act(id,true),end=()=>commands.act(id,false);
  el.onpointerdown=event=>{if(event.button===0){el.setPointerCapture(event.pointerId);begin();}};
  el.onpointerup=el.onpointercancel=el.onlostpointercapture=el.onblur=end;
  el.onpointermove=event=>{
    const r=el.getBoundingClientRect();
    if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)end();
  };
  el.onkeydown=event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();if(!event.repeat)begin();}};
  el.onkeyup=event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();end();}};
  el.onclick=event=>{if(event.detail===0){begin();end();}};
  commands.release(end);
}

function windows(host, matrix) {
  const grid = create('div', null, 'plate-windows');
  grid.style.setProperty('--columns',matrix[0].length);
  host.append(grid);
  return matrix.flat().map(entry=>{
    if(!entry){grid.append(create('span'));return null;}
    const [id,label,color='amber']=entry;
    const el=create('span',label,'plate-window');
    el.dataset.window=id;
    el.dataset.color=color;
    grid.append(el);
    return [id,el,label];
  }).filter(Boolean);
}
function displayWindows(items, read) {
  for(const [id,el,label] of items) {
    const state=read(id);
    const lit=state===true||state==='点灯'||state==='点滅';
    el.dataset.active=String(lit);
    el.setAttribute('aria-label',`${label} ${lit?'点灯':state===null?'不明':'消灯'}`);
  }
}

function exterior(host,commands) {
  const p5 = section(host,'P5 FORWARD · DOOR WARNING','Structure 09-01／02 · SG F6-01 / AOM 52');
  const doorWindows = windows(p5,[
    [null,['L FWD ENTRY','FWD ENTRY'],['R FWD SERVICE','FWD SERVICE'],null],
    [null,['L FWD OVERWING','LEFT FWD OVERWING'],['R FWD OVERWING','RIGHT FWD OVERWING'],['FWD CARGO','FWD CARGO']],
    [['EQUIP','EQUIP'],['L AFT OVERWING','LEFT AFT OVERWING'],['R AFT OVERWING','RIGHT AFT OVERWING'],['AFT CARGO','AFT CARGO']],
    [null,['L AFT ENTRY','AFT ENTRY'],['R AFT SERVICE','AFT SERVICE'],null]
  ]);
  const p5aft=section(host,'P5 AFT','SG F6-01');
  const aft=windows(p5aft,[[['pseu','PSEU']]]);
  const heat=section(host,'P5 · WINDOW HEAT','Structure 11-04 · ATA30 / AOM 3.20');
  const panes=[['LFwd','L FWD'],['RForward','R FWD'],['LSide','L SIDE'],['RSide','R SIDE']];
  const heatLights=windows(heat,[panes.map(([id,label])=>[id+'Overheat',label+' OVERHEAT']),
    panes.map(([id,label])=>[id+'On',label+' ON','green'])]);
  const heatControls=panes.map(([id,label])=>buttons(heat,label,'heat'+id,[['OFF',false],['ON',true]],commands));
  const heatStatus=create('output',null,'panel-basis');heat.append(heatStatus);
  const p7=section(host,'P7 · MASTER CAUTION','Structure 09-04 · SG F0-15 / AOM 31');
  momentary(p7,'MASTER CAUTION · L','caution',commands);
  const p7lights=windows(p7,[[['anti','ANTI-ICE'],['eng','ENG']], [['hyd','HYD'],['p7Overhead','OVERHEAD']], [['p7Doors','DOORS'],['air','AIR COND']]]);
  momentary(p7,'SYSTEM ANNUNCIATOR RECALL','recall',commands,true);
  momentary(p7,'MASTER CAUTION · R','caution',commands);
  const p8=section(host,'P8 · FLT DK DOOR','Structure 09-05／06 · SG D5-09 / F5-06');
  const p8lights=windows(p8,[[['fail','LOCK FAIL']],[['unlk','AUTO UNLK']]]);
  momentary(p8,'PUSH · UNLKD','unlock',commands,true);
  p8.append(create('span','AUTO','selector-mark'));
  momentary(p8,'DENY','deny',commands);
  const mechanism=section(host,'DOOR / WINDOW MECHANISM','Structure 10 · 模式図と実位置の教材表示');
  const svg=(tag,attrs={})=>{
    const el=document.createElementNS(svgNs,tag);
    for(const [name,val] of Object.entries(attrs))el.setAttribute(name,val);
    return el;
  };
  const diagram=svg('svg',{viewBox:'0 0 360 118',role:'img','aria-label':'機構の位置と固定枠'});
  const frame=svg('path',{d:'M60 20H150V100H60Z M155 27H222M155 93H222',class:'mechanism-frame'});
  const actual=svg('rect',{x:62,y:22,width:86,height:76,rx:7,class:'mechanism-actual'});
  const pivot=svg('circle',{cx:150,cy:61,r:6,class:'mechanism-pivot'});
  diagram.append(frame,actual,pivot);
  const detail=create('output');mechanism.append(diagram,detail);
  return (state,d)=>{
    const read=id=>d[id]??false;
    displayWindows(doorWindows,id=>state.fields.lampPower&&d.doorLamps[id]);
    displayWindows([...aft,...p8lights],read);
    displayWindows(heatLights,id=>id.endsWith('On')?d.windowHeat[id.slice(0,-2)].onLamp:d.windowHeat[id.slice(0,-8)].overheatLamp);
    heatControls.forEach(draw=>draw(state));
    heatStatus.textContent=panes.map(([id,label])=>label+' '+d.windowHeat[id].reason).join(' ｜ ');
    displayWindows(p7lights,id=>state.held.recall&&state.fields.lampPower||read(id));
    for(const el of p7.querySelectorAll('[data-face-control="caution"]')) el.classList.toggle('plate-lit',d.master==='点灯');
    const stage=d.selected.stage;
    const window=state.fields.door?.endsWith('NO. 2');
    actual.setAttribute('transform',window?`translate(${stage*37} ${stage>0?-5:0})`:`rotate(${stage*24} 150 61)`);
    pivot.style.visibility=window?'hidden':'';
    detail.textContent=d.doorState+' ｜ '+d.slide;
  };
}

function electrical(host,commands) {
  const p5a=section(host,'P5-13 · AC / DC METERING','ATA24 08 · AOM 6.10 / SG F0-08');
  const meter=create('div',null,'plate-meters');p5a.append(meter);
  const channels=[['dcAmp','DC AMPS'],['cps','CPS FREQ','acHz'],['acAmp','AC AMPS'],['dcV','DC VOLTS'],['acV','AC VOLTS']];
  const outputs=channels.map(([id,label,field=id])=>{
    const cell=create('div');const output=create('output',null,'plate-digital');
    output.dataset.meter=field;output.setAttribute('aria-label',label);
    cell.dataset.register=id;cell.append(create('b',label),output);meter.append(cell);
    return [field,output];
  });
  const dc=buttons(p5a,'DC METER','dcMeter',['STBY PWR','BAT BUS','BAT','AUX BAT','TR1','TR2','TR3','TEST'],commands);
  const ac=buttons(p5a,'AC METER','acMeter',['STBY PWR','GRD PWR','GEN1','APU GEN','GEN2','INV','TEST'],commands);
  const drive=section(host,'P5-5 · STANDBY POWER','ATA24 08 · SG F0-09');
  const driveLamps=windows(drive,[[['drive1','DRIVE 1'],['stdWarning','STANDBY PWR OFF'],['drive2','DRIVE 2']]]);
  const standbyGuard=buttons(drive,'STANDBY POWER GUARD','stbyGuard',[['CLOSE',false],['OPEN',true]],commands);
  const standby=buttons(drive,'STANDBY POWER','stby',['OFF','AUTO','BAT'],commands);
  const p5=section(host,'P5-4 · BUS SWITCHING','ATA24 08／10 · SG D3-25～29');
  const lights=windows(p5,[[['source1','SOURCE OFF 1'],['source2','SOURCE OFF 2']],
    [['transfer1','TRANSFER BUS OFF 1'],['transfer2','TRANSFER BUS OFF 2']],
    [['apuOffBus','APU GEN OFF BUS'],['groundAvailable','GRD POWER AVAILABLE','blue']]]);
  const switches=create('div',null,'plate-switch-row');p5.append(switches);
  for(const [label,id] of [['GEN 1','gen1'],['APU GEN 1','apu1'],['APU GEN 2','apu2'],['GEN 2','gen2'],['GRD PWR','gpu']]){
    const cell=create('div');cell.append(create('b',label));switches.append(cell);
    momentary(cell,'ON',id+'On',commands);momentary(cell,'OFF',id+'Off',commands);
  }
  const feeds=create('output',null,'plate-basis');p5.append(feeds);
  const ground=section(host,'P13 · GROUND SERVICE','ATA24 11 · AOM 6.10.5');
  momentary(ground,'GROUND SERVICE','groundService',commands);
  const service=windows(ground,[[['groundButton','DIRECT SERVICE','white']]]);
  const p7=section(host,'P7 · MASTER CAUTION / ELEC','ATA24 10 · AOM 31');
  momentary(p7,'MASTER CAUTION RESET','cautionReset',commands);
  momentary(p7,'SYSTEM ANNUNCIATOR RECALL','cautionRecall',commands,true);
  return (s,d)=>{
    ac(s);dc(s);standbyGuard(s);standby(s);
    const aux=p5a.querySelector('[aria-label="DC METER AUX BAT"]');
    aux.hidden=s.fields.profile!=='INT';
    for(const [field,output] of outputs) output.textContent=d.meterWindows[field]??'';
    displayWindows([...lights,...driveLamps,...service],id=>d[id]);
    for(const el of drive.querySelectorAll('[data-face-control="stby"]'))el.disabled=!s.fields.stbyGuard;
    for(const el of p7.querySelectorAll('[data-face-control]'))el.classList.toggle('plate-lit',d.p7==='点灯');
    feeds.textContent=`Last selected ${d.selection.map(v=>v||'—').join(' / ')} ｜ AC Transfer ${d.sources}`;
  };
}

function engine(host,commands) {
  const p5=section(host,'P5 · ENGINE START','ATA70–80 08 · AOM 7.15 / SG F0-04');
  const e1=buttons(p5,'ENGINE 1','e1start',['GRD','AUTO','CONT','FLT'],commands);
  const ign=buttons(p5,'IGNITION','e1ign',['IGN L','BOTH','IGN R'],{
    set:(field,value)=>commands.set({[field]:value,e2ign:value})
  });
  const e2=buttons(p5,'ENGINE 2','e2start',['GRD','AUTO','CONT','FLT'],commands);
  const status=create('output',null,'plate-digital');p5.append(status);
  const p10=section(host,'P10 · START LEVERS','ATA70–80 08 · AOM 7.15');
  const lever1=buttons(p10,'ENGINE 1 START LEVER','e1lever',['IDLE','CUTOFF'],commands);
  const lever2=buttons(p10,'ENGINE 2 START LEVER','e2lever',['IDLE','CUTOFF'],commands);
  const trainer=section(host,'T/R · SLEEVE AND EAU','ATA70–80 11 · 78-03 / 78-04 / 78-05');
  const indicators=windows(trainer,[[['rev1','REV 1'],['rev2','REV 2']]]);
  const sections=[1,2].map(n=>{
    const cell=create('div',null,'t-r-sleeves');
    const title=create('strong',`ENGINE ${n}`);
    const left=create('meter'),right=create('meter');
    for(const [el,label] of [[left,'L'],[right,'R']]) {
      el.min=0;el.max=100;
      el.setAttribute('aria-label',`Engine ${n} Sleeve ${label} 実位置`);
    }
    const values=create('output',null,'panel-basis');
    cell.append(title,left,right,values);trainer.append(cell);
    momentary(cell,'FAULTS','e'+n+'eauFaults',commands,true);
    momentary(cell,'FAULT RESET','e'+n+'eauReset',commands,true);
    return [left,right,values];
  });
  return (s,d)=>{
    e1(s);ign(s);e2(s);lever1(s);lever2(s);
    status.textContent=d.positions.map(x=>x.mode+' / '+(x.sensed?'OPEN':'CLOSED')).join(' ｜ ');
    displayWindows(indicators,id=>s.fields.deu&&['AMBER','GREEN'].includes(d.positions[Number(id.at(-1))-1].rev));
    indicators.forEach(([,el],i)=>{el.dataset.color=d.positions[i].rev==='GREEN'?'green':'amber';});
    sections.forEach(([left,right,values],i)=>{
      const {half,hyd}=d.positions[i];
      const eau=s.memory.eau[i];
      left.value=half[0];right.value=half[1];
      const faults=eau.display?` ｜ ${eau.latched.join(' / ')||'NO RECORDED FAULT'}`:'';
      values.textContent=`${hyd||'NO HYD'} · L ${Math.round(half[0])}% ｜ R ${Math.round(half[1])}%${faults}`;
    });
  };
}

function bleed(host,commands) {
  const p5=section(host,'P5-10 · AIR CONDITIONING / BLEED AIR','ATA21/36/75 02／10 · SG 36 F3-06');
  const lights=windows(p5,[[['wingL','L WING-BODY OVERHEAT'],['dualBleed','DUAL BLEED'],['wingR','R WING-BODY OVERHEAT']],
    [['tripL','L BLEED TRIP OFF'],null,['tripR','R BLEED TRIP OFF']]]);
  const row=create('div',null,'panel-line');p5.append(row);
  const positions=['OFF','AUTO','HIGH'];
  const l=buttons(row,'L PACK','packL',positions,commands);
  const iso=buttons(row,'ISOLATION VALVE','isolation',['CLOSE','AUTO','OPEN'],commands);
  const r=buttons(row,'R PACK','packR',positions,commands);
  const second=create('div',null,'panel-line');p5.append(second);
  const bleeds=['bleed1','apuBleed','bleed2'].map((key,i)=>buttons(second,['1 BLEED','APU BLEED','2 BLEED'][i],key,[['OFF',false],['ON',true]],commands));
  const last=create('div',null,'panel-line');p5.append(last);
  momentary(last,'OVHT TEST','test',commands,true);momentary(last,'TRIP RESET','reset',commands);
  return (s,d)=>{ l(s);iso(s);r(s);bleeds.forEach(draw=>draw(s));displayWindows(lights,id=>d[id]); };
}

function flightControl(host,commands) {
  const p5=section(host,'P5 · FLIGHT CONTROL','QSG F27-01／02／03 · SG 27-51 D6-02');
  const controls=['A','B'].map(side=>buttons(p5,'FLT CONTROL '+side,'flt'+side,['STBY RUD','OFF','ON'],commands));
  const arm=buttons(p5,'ALTERNATE FLAPS','alt',[['OFF',false],['ARM',true]],commands);
  momentary(p5,'UP','up',commands,true);momentary(p5,'DOWN','down',commands,true);
  const actual=section(host,'CONTROL SURFACES · ACTUAL','QSG F27-04／06 · 教材指示率');
  const lever=buttons(actual,'SPEEDBRAKE LEVER','speedbrake',['DOWN','ARMED','UP'],commands);
  const grid=create('div',null,'surface-positions');actual.append(grid);
  const surfaces=['AILERON','ELEVATOR','RUDDER','LE FLAP／SLAT','TE FLAP','SPOILER A','SPOILER B','GND SPOILER'].map((label,i)=>{
    const meter=create('meter');meter.min=i<3?-100:0;meter.max=100;meter.setAttribute('aria-label',label);
    const value=create('output');const cell=create('div');cell.append(create('b',label),meter,value);grid.append(cell);
    return [meter,value];
  });
  return s=>{
    controls.forEach(draw=>draw(s));arm(s);lever(s);
    const {actual,le,te,spoiler}=s.memory;
    [...actual,le,te,...spoiler].forEach((v,i)=>{
      surfaces[i][0].value=v;
      surfaces[i][1].textContent=Math.round(v)+'%';
    });
  };
}

function cabin(host,commands) {
  const panel=section(host,'CABIN · SEATING PROFILE','QSG I25-01 · 00-00 D0-01 · 教材構成');
  const layout=create('div',null,'cabin-profile');
  const rows=[create('output'),create('output')];
  layout.append(...rows);
  panel.append(layout);
  const p=section(host,'PSU / PASSENGER SIGNS','QSG I25-02 · I33-01');
  const indicators=windows(p,[[['signNoSmoking','NO SMOKING'],['fasten','FASTEN SEAT BELT']],
    [['reading','READING'],['cabinCall','CALL']], [['actual','EMERGENCY LIGHTS','white'],['charging','BATTERY CHARGE','green']]]);
  const profile=buttons(panel,'CABIN PROFILE','profile',['DOM','INT'],commands);
  const reading=buttons(p,'READING LIGHT','readingSwitch',[['OFF',false],['ON',true]],commands);
  const belts=buttons(p,'FASTEN SEAT BELT','belts',['OFF','AUTO','ON'],commands);
  momentary(p,'CALL','call',commands);momentary(p,'CALL RESET','callReset',commands);
  const emergency=section(host,'EMERGENCY LIGHTS','QSG I33-02／03 · SG 33-51 D5-08');
  const p5=buttons(emergency,'P5','emergency',['OFF','ARM','ON'],commands);
  const attendant=buttons(emergency,'ATTENDANT','attendant',['NORMAL','ON'],commands);
  return (s,d)=>{
    profile(s);reading(s);belts(s);p5(s);attendant(s);
    const count=s.fields.profile==='DOM'?[20,145]:s.fields.profile==='INT'?[12,132]:[null,null];
    rows.forEach((el,i)=>{
      el.textContent=(i===0?(s.fields.profile==='DOM'?'CLASS J':'BUSINESS'):'ECONOMY')+' '+(count[i]??'—');
      el.style.setProperty('--length',String((count[i]??1)/10));
    });
    displayWindows(indicators,id=>d[id]);
  };
}

export const mountPanelDeck = (id,host,commands) =>
  ({'structure-general':exterior,'electric-power':electrical,'pneumatic-power':bleed,engine,'flight-control':flightControl,interior:cabin}[id]?.(host,commands)) ?? (()=>{});
