(function (root) {
  'use strict';
  const modes = ['PO','PF','ES','TA','TO','IC','CL','ER','DC','GA','AL','RO','TI','SD'];
  const reportTypes = ['MAINTENANCE REPORT','ENGINE START REPORT','ENGINE TREND MONITORING REPORT','ENGINE TAKEOFF RMR','ENGINE STABLE FRAME REPORT','ENGINE OIL MONITORING REPORT','AIRCRAFT STABLE FRAME REPORT','ENGINE REVERSE RMR','APU PERFORMANCE REPORT','APU AUTO SHUTDOWN REPORT','TURBULENCE INSPECTION REPORT','OVERWEIGHT LANDING REPORT','ENGINE EXCEEDANCE REPORT','ENGINE EXCEEDANCE RMR','OTHER EXCEEDANCE RMR','MAX SPEED REPORT','ENGINE DATA REPORT','FLYING REPORT','PERFORMANCE CHECK REPORT','DITS DATA REPORT','MNEMONIC REPORT','QAR DATA REPORT','REPROGRAMMABLE REPORT'];
  const sets = [ ['ISFC','TRA','N1TARGET','N1','N2','FF','EGT','SW'], ['ISFC','N1','N2','VFAN','VHPC','VHPT','VLPT','LPTIMB','N1IMB'], ['ISFC','N1','N2','OILT','OILQ','OILP','HPTC','LPTC'], ['ISFC','N1','N2','T12','T25','T3','P0','PS3'], ['ISFC','N1','N2','FMV','VSV','VBV','TBV'], ['ISFC','N1','N2','REVP-L','REVP-R','REVD','GSPD'] ];
  const parameterSets = { ACMS_6: sets, SG_5: sets.slice(0,5), TAKEOFF: sets.slice(0,5), REVERSE: [...sets.slice(0,3),sets[5]] };
  const units = { N1:'%', N1TARGET:'%', N2:'%', FF:'KG/H', EGT:'C', OILT:'C', OILQ:'%', OILP:'PSI', T12:'C', T25:'C', T3:'C', P0:'PSI', PS3:'PSI', TRA:'DEG', GSPD:'KT', CAS:'KT', MACH:'MACH', ALT:'FT', VSPD:'FT/MIN',TRACK:'DEG',ROLL:'DEG',PITCH:'DEG',VERTACC:'G',POSDIFF:'DEG', FUEL:'KG', GW:'KG', ISFC:'SEC', FLAP:'DEG', G:'G', RA:'FT', LAT:'DEG', LON:'DEG', HDG:'DEG', SAT:'C', TAS:'KT' };
  const engineMnemonics = [...new Set(sets.flat())].filter(id => !['ISFC','GSPD'].includes(id));
  const clone = value => JSON.parse(JSON.stringify(value));
  function initial() {
    return { installationId:'FDAU-SIM-1', softwareId:'TRAINING', flightCount:0, legId:'LEG-0', mode:'PO', powerAt:null, lastSecond:null,
      nextId:1, reports:[], blocks:[], pending:[], buffer:[], faultHistory:[], activeFaults:[], eventMarks:[], inputs:{}, rules:[], violations:{},
      options:{ qarMinutes:5, remotePrint:'DEF', serialL:'',serialR:'',fdauSerial:'',parameterProfile:'ACMS_6' },
      qar:{ installed:true, writeFail:false, capacity:86400, used:0, manualUntil:null, automatic:false },
      maxima:{ gmx:null,gmn:null,gfmx:null,gfmn:null,history:[],byFlap:{},low:null,high:null }, stable:{ seconds:0 }, loader:[] };
  }
  function restore(saved) { const base=initial(); return { ...base,...saved, options:{...base.options,...saved?.options},qar:{...base.qar,...saved?.qar},maxima:{...base.maxima,...saved?.maxima} }; }
  function flightMode(previous, { powered, ground, speed, phase, altitude, verticalSpeed, engines, start }) {
    if (!powered) return 'SD';
    if (start) return 'ES';
    if (ground) {
      if (previous === 'PO' || previous === 'SD') return 'PF';
      if (['TO','IC','CL','ER','DC','GA','AL'].includes(previous)) return 'RO';
      if (['RO','TI'].includes(previous)) return speed > 1 || engines ? 'TI' : 'SD';
      return speed > 1 ? 'TA' : engines ? 'PF' : 'PF';
    }
    if (phase === 'GO_AROUND') return 'GA';
    if (phase === 'APPROACH') return 'AL';
    if (phase === 'TAKEOFF' || ['TA','PF','ES','PO'].includes(previous)) return 'TO';
    if (phase === 'CLIMB' || verticalSpeed > 300) return altitude < 3000 ? 'IC' : 'CL';
    if (phase === 'DESCENT' || phase === 'CRUISE_DESCENT' || verticalSpeed < -300) return 'DC';
    return 'ER';
  }
  function parameters(state, context) {
    const { system, db, powered, now } = context;
    const pos = system.snapshot.position, air = system.monitoring.air;
    const result = {};
    const add = (id, mnemonic, sourceSystem, sourceChannel, value, valid = true) => {
      const known = value !== null && value !== undefined && (typeof value !== 'number' || Number.isFinite(value));
      result[id] = { id, mnemonic, sourceSystem, sourceChannel, unit:units[mnemonic] ?? '', value: known && valid && powered ? value : null,
        validity:!powered ? 'NCD' : !valid ? 'FAILURE' : known ? 'NORMAL' : 'UNAVAILABLE', timestampUtc:now, simulationTimestamp:now, simulated:true };
    };
    add('ISFC','ISFC','FDAU',null,state.powerAt == null ? null : Math.max(0,Math.floor((now-state.powerAt)/1000)));
    for (const side of ['L','R']) {
      const unit = system.snapshot.adirs?.[side];
      for (const [key,value] of Object.entries({ LAT:unit?.position?.lat,LON:unit?.position?.lon,HDG:unit?.irOutputs?.trueHeading??unit?.irOutputs?.magneticHeading,GSPD:unit?.irOutputs?.groundSpeed,VSPD:unit?.irOutputs?.verticalSpeed,TRACK:unit?.irOutputs?.trackAngle,ROLL:unit?.irOutputs?.roll,PITCH:unit?.irOutputs?.pitch,VERTACC:unit?.irOutputs?.linearAcceleration,IRMODE:unit?.actualIrMode,POSDIFF:unit?.position?Math.abs(unit.position.lat-pos.lat):null })) add(key+'-'+side,key,'ADIRU',side,value,key==='IRMODE'?!!unit?.irAvailable:key==='HDG'?!!unit?.headingValid:['ROLL','PITCH','VERTACC'].includes(key)?!!unit?.attitudeValid:!!unit?.irValid);
      for (const [key,value] of Object.entries({ ALT:unit?.adrOutputs?.altitude,CAS:unit?.adrOutputs?.cas,MACH:unit?.adrOutputs?.mach,TAS:unit?.adrOutputs?.tas,SAT:unit?.adrOutputs?.sat })) add(key+'-'+side,key,'ADR',side,value,unit?.adrValid ?? true);
      for (const key of engineMnemonics) {
        const id=key+'-'+side;
        const value = key==='N1' ? db.aircraftInputs['actualEngine'+(side==='L'?1:2)+'N1'] : key==='N1TARGET' ? system.performance.n1Target : state.inputs[id];
        add(id,key,'EEC',side,value,!db.faults['eec'+side]);
      }
    }
    for (const [key,value] of Object.entries({ GSPD:pos.speed,ALT:pos.alt,CAS:air.casKt,MACH:air.mach,FLAP:db.aircraftInputs.actualFlaps,FUEL:system.performance.actualFuelWeightKg,GW:system.performance.grossWeightKg,FF:db.aircraftInputs.fuelFlowKgPerHour,G:state.inputs.G,RA:state.inputs.RA })) add(key,key,key==='FUEL'?'FQIS':'TRAINING AIRCRAFT',null,value,key!=='FUEL'||db.aircraftInputs.fuelValid);
    for (const key of ['APU-EGT','APU-RPM','APU-OIL']) add(key,key,'APU ECU',null,state.inputs[key],!db.faults.apuEcu);
    return result;
  }
  function header(state, context, type, additions={}) {
    const route=context.db.active||context.db.initial, now=context.now;
    return { id:'RPT-'+state.nextId++,reportType:type,reportNumber:type==='ENGINE START REPORT'?331:null,
      aircraftId:context.db.perfAcars.link.config.registration, flightNumber:route.flt||'',flightCount:state.flightCount,flightLegId:state.legId,
      origin:route.origin||'',destination:route.dest||'',generatedAtUtc:now,eventAtUtc:now,isfc:state.powerAt==null?0:Math.floor((now-state.powerAt)/1000),
      flightMode:state.mode,softwareId:state.softwareId,triggerId:null,reason:null,engineSide:null,snapshot:{},samples:[],replayBlockId:null,
      markedForLoader:false,printed:false,downlinked:false,verification:'SIMULATED', ...clone(additions) };
  }
  function store(state, report) {
    if (report.reportType==='ENGINE START REPORT') {
      const old=state.reports.filter(r=>r.reportType===report.reportType&&r.flightLegId===report.flightLegId&&r.engineSide===report.engineSide);
      if(old.length>=3) state.reports.splice(state.reports.indexOf(old.at(-1)),1);
    }
    if (['ENGINE DATA REPORT','FLYING REPORT','PERFORMANCE CHECK REPORT'].includes(report.reportType)) state.reports=state.reports.filter(r=>r.reportType!==report.reportType);
    state.reports.unshift(clone(report));
    if(state.reports.length>60) state.reports.length=60;
    return report;
  }
  const compact = registry => Object.fromEntries(Object.entries(registry).filter(([,p])=>p.validity==='NORMAL').map(([id,p])=>[id,p.value]));
  function capture(state, context, type, side=null, reason=null, before=0, after=60, eventSecond=Math.floor(context.now/1000), additions={}) {
    const block = type.includes('RMR') ? state.nextId : null;
    const report = header(state,context,type,{ engineSide:side, reason,eventAtUtc:eventSecond*1000,replayBlockId:block,snapshot:compact(parameters(state,context)),...additions });
    const first=eventSecond-before, last=eventSecond+after;
    let samples=state.buffer.filter(s=>s.second>=first&&s.second<=last);
    state.pending.push({ report,first,last,samples:clone(samples),state:'POST_TRIGGER_CAPTURE' });
    return report;
  }
  function finalize(state, second, sample, powered) {
    for (const job of state.pending.slice()) {
      if (sample && second>=job.first && second<=job.last && !job.samples.some(item=>item.second===second)) job.samples.push(sample);
      if (second<job.last&&powered) continue;
      job.report.samples=job.samples;
      job.report.captureStatus=powered&&job.samples.length===job.last-job.first+1?'COMPLETE':'PARTIAL';
      if(job.report.replayBlockId!=null){state.blocks.unshift({id:job.report.replayBlockId,reportId:job.report.id});while(state.blocks.length>6){const removed=state.blocks.pop();state.reports=state.reports.filter(r=>r.id!==removed.reportId);}}
      store(state,job.report); state.pending.splice(state.pending.indexOf(job),1);
    }
  }
  function beginLeg(state){if(!state.legActive){state.flightCount++;state.legId='LEG-'+state.flightCount;state.legActive=true;}}
  function event(state, context, kind, side) {
    if(kind==='ENGINE START') { beginLeg(state);if(!state.firstStart){state.powerAt=context.now;state.firstStart=true;} state.mode='ES'; state.options.remotePrint='DEF'; return capture(state,context,'ENGINE START REPORT',side,'FUEL VALVE OPEN',0,59); }
    if(kind==='EVENT') { state.eventMarks.unshift({utc:context.now,legId:state.legId,dfdr:true}); state.eventMarks=state.eventMarks.slice(0,100); return true; }
    return null;
  }
  function monitor(state, context, registry, second, sample) {
    for (const rule of state.rules) {
      const value=registry[rule.parameterId]?.value;
      const eligible=!rule.eligibleFlightModes?.length||rule.eligibleFlightModes.includes(state.mode);
      const over=eligible&&Number.isFinite(value)&&(rule.direction==='HIGH'?value>rule.threshold:value<rule.threshold);
      let event=state.violations[rule.id];
      if(over){ if(!event) event=state.violations[rule.id]={start:second,last:second,peak:value,tol:0};
        if(second===event.last+1)event.tol++; else if(second>event.last+1)event.tol=0;
        event.last=second; event.peak=rule.direction==='HIGH'?Math.max(event.peak,value):Math.min(event.peak,value);
        if(rule.replayRequired&&!event.replayStarted&&event.tol>=rule.minimumDurationSeconds){event.replayStarted=true;const side=rule.parameterId.endsWith('-L')?'L':rule.parameterId.endsWith('-R')?'R':null;const speed=rule.reportType==='MAX SPEED REPORT';capture(state,context,speed?'MAX SPEED REPORT':'ENGINE EXCEEDANCE RMR',side,rule.reason||rule.parameterId,speed?20:60,speed?20:60,event.start,{triggerId:rule.id});}
      } else if(event) {
        if(event.tol>=rule.minimumDurationSeconds){
          const side=rule.parameterId.endsWith('-L')?'L':rule.parameterId.endsWith('-R')?'R':null;
          const fields={triggerId:rule.id,peak:event.peak,tol:event.tol,reason:rule.reason||rule.parameterId,engineSide:side,eventAtUtc:event.start*1000,snapshot:sample.values};
          store(state,header(state,context,rule.reportType||'ENGINE EXCEEDANCE REPORT',fields));
        }
        delete state.violations[rule.id];
      }
    }
  }
  function tick(state, context) {
    const { system, db, now, powered }=context;
    const second=Math.floor(now/1000);
    if(!powered){state.powerAt=null;state.firstStart=false;state.mode='SD';finalize(state,second,null,false);return;}
    if(state.powerAt==null){state.powerAt=now;state.lastSecond=null;state.mode='PO';}
    if(second===state.lastSecond)return;
    const last=state.lastSecond;state.lastSecond=second;
    const pos=system.snapshot.position, engines=['L','R'].some(side=>Number(state.inputs['N2-'+side])>0);
    const start=state.pending.some(job=>job.report.reportType==='ENGINE START REPORT');
    const previous=state.mode;
    state.mode=flightMode(previous,{powered,ground:system.onGround,speed:pos.speed,phase:system.vertical.flightPhase,altitude:pos.alt,verticalSpeed:pos.verticalSpeed,engines,start});
    if(!system.onGround&&state.wasGround!==false){beginLeg(state);state.maxima={...initial().maxima};} if(state.mode==='SD'&&previous==='TI')state.legActive=false; state.wasGround=system.onGround;
    const registry=parameters(state,context); const sample={second,values:compact(registry)};
    state.buffer.push(sample);state.buffer=state.buffer.filter(item=>item.second>=second-120);
    finalize(state,second,sample,true); monitor(state,context,registry,second,sample);
    const qar=state.qar; if(qar.manualUntil!=null&&(now>=qar.manualUntil||previous!=='SD'&&state.mode==='SD'||state.engineWasRunning&&!engines))qar.manualUntil=null;state.engineWasRunning=engines;
    qar.automatic=!system.onGround||engines; if((qar.automatic||qar.manualUntil!=null)&&qar.installed&&!qar.writeFail&&qar.used<qar.capacity)qar.used++;
    const max=state.maxima;const g=registry.G.value,ra=registry.RA.value;
    if(Number.isFinite(g)&&Number.isFinite(ra)&&(!system.onGround&&ra>200||max.history.length&&state.mode!=='TI')){max.history.push({second,g});max.history=max.history.filter(x=>x.second>=second-1200);max.gmx=Math.max(...max.history.map(x=>x.g));max.gmn=Math.min(...max.history.map(x=>x.g));}
    if(Number.isFinite(g)&&Number.isFinite(ra)&&!system.onGround&&(ra>200||max.gfmx!=null&&ra>=5)){max.gfmx=max.gfmx==null?g:Math.max(max.gfmx,g);max.gfmn=max.gfmn==null?g:Math.min(max.gfmn,g);}
    const cas=registry.CAS.value,mach=registry.MACH.value,flap=registry.FLAP.value;
    if(Number.isFinite(cas)){const k=pos.alt<10000?'low':'high';if(!max[k]||cas>max[k].cas)max[k]={cas,mach,alt:pos.alt,isfc:registry.ISFC.value};if(flap!=null&&(!max.byFlap[flap]||cas>max.byFlap[flap].cas))max.byFlap[flap]={cas,mach,alt:pos.alt};}
    const stable=state.mode==='ER'&&Math.abs(pos.verticalSpeed)<100;state.stable={aircraft:stable,engine:engines&&stable,seconds:stable&&last===second-1?state.stable.seconds+1:0};
    const faults=Object.keys(db.faults).filter(key=>db.faults[key]).concat(['L','R'].flatMap(side=>(system.snapshot.adirs?.[side]?.maintenanceCodes||[]).map(code=>'ADIRS-'+side+'-'+code)));for(const id of faults)if(!state.activeFaults.includes(id))state.faultHistory.unshift({id,utc:now,legId:state.legId});state.activeFaults=faults;state.faultHistory=state.faultHistory.slice(0,120);
  }
  function manual(state,context){
    const mode=state.options.remotePrint;const type=mode==='ENG'||mode==='DEF'&&context.system.onGround?'ENGINE DATA REPORT':mode==='PER'?'PERFORMANCE CHECK REPORT':'FLYING REPORT';
    const end=Math.floor(context.now/1000), samples=state.buffer.filter(s=>s.second>end-4&&s.second<=end);const snapshot={};
    if(type==='ENGINE DATA REPORT'&&samples.length===4&&samples.every((s,i)=>s.second===end-3+i)){
      for(const id of Object.keys(samples[0].values))if(engineMnemonics.some(key=>id===key+'-L'||id===key+'-R')&&samples.every(s=>Number.isFinite(s.values[id])))snapshot[id]=samples.reduce((sum,s)=>sum+s.values[id],0)/4;
    }else if(type!=='ENGINE DATA REPORT')Object.assign(snapshot,compact(parameters(state,context)));
    return store(state,header(state,context,type,{snapshot,samples,captureStatus:type==='ENGINE DATA REPORT'&&samples.length!==4?'PARTIAL':'COMPLETE'}));
  }
  function format(report,state){
    const lines=[report.reportType,'TRAINING DATA — SIMULATED',`ACID ${report.aircraftId}  FLT ${report.flightNumber||'---'}`,`DATE ${new Date(report.generatedAtUtc).toISOString().slice(0,10)}  LV ${report.origin||'----'} AR ${report.destination||'----'}`,`FLCT ${report.flightCount}  ISFC ${report.isfc} GMT ${new Date(report.eventAtUtc).toISOString().slice(11,19)}`,`SWID ${report.softwareId}  FM ${report.flightMode}`];
    if(report.reportType==='MAINTENANCE REPORT'){
      lines.push('QAR MEDIA LOW '+((report.maintenance?.qar??state.qar).capacity-(report.maintenance?.qar??state.qar).used<=300?'LOW':'OK'),'LIMIT EXCEEDANCE','RPT FLCT FLT DATE LV AR ISFC FM','REASON ENG PEAK TOL');
      const events=report.maintenance?.events ?? state.reports.filter(r=>r.peak!=null).slice(0,15);if(!events.length)lines.push('NO REPORT GENERATED');else for(const r of events)lines.push(`${r.reportNumber??r.id} ${r.flightCount} ${r.flightNumber} ${new Date(r.eventAtUtc).toISOString().slice(0,10)} ${r.origin} ${r.destination} ${r.isfc} ${r.flightMode}`,`${r.reason} ${r.engineSide??'-'} ${r.peak} ${r.tol}`);
      lines.push('REPLAY MEMORY BLOCK');const blocks=report.maintenance?.blocks??state.blocks;if(!blocks.length)lines.push('NO RPLY MEM BLOCKS GENERATED');else for(const b of blocks)lines.push(`BLK ${b.id}  ${b.reportId}`);
    }else{
      if(report.reason)lines.push('REASON '+report.reason+' / '+(report.engineSide??'—'));
      if(report.captureStatus)lines.push('CAPTURE '+report.captureStatus+' '+report.samples.length+' SAMPLES');
      for(const [id,value] of Object.entries(report.snapshot))lines.push(id.padEnd(12)+' '+value);
      for(const sample of report.samples)lines.push(`${new Date(sample.second*1000).toISOString().slice(11,19)} ${Object.entries(sample.values).map(([k,v])=>k+'='+v).join(' ')}`);
    }return lines;
  }
  const busAddresses=[{label:'001',sdi:'0',port:'1',format:'SIM',id:'GSPD'},{label:'002',sdi:'0',port:'1',format:'SIM',id:'ALT'},{label:'003',sdi:'0',port:'1',format:'SIM',id:'N1-L'},{label:'003',sdi:'1',port:'1',format:'SIM',id:'N1-R'}];
  const qarAddresses=[{subframe:1,word:1,id:'ISFC'},{subframe:1,word:2,id:'GSPD'},{subframe:1,word:3,id:'ALT'},{subframe:2,word:1,id:'N1-L'},{subframe:3,word:1,id:'N1-R'}];
  function busValue(address,registry){const mapping=busAddresses.find(item=>['label','sdi','port','format'].every(key=>item[key]===address[key]));const p=mapping&&registry[mapping.id];return {mapping,parameter:p??null,raw:null,ssm:p?.validity==='NORMAL'?'NORMAL':p?.validity==='FAILURE'?'FAIL':'NCD',verification:'SIMULATED ADDRESS / RAW WORD UNVERIFIED'};}
  function qarValue(state,address){const mapping=qarAddresses.find(item=>item.subframe===address.subframe&&item.word===address.word);const sample=state.buffer.at(-1);const value=mapping&&sample?.values[mapping.id];return {mapping,value:value??null,second:sample?.second??null};}
  const api={busAddresses,qarAddresses,busValue,qarValue,modes,reportTypes,parameterSets,initial,restore,flightMode,parameters,header,store,tick,event,capture,manual,format,compact};
  if(typeof module==='object')module.exports=api;else root.McduAcms=api;
})(globalThis);
