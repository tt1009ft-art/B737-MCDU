(function(root){
  'use strict';
  const PULL_MS=450;
  function mount({select,profile,read,isduChange,isduKey,training,now=()=>Date.now()}){
    const {sides,detents,lampPhase}=root.McduAdirs,model=root.McduIsdu;
    const $=id=>document.getElementById(id), resets=[];
    const active=()=>document.querySelector('#sim-screens')?.dataset.screen==='adirs'&&!$('training-simulator')?.hidden&&!document.hidden;
    let frame=0;
    function flash(){
      for(const lamp of document.querySelectorAll('#msu-svg [data-flash]'))lamp.classList.toggle('flash-off',lamp.dataset.flash==='true'&&!lampPhase(now()));
      if(active())frame=requestAnimationFrame(flash);else frame=0;
    }
    for(const side of sides){
      const knob=$('msu-'+side);let start=null,timer,mode='NAV';
      const paint=()=>{const x=side==='L'?87:272,y=193,pulled=knob.dataset.pulled==='true';
        $('msu-grip-'+side).setAttribute('transform',`rotate(${[-60,-32,23,60][detents.indexOf(mode)]} ${x} ${y})`+(pulled?` translate(${x} ${y}) scale(1.12) translate(${-x} ${-y})`:''));
        knob.setAttribute('aria-label',`IRS ${side} mode selector ${mode}${pulled?' pulled':''}`);
      };
      const pull=()=>{knob.dataset.pulled='true';paint();};
      const reset=()=>{clearTimeout(timer);start=null;knob.dataset.pulled='false';paint();};
      resets.push(reset);
      knob.refreshMode=value=>{mode=value;paint();};
      const turn=step=>{const pulled=knob.dataset.pulled==='true';reset();select(side,step,pulled);update();};
      knob.onpointerdown=e=>{if(!e.isPrimary||e.button!==0)return;reset();start=e.clientX;knob.setPointerCapture(e.pointerId);timer=setTimeout(()=>{if(start!==null)pull();},PULL_MS);};
      knob.onpointerup=e=>{clearTimeout(timer);if(start===null)return;const dx=e.clientX-start;if(Math.abs(dx)>12)turn(Math.sign(dx)*Math.min(3,Math.max(1,Math.round(Math.abs(dx)/44))));else if(knob.dataset.pulled!=='true'){const r=knob.getBoundingClientRect();turn(e.clientX>r.left+r.width/2?1:-1);}else reset();};
      knob.onpointercancel=knob.onlostpointercapture=knob.onblur=reset;
      knob.onkeydown=e=>{if(e.key===' '){e.preventDefault();if(!e.repeat){reset();pull();}}else if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();turn(e.key==='ArrowRight'?1:-1);}else if(e.key==='Escape')reset();};
    }
    const caution=$('msu-caution-push');
    function pushCaution(value){if(caution.getAttribute('aria-pressed')===String(value))return;caution.setAttribute('aria-pressed',String(value));training('annunciatorPush',value);}
    caution.onpointerdown=e=>{if(e.isPrimary){caution.setPointerCapture(e.pointerId);pushCaution(true);}};
    caution.onpointerup=caution.onpointercancel=caution.onlostpointercapture=caution.onblur=()=>pushCaution(false);
    caution.onkeydown=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();pushCaution(true);}else if(e.key==='Escape')pushCaution(false);};
    caution.onkeyup=e=>{if([' ','Enter'].includes(e.key))pushCaution(false);};
    function deactivate(){for(const reset of resets)reset();pushCaution(false);cancelAnimationFrame(frame);frame=0;sound(false);}
    document.addEventListener('visibilitychange',()=>{if(document.hidden)deactivate();else update();});
    root.addEventListener('training:viewchange',e=>{if(e.detail?.view!=='simulator')deactivate();else update();});
    const selector=$('isdu-mode');
    selector.innerHTML=model.modes.map((mode,i)=>`<span style="--index:${i}" data-mode="${mode}">${mode}</span>`).join('')+`<button class="isdu-selector-knob" id="isdu-mode-knob" aria-label="ISDU display selector" data-no-swipe><span></span></button><button id="isdu-brt" class="isdu-brt" aria-label="ISDU brightness" data-no-swipe>BRT</button>`;
    function rotary(button,action){let start=null;button.onpointerdown=e=>{start=e.clientX;button.setPointerCapture(e.pointerId);};button.onpointerup=e=>{if(start===null)return;const delta=e.clientX-start;start=null;const b=button.getBoundingClientRect();action(Math.abs(delta)>8?Math.sign(delta):e.clientX>b.left+b.width/2?1:-1);};button.onpointercancel=()=>{start=null;};button.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();action(e.key==='ArrowRight'?1:-1);}};}
    rotary($('isdu-mode-knob'),step=>{const i=model.modes.indexOf(read().isdu.mode);isduChange('mode',model.modes[Math.max(0,Math.min(model.modes.length-1,i+step))]);});
    rotary($('isdu-brt'),step=>isduChange('brightness',Math.max(10,Math.min(100,read().isdu.brightness+step*10))));
    rotary($('isdu-side'),step=>isduChange('side',step>0?'R':'L'));
    for(const [value,label] of [['1','1'],['2','N / 2'],['3','3'],['4','W / 4'],['5','H / 5'],['6','E / 6'],['7','7'],['8','S / 8'],['9','9'],['ENT','ENT'],['0','0'],['CLR','CLR']]){
      const b=document.createElement('button');b.type='button';for(const part of label.split(' / ')){const legend=document.createElement('span');legend.textContent=part;b.append(legend);}b.dataset.isduKey=value;b.dataset.noSwipe='';b.setAttribute('aria-label','ISDU '+label);b.onclick=()=>{isduKey(value);update();};$('isdu-keys').append(b);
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
    const displays=[[$('isdu-left'),6],[$('isdu-right'),7]];
    for(const [output,width] of displays){for(let i=0;i<width;i++){const span=document.createElement('span');span.dataset.slot=i;output.append(span);}}
    function showSlots(output,width,value){const text=value.slice(0,width).padStart(width,' ');for(let i=0;i<width;i++)if(output.children[i].textContent!==text[i])output.children[i].textContent=text[i];}
    function update(){
      const {units,outputs,profile,isdu,batteryVoltage,backlight,trainingAttitude,latitudeBias,commands=[]}=read();
      for(const side of sides)if(document.activeElement!==$('msu-lat-bias-'+side))$('msu-lat-bias-'+side).value=latitudeBias[side];
      for(const panel of [$('isdu-unit'),$('adirs-unit')])panel.classList.toggle('adirs-backlit',backlight);$('msu-backlight').checked=backlight;
      for(const [id,key] of [['msu-pitch','pitchDeg'],['msu-roll','rollDeg'],['msu-accel','verticalAccelerationG']])if(document.activeElement!==$(id))$(id).value=trainingAttitude[key]??'';
      $('msu-profile').value=profile;if(document.activeElement!==$('msu-voltage'))$('msu-voltage').value=batteryVoltage;
      for(const side of sides){
        const unit=units[side];if(!unit)continue;
        $('msu-'+side).refreshMode(unit.selectedMode);
        for(const [key,on] of Object.entries({align:unit.lamps.align,'on-dc':unit.lamps.onDc,fault:unit.lamps.fault,'dc-fail':unit.lamps.dcFail})){
          const lamp=$('msu-lamp-'+side+'-'+key);
          lamp.classList.toggle('on',!!on);lamp.dataset.flash=String(key==='align'&&unit.lamps.flash);
          lamp.classList.toggle('flash-off',lamp.dataset.flash==='true'&&!lampPhase(now()));
        }
      }
      if(active()&&!frame)frame=requestAnimationFrame(flash);
      $('msu-gps').classList.toggle('on',outputs.gpsFailure);
      const view=model.read(isdu,units,outputs);
      for(const [output,width] of displays)showSlots(output,width,width===6?view.left:view.right);
      $('isdu-unit').style.setProperty('--isdu-luminance',isdu.brightness/100);
      $('isdu-unit').style.setProperty('--isdu-backlight',backlight?isdu.brightness/100:.55*isdu.brightness/100);
      for(const b of $('isdu-keys').querySelectorAll('button'))b.disabled=!view.powered||isdu.mode==='TEST';
      $('isdu-command-history').textContent=commands.slice(-12).reverse().map(c=>`#${c.sequence} ${c.type} ${JSON.stringify(c.value)} · ${c.sourceKind}
${c.timestamp==null?'—':new Date(c.timestamp).toISOString()} · ${c.sentTo.join('/')}
${Object.entries(c.results).map(([side,r])=>side+': '+(r.accepted?'ACCEPTED'+(r.complete?' (POSITION COMPLETE)':''):'REJECTED '+r.reason)).join(' · ')}`).join('\n\n');
      $('isdu-displays').style.setProperty('--isdu-luminance',isdu.brightness/100);
      $('isdu-mode-knob').style.setProperty('--pointer',(-104+52*model.modes.indexOf(isdu.mode))+'deg');
      $('isdu-mode-knob').setAttribute('aria-valuetext',isdu.mode);
      $('isdu-brt').setAttribute('aria-valuetext',String(isdu.brightness));
      $('isdu-side').style.setProperty('--pointer',isdu.side==='L'?'-42deg':'42deg');$('isdu-side').setAttribute('aria-valuetext',isdu.side);
      for(const [key,on] of [['ENT',view.ent],['CLR',view.clr]])$('isdu-keys').querySelector('[data-isdu-key="'+key+'"]').classList.toggle('lit',on);
      $('msu-status').textContent=sides.map(s=>{const u=units[s];return `${s} ${u.selectedMode} / ${u.actualIrMode} · ${u.powerSource} ${u.dcVoltage}V · DC ${Math.floor(u.dcOperationSeconds)}s\nIR ${u.irValid?'VALID':'NCD'} · ADR ${u.adrValid?'VALID':'NCD'} · ALIGN ${u.alignmentRemainingSeconds??'—'} s · CODE ${u.maintenanceCodes.join(' ')||'—'}\nSOURCE ${u.positionSource||'—'}`;}).join('\n\n')+`\n\nISDU ${outputs.isduPowered?'POWERED':'OFF'} · ${view.editState}${view.testPreview?' · SIMULATED TEST PREVIEW':''} · IRS ${outputs.irsAnnunciator?'ON':'OFF'} · MASTER CAUTION ${outputs.masterCaution?'ON':'OFF'}\nGROUND HORN ${outputs.horn.active?'ON':'OFF'} · DC INPUT ${outputs.horn.dcInput?'ON':'OFF'} · COOLING ${outputs.horn.coolingInput?'FAIL':'NORMAL'}`;
      sound(active()&&$('msu-horn-audio').checked&&outputs.horn.active);
    }
    return {update,sound,deactivate};
  }
  root.McduAdirsPanel={mount};
})(globalThis);
