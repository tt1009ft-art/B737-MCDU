(function(root){
  'use strict';
  const PULL_MS=450;
  function mount({select,profile,read,isduChange,isduKey,training}){
    const el=document.getElementById('msu-sides'),{sides,detents}=root.McduAdirs,model=root.McduIsdu;
    const $=id=>document.getElementById(id);
    for(const side of sides){
      const box=document.createElement('div');box.className='msu-side';
      box.innerHTML=`<div class="msu-lamps">${['ALIGN','ON DC','FAULT','DC FAIL'].map(label=>`<span class="msu-lamp ${label==='ALIGN'?'align':''}" data-lamp="${label}">${label}</span>`).join('')}</div><div class="msu-selector"><div class="msu-detents">${detents.map(mode=>`<span data-detent="${mode}">${mode}</span>`).join('')}</div><button class="msu-knob" id="msu-${side}" aria-label="IRS ${side} mode selector" data-no-swipe data-pulled="false"><span class="msu-grip"></span></button></div>`;
      el.append(box);const knob=box.querySelector('button');let start=null,timer;
      const pull=()=>{knob.dataset.pulled='true';};
      const turn=step=>{select(side,step,knob.dataset.pulled==='true');knob.dataset.pulled='false';update();};
      knob.onpointerdown=e=>{if(!e.isPrimary)return;start=e.clientX;knob.setPointerCapture(e.pointerId);timer=setTimeout(pull,PULL_MS);};
      knob.onpointerup=e=>{clearTimeout(timer);if(start===null)return;const dx=e.clientX-start;start=null;if(Math.abs(dx)>12)turn(Math.sign(dx)*Math.min(3,Math.max(1,Math.round(Math.abs(dx)/44))));else if(knob.dataset.pulled!=='true'){const r=knob.getBoundingClientRect();turn(e.clientX>r.left+r.width/2?1:-1);}};
      knob.onpointercancel=()=>{clearTimeout(timer);start=null;knob.dataset.pulled='false';};
      knob.onkeydown=e=>{if(e.key===' '){e.preventDefault();pull();}else if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();turn(e.key==='ArrowRight'?1:-1);}else if(e.key==='Escape')knob.dataset.pulled='false';};
    }
    const selector=$('isdu-mode');
    selector.innerHTML=model.modes.map((mode,i)=>`<span style="--index:${i}" data-mode="${mode}">${mode}</span>`).join('')+`<button class="isdu-selector-knob" id="isdu-mode-knob" aria-label="ISDU display selector" data-no-swipe><span></span></button><button id="isdu-brt" class="isdu-brt" aria-label="ISDU brightness" data-no-swipe>BRT</button>`;
    function rotary(button,action){let start=null;button.onpointerdown=e=>{start=e.clientX;button.setPointerCapture(e.pointerId);};button.onpointerup=e=>{if(start===null)return;const delta=e.clientX-start;start=null;const b=button.getBoundingClientRect();action(Math.abs(delta)>8?Math.sign(delta):e.clientX>b.left+b.width/2?1:-1);};button.onpointercancel=()=>{start=null;};button.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();action(e.key==='ArrowRight'?1:-1);}};}
    rotary($('isdu-mode-knob'),step=>{const i=model.modes.indexOf(read().isdu.mode);isduChange('mode',model.modes[Math.max(0,Math.min(model.modes.length-1,i+step))]);});
    rotary($('isdu-brt'),step=>isduChange('brightness',Math.max(10,Math.min(100,read().isdu.brightness+step*10))));
    rotary($('isdu-side'),step=>isduChange('side',step>0?'R':'L'));
    for(const [value,label] of [['1','1'],['2','N / 2'],['3','3'],['4','W / 4'],['5','H / 5'],['6','E / 6'],['7','7'],['8','S / 8'],['9','9'],['ENT','ENT'],['0','0'],['CLR','CLR']]){
      const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.isduKey=value;b.dataset.noSwipe='';b.setAttribute('aria-label','ISDU '+label);b.onclick=()=>{isduKey(value);update();};$('isdu-keys').append(b);
    }
    $('msu-profile').onchange=e=>profile(e.target.value);
    $('msu-voltage').onchange=e=>{const n=Number(e.target.value);if(Number.isFinite(n)&&n>=0&&n<=32)training('batteryVoltage',n);};
    $('msu-ack').onclick=()=>training('acknowledge');$('msu-recall').onclick=()=>training('recall');
    $('msu-backlight').onchange=e=>training('backlight',e.target.checked);
    for(const [id,key,limit] of [['msu-pitch','pitchDeg',90],['msu-roll','rollDeg',180],['msu-accel','verticalAccelerationG',10]])$(id).onchange=e=>{const raw=e.target.value,n=Number(raw);if(raw===''&&key==='verticalAccelerationG')training(key,null);else if(Number.isFinite(n)&&Math.abs(n)<=limit)training(key,n);};
    for(const side of sides)$('msu-lat-bias-'+side).onchange=e=>{const n=Number(e.target.value);if(Number.isFinite(n)&&Math.abs(n)<=10)training('latitudeBias'+side,n);};
    let audio,oscillator,gain;
    function sound(active){
      if(!audio)return;
      if(active&&!oscillator){oscillator=audio.createOscillator();gain=audio.createGain();oscillator.frequency.value=420;gain.gain.value=.035;oscillator.connect(gain);gain.connect(audio.destination);oscillator.start();}
      else if(!active&&oscillator){oscillator.stop();oscillator.disconnect();oscillator=null;}
    }
    $('msu-horn-audio').onchange=async e=>{if(e.target.checked){try{audio??=new (root.AudioContext||root.webkitAudioContext)();await audio.resume();}catch{e.target.checked=false;}}else sound(false);update();};
    function update(){
      const {units,outputs,profile,isdu,batteryVoltage,backlight,trainingAttitude,latitudeBias}=read();
      for(const side of sides)if(document.activeElement!==$('msu-lat-bias-'+side))$('msu-lat-bias-'+side).value=latitudeBias[side];
      for(const panel of [$('isdu-unit'),$('adirs-unit')])panel.classList.toggle('adirs-backlit',backlight);$('msu-backlight').checked=backlight;
      for(const [id,key] of [['msu-pitch','pitchDeg'],['msu-roll','rollDeg'],['msu-accel','verticalAccelerationG']])if(document.activeElement!==$(id))$(id).value=trainingAttitude[key]??'';
      $('msu-profile').value=profile;if(document.activeElement!==$('msu-voltage'))$('msu-voltage').value=batteryVoltage;
      for(const [i,side] of sides.entries()){
        const unit=units[side];if(!unit)continue;
        const box=el.children[i],knob=box.querySelector('button');
        knob.style.setProperty('--pointer',[-56,-22,22,56][detents.indexOf(unit.selectedMode)]+'deg');
        knob.setAttribute('aria-valuetext',unit.selectedMode);
        for(const mark of box.querySelectorAll('[data-detent]'))mark.classList.toggle('active',mark.dataset.detent===unit.selectedMode);
        const lamps={ALIGN:unit.lamps.align,'ON DC':unit.lamps.onDc,FAULT:unit.lamps.fault,'DC FAIL':unit.lamps.dcFail};
        for(const lamp of box.querySelectorAll('[data-lamp]')){lamp.classList.toggle('on',!!lamps[lamp.dataset.lamp]);lamp.classList.toggle('flash',lamp.dataset.lamp==='ALIGN'&&unit.lamps.flash);}
      }
      $('msu-gps').classList.toggle('on',outputs.gpsFailure);
      const view=model.read(isdu,units,outputs);
      $('isdu-left').textContent=view.left;$('isdu-right').textContent=view.right;
      $('isdu-displays').style.setProperty('--isdu-luminance',isdu.brightness/100);
      $('isdu-mode-knob').style.setProperty('--pointer',(-104+52*model.modes.indexOf(isdu.mode))+'deg');
      $('isdu-mode-knob').setAttribute('aria-valuetext',isdu.mode);
      $('isdu-brt').setAttribute('aria-valuetext',String(isdu.brightness));
      $('isdu-side').style.setProperty('--pointer',isdu.side==='L'?'-42deg':'42deg');$('isdu-side').setAttribute('aria-valuetext',isdu.side);
      for(const [key,on] of [['ENT',view.ent],['CLR',view.clr]])$('isdu-keys').querySelector('[data-isdu-key="'+key+'"]').classList.toggle('lit',on);
      $('msu-status').textContent=sides.map(s=>{const u=units[s];return `${s} ${u.selectedMode} / ${u.actualIrMode} · ${u.powerSource} ${u.dcVoltage}V · DC ${Math.floor(u.dcOperationSeconds)}s\nIR ${u.irValid?'VALID':'NCD'} · ADR ${u.adrValid?'VALID':'NCD'} · ALIGN ${u.alignmentRemainingSeconds??'—'} s · CODE ${u.maintenanceCodes.join(' ')||'—'}\nSOURCE ${u.positionSource||'—'}`;}).join('\n\n')+`\n\nISDU ${outputs.isduPowered?'POWERED':'OFF'} · IRS ${outputs.irsAnnunciator?'ON':'OFF'} · MASTER CAUTION ${outputs.masterCaution?'ON':'OFF'}\nGROUND HORN ${outputs.horn.active?'ON':'OFF'} · DC INPUT ${outputs.horn.dcInput?'ON':'OFF'} · COOLING ${outputs.horn.coolingInput?'FAIL':'NORMAL'}`;
      sound($('msu-horn-audio').checked&&outputs.horn.active);
    }
    return {update,sound};
  }
  root.McduAdirsPanel={mount};
})(globalThis);
