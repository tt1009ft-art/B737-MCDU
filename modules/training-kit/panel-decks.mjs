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
  const binary = (panel,label,field) => buttons(panel,label,field,[['OFF',false],['ON',true]],commands);
  function guarded(panel,label,field,options,guard,normal) {
    const drawGuard = buttons(panel,label+' GUARD',guard,[['CLOSED',false],['OPEN',true]],{
      set:(_,open)=>commands.set(open ? {[guard]:true} : {[guard]:false,[field]:normal})
    });
    const drawControl = buttons(panel,label,field,options,{
      set:(name,value)=>{ if (commands.state().fields[guard]===true) commands.set(name,value); }
    });
    return s=>{ drawGuard(s); drawControl(s); };
  }
  const p5=section(host,'P5 FORWARD · FLIGHT CONTROL','ATA27 P01〜P03 · SG 27-09 F0-06');
  const pair=create('div',null,'ata27-pair');
  const left=create('div'),right=create('div');
  pair.append(left,right);p5.append(pair);
  const p5Controls=[];
  for (const side of ['A','B']) {
    const column = side==='A' ? left : right;
    p5Controls.push(guarded(column,'FLT CONTROL '+side,'flt'+side,['STBY RUD','OFF','ON'],'guard'+side,'ON'));
  }
  const low=[...windows(left,[[['lowA','A LOW PRESSURE']]]),...windows(right,[[['lowB','B LOW PRESSURE']]])];
  for (const side of ['A','B']) {
    const column = side==='A' ? left : right;
    p5Controls.push(guarded(column,'SPOILER '+side,'spoiler'+side,[['OFF',false],['ON',true]],'spoilerGuard'+side,true));
  }
  const lower=create('div',null,'ata27-pair');
  const leftLower=create('div'),rightLower=create('div');
  lower.append(leftLower,rightLower);
  p5.append(lower);
  const lamps = [...low,...windows(leftLower,[[['yaw','YAW DAMPER']]]),
    ...windows(rightLower,[[['standbyQty','LOW QUANTITY'],['standbyLow','LOW PRESSURE'],['standbyRudder','STBY RUD ON']]])];
  p5Controls.push(binary(leftLower,'YAW DAMPER','yaw'));
  p5Controls.push(guarded(rightLower,'ALTERNATE FLAPS','alt',[['OFF',false],['ARM',true]],'altGuard',false));
  p5Controls.push(binary(rightLower,'ALTERNATE UP DETENT','upDetent'));
  momentary(rightLower,'Alternate DOWN','down',commands,true);
  lamps.push(...windows(rightLower,[[['feel','FEEL DIFF PRESS'],['speedTrim','SPEED TRIM FAIL']],
    [['machTrim','MACH TRIM FAIL'],['autoSlatFail','AUTO SLAT FAIL']]]));

  const p10=section(host,'P10 · CONTROL STAND','ATA27 P04〜P06 · SG 27-62 D2-16／27-51 D6-07');
  const stand=create('div',null,'ata27-stand');
  const speedColumn=create('div'),flapColumn=create('div');
  stand.append(speedColumn,flapColumn);p10.append(stand);
  const lever=buttons(speedColumn,'SPEED BRAKE LEVER','speedbrake',['DOWN','ARMED','FLIGHT DETENT','UP'],commands);
  const brakePosition=create('output',null,'ata27-detail');speedColumn.append(brakePosition);
  const holds=buttons(flapColumn,'FLAP LEVER LIFT','flapGate',[['SET',false],['LIFT',true]],commands);
  const detents=create('fieldset',null,'panel-selector');
  detents.append(create('legend','FLAP LEVER'));
  const gates=[1,15];
  const handles=[0,1,2,5,10,15,25,30,40].map(value=>{
    const button=create('button',String(value));
    button.type='button';button.dataset.faceControl='te';
    button.setAttribute('aria-label','FLAP LEVER '+value);
    button.onclick=()=>{
      const {fields:f}=commands.state();
      const prior=f.te===null?null:f.te*.4;
      const crosses=prior===null||gates.some(gate=>(prior<=gate&&value>gate)||(prior>=gate&&value<gate));
      if (crosses&&f.flapGate!==true) return;
      commands.set({te:value*2.5,flapGate:false,detent:true});
    };
    detents.append(button);
    return [button,value];
  });
  flapColumn.append(detents);
  const trimWheels=buttons(p10,'STAB TRIM Wheel','handTrim',['DOWN','NONE','UP'],commands);
  const trimSel=['trimA','trimB'].map((field,i)=>buttons(p10,'MAIN TRIM SWITCH '+(i+1),field,['DOWN','NONE','UP'],commands));
  trimSel.push(buttons(p10,'MAIN ELECT','mainCutout',['NORMAL','CUTOUT'],commands));
  trimSel.push(buttons(p10,'AUTOPILOT','apCutout',['NORMAL','CUTOUT'],commands));
  const stab=create('output',null,'ata27-detail');p10.append(stab);

  const p8=section(host,'P8 · TRIM','ATA27 P07〜P09 · SG D1-11／D3-08');
  const override=guarded(p8,'STAB TRIM OVERRIDE','override',[['NORM',false],['OVERRIDE',true]],'overrideGuard',false);
  for (const [label,id] of [['AILERON TRIM L 前','ailTrimLeftA'],['AILERON TRIM L 後','ailTrimLeftB'],
    ['AILERON TRIM R 前','ailTrimRightA'],['AILERON TRIM R 後','ailTrimRightB'],
    ['RUDDER TRIM L','rudTrimLeft'],['RUDDER TRIM R','rudTrimRight']]) momentary(p8,label,id,commands,true);
  for (const [label,side] of [['L','Left'],['R','Right']]) {
    momentary(p8,'AILERON TRIM '+label+' 両方', 'ailTrim'+side, {
      ...commands,
      act: (id,pressed) => {
        commands.act(id+'A',pressed);
        commands.act(id+'B',pressed);
      }
    },true);
  }
  const rudderIndicator=create('output',null,'ata27-detail');p8.append(rudderIndicator);

  const p1=section(host,'P1 / P3 · FORWARD','ATA27 P13 · SG D2-28／D2-29');
  const forward=windows(p1,[[['armed','SPEED BRAKE ARMED','green'],['doNotArm','SPEED BRAKE DO NOT ARM'],['extended','SPEEDBRAKES EXTENDED']],
    [['masterCaution','MASTER CAUTION'],['fltControl','FLT CONT'],null]]);
  momentary(p1,'MASTER CAUTION RESET','cautionReset',commands);
  momentary(p1,'RECALL','recall',commands);
  momentary(p1,'LIGHT TEST','lampTest',commands,true);
  const p2=section(host,'P2 · FLAP POSITION','ATA27 P10〜P14 · SG F7-25');
  const highLift=windows(p2,[[['leTransit','LE FLAPS TRANSIT'],['leExtended','LE FLAPS EXT','green']]]);
  const needles=create('output',null,'ata27-needles');
  const dial=document.createElementNS(svgNs,'svg');
  dial.setAttribute('viewBox','0 0 112 112');
  dial.setAttribute('role','img');
  dial.setAttribute('aria-label','TE Flap Position 左右二針');
  dial.classList.add('ata27-dial');
  const face=document.createElementNS(svgNs,'circle');
  face.setAttribute('cx','56');face.setAttribute('cy','56');face.setAttribute('r','51');
  face.setAttribute('fill','#11161a');face.setAttribute('stroke','#aab3b8');dial.append(face);
  for (const n of [0,5,15,25,40]) {
    const tick=document.createElementNS(svgNs,'text');
    const rad=(-125+n*6.25)*Math.PI/180;
    tick.setAttribute('x',56+37*Math.sin(rad));tick.setAttribute('y',59-37*Math.cos(rad));
    tick.setAttribute('text-anchor','middle');tick.setAttribute('fill','#edf2ed');
    tick.setAttribute('font-size','9');tick.textContent=n;dial.append(tick);
  }
  const hands=['#eff3f4','#84d6e9'].map((color,i)=>{
    const line=document.createElementNS(svgNs,'line');
    line.setAttribute('x1','56');line.setAttribute('y1','60');line.setAttribute('x2','56');line.setAttribute('y2',i?'21':'16');
    line.setAttribute('stroke',color);line.setAttribute('stroke-width',i?'2':'3');dial.append(line);
    return line;
  });
  p2.append(dial,needles);
  const sys=binary(p2,'MFD SYS','sys');
  const du=create('output',null,'ata27-detail');p2.append(du);
  const aft=section(host,'P5 AFT · LE DEVICES / STALL WARNING','ATA27 P10／P11 · SG F7-25／F8-17');
  const devices=['LE FLAP 1','LE FLAP 2','LE FLAP 3','LE FLAP 4',
    'SLAT 1','SLAT 2','SLAT 3','SLAT 4','SLAT 5','SLAT 6','SLAT 7','SLAT 8'].map(name=>{
    const value=create('output',null,'ata27-detail');aft.append(value);return [name,value];
  });
  momentary(aft,'LE DEVICES TEST','leTest',commands,true);
  momentary(aft,'STALL WARNING TEST NO.1','shaker1',commands,true);
  momentary(aft,'STALL WARNING TEST NO.2','shaker2',commands,true);
  const shakers=create('output',null,'ata27-detail');aft.append(shakers);
  const actual=section(host,'CONTROL SURFACES · ACTUAL','ATA27 C01〜C18 · 教材指示率');
  const grid=create('div',null,'surface-positions');actual.append(grid);
  const surfaces=['AILERON','ELEVATOR','RUDDER','LE FLAP','TE FLAP','SPOILER A','SPOILER B','GND SPOILER'].map((label,i)=>{
    const meter=create('meter');meter.min=i<3?-100:0;meter.max=100;meter.setAttribute('aria-label',label);
    const value=create('output');const cell=create('div');cell.append(create('b',label),meter,value);grid.append(cell);
    return [meter,value];
  });
  const scaled=v=>v===null?'—':Number(v.toFixed(2))+'°';
  return (s,d)=>{
    p5Controls.forEach(draw=>draw(s));lever(s);holds(s);trimWheels(s);trimSel.forEach(draw=>draw(s));override(s);sys(s);
    handles.forEach(([el,value])=>el.setAttribute('aria-pressed',String(s.fields.te!==null&&s.fields.te*.4===value)));
    for (const list of [lamps,forward,highLift]) displayWindows(list,id=>d.lamps[id]);
    const {actual,le,te,spoiler}=s.memory;
    [...actual,le,te,...spoiler].forEach((v,i)=>{
      surfaces[i][0].value=v;
      surfaces[i][1].textContent=Math.round(v)+'%';
    });
    brakePosition.textContent='Lever 実位置 '+(d.speed.handle??'入力不足')+' · '+scaled(d.speed.lever);
    stab.textContent='STAB TRIM '+s.memory.stab.toFixed(2)+' unit · '+d.primaryState.trim.drive;
    rudderIndicator.textContent='RUDDER TRIM '+(s.fields.rudTrimDisplay===true?s.memory.rudTrim.toFixed(2)+' unit':'OFF FLAG');
    const indicated=[d.high.te.indicatedLeft,d.high.te.indicatedRight];
    hands.forEach((line,i)=>{
      const n=indicated[i];
      line.setAttribute('visibility',s.fields.duPower===true&&n!==null?'visible':'hidden');
      if(n!==null)line.setAttribute('transform','rotate('+(-125+Math.max(0,Math.min(40,n))*6.25)+' 56 56)');
    });
    needles.textContent=s.fields.duPower===true?'L '+scaled(indicated[0])+' · R '+scaled(indicated[1]):'—';
    du.textContent=s.fields.sys&&s.fields.duPower===true?'FLT SPLR #4 '+scaled(d.speed.observedSpoilers?.[4]??null)+' / #9 '+scaled(d.speed.observedSpoilers?.[9]??null)+' · '+d.primary:'';
    devices.forEach(([name,value],i)=>{
      const stage=i<4?d.flapStage:d.slatStage;
      const mismatch=i<4?i<s.fields.flapsMismatch:i-4<s.fields.slatsMismatch;
      const sensed=s.fields.leSensor==='STUCK EXT'?'EXT':s.fields.leSensor==='STUCK RETRACT'?'RETRACT':mismatch?'TRANSIT':stage;
      value.textContent=name+' · '+(s.fields.lampPower!==true?'—':d.high.le.test?'TEST':!d.high.le.sensorAvailable?'無効':sensed);
    });
    shakers.textContent='CAPT '+(d.stallState.shaker[0]===true?'SHAKER':'—')+' · F/O '+(d.stallState.shaker[1]===true?'SHAKER':'—');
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
