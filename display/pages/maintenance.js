(function(root){
  'use strict';
  const bite=typeof module==='object'?require('../../systems/maintenance-bite'):root.McduMaintenanceBite;
  const maps={
    'MAINT INDEX':[['FMCS','ENGINES'],['DFCS','APU'],['A/T','FQIS'],['ADIRS'],['CDS'],['INDEX']],
    'ADIRS BITE':[['ADIRS L'],['ADIRS R'],[],[],[],['INDEX']],
    'MAINT SYSTEM':[['CURRENT STATUS'],['FAULT HISTORY'],['GROUND TEST'],['IDENT/CONFIG'],['INPUT MONITORING'],['INDEX','PRINT']],
    'MAINT SYSTEM STATUS':[['STATUS'],['STATUS'],['STATUS'],['STATUS'],['STATUS'],['INDEX','PRINT']],
    'MAINT SYSTEM HISTORY':[['FAULT'],['FAULT'],['FAULT'],['FAULT'],['FAULT'],['INDEX','ERASE']],
    'MAINT SYSTEM TEST':[['START','ABORT'],['TEST CATEGORY'],['RESULT'],['REASON'],[],['INDEX','PRINT']],
    'MAINT SYSTEM IDENT':[['SYSTEM'],['CONFIG'],['INTERFACE'],[],[],['INDEX','PRINT']],
    'MAINT SYSTEM INPUT':[['DATA'],['DATA'],['DATA'],[],[],['INDEX']],
    'DFCS BITE LIBRARY':[['10 CURRENT','11 AUTOPILOT'],['12 FLT DIRECTOR','13 MACH TRIM'],['14 SPEED TRIM','15 ALT ALERT'],['20 HISTORY','60 LIBRARY'],[],['INDEX']]
  };
  function render(page,ctx,{T,L,A,P}){
    const {system,db,state,fault}=ctx;const selected=state.maintSystem||'FMCS';const cmd=(v,key,arg)=>A(v,'maint',[key,arg]);const pick=(name,right=false)=>cmd(right?name+'>':'<'+name,'select',name);const go=(v,p)=>L(v,p);const back=go('<INDEX','MAINT SYSTEM');const print=cmd('PRINT>','print');const view=(rows,total=1,title=page)=>({rows:P(...rows),total,title,indicator:(Math.min(total-1,state.catalog)+1)+'/'+total});
    switch(page){
      case 'MAINT INDEX':return view([[pick('FMCS'),pick('ENGINES',true)],[pick('DFCS'),pick('APU',true)],[pick('A/T'),pick('FQIS',true)],[go('<ADIRS','ADIRS BITE')],[go('<CDS','CDS')],[go('<INDEX','INIT/REF INDEX')]]);
      case 'ADIRS BITE':return view([[pick('ADIRS L')],[pick('ADIRS R')],[],[],[],[go('<INDEX','MAINT INDEX')]]);
      case 'MAINT SYSTEM':return view([[go('<CURRENT STATUS','MAINT SYSTEM STATUS')],[go(selected.startsWith('ADIRS')?'<INFLIGHT FAULT':'<FAULT HISTORY','MAINT SYSTEM HISTORY')],[go('<GROUND TEST','MAINT SYSTEM TEST')],[go('<IDENT/CONFIG','MAINT SYSTEM IDENT')],[selected.startsWith('ADIRS')?T('INPUT MONITORING','INOP'):selected==='FQIS'?go('<INPUT MONITOR','MAINT SYSTEM INPUT'):selected==='DFCS'?go('<BITE LIBRARY','DFCS BITE LIBRARY'):T('INPUT MONITORING','UNVERIFIED')],[go('<INDEX',selected.startsWith('ADIRS')?'ADIRS BITE':'MAINT INDEX'),print]],1,selected+' BITE');
      case 'MAINT SYSTEM STATUS':{
        if(selected.startsWith('ADIRS')){const u=system.snapshot.adirs[selected.at(-1)];return view([[T('POWER',u.powerSource),T('DC VOLTAGE',u.dcVoltage+'V')],[T('SELECTED',u.selectedMode),T('IR MODE',u.actualIrMode)],[T('IR',u.irValid?'VALID':'NCD'),T('ADR',u.adrValid?'VALID':'NCD')],[T('ALIGN',u.annunciators.align),T('FAULT',u.lamps.fault?'ON':'OFF')],[T('STATUS CODE',u.maintenanceCodes.join(' ')||'NONE')],[back,print]],1,selected+' STATUS');}
        const ids=bite.catalog[selected]||[];const items=ids.slice(state.catalog*5,state.catalog*5+5);return view([...Array.from({length:5},(_,i)=>items[i]?[T(items[i].toUpperCase(),fault(items[i])?'FAULT':'NORMAL (SIM)')]:[]),[back,print]],Math.max(1,Math.ceil(ids.length/5)),selected+' STATUS');}
      case 'MAINT SYSTEM HISTORY':{const items=db.maint.history.filter(r=>r.sourceSystem.includes(selected)).concat(selected.startsWith('ADIRS')?(system.snapshot.adirs[selected.at(-1)].faultMemory||[]).map(r=>({detectedFlightLegId:'IRS CODE',id:r.code})):[]);return view([...Array.from({length:5},(_,i)=>items[state.catalog*5+i]?[T(items[state.catalog*5+i].detectedFlightLegId,items[state.catalog*5+i].id)]:!i?[T('','NO FAULT')]:[]),[back,selected==='FQIS'?cmd('ERASE>','erase'):null]],Math.max(1,Math.ceil(items.length/5)),selected+' HISTORY');}
      case 'MAINT SYSTEM TEST':{const session=db.maint.session?.system===selected?db.maint.session:null;return view([[cmd('<START','start'),cmd('ABORT>','abort')],[cmd('TYPE '+(state.maintTest||'GROUND'),'category')],[T('RESULT',session?.status==='PASS'?'PASS (SIM)':session?.status||'READY')],[T('REASON',session?.reason||'--')],[],[back,print]],1,selected+' TEST');}
      case 'MAINT SYSTEM IDENT':return view([[T('SYSTEM',selected)],[T('CONFIG','TRAINING')],[T('INTERFACE',['ENGINES','APU'].includes(selected)?'DEU BUFFER (SIM)':'SOFTWARE BUS')],[],[],[back,print]],1,selected+' IDENT/CONFIG');
      case 'MAINT SYSTEM INPUT':return view([[T('FUEL TOTAL KG',system.performance.actualFuelWeightKg??'UNAVAILABLE')],[T('LEFT TANK',db.aircraftInputs.tanks?.L?.toFixed(0)??'UNAVAILABLE'),T('CENTER',db.aircraftInputs.tanks?.C?.toFixed(0)??'UNAVAILABLE')],[T('RIGHT TANK',db.aircraftInputs.tanks?.R?.toFixed(0)??'UNAVAILABLE')],[],[],[back]],1,'FQIS INPUT');
      case 'DFCS BITE LIBRARY':return view([[go('<10 CURRENT','MAINT SYSTEM STATUS'),T('11 AUTOPILOT','UNVERIFIED')],[T('12 FLT DIRECTOR','UNVERIFIED'),T('13 MACH TRIM','UNVERIFIED')],[T('14 SPEED TRIM','UNVERIFIED'),T('15 ALT ALERT','UNVERIFIED')],[go('<20 HISTORY','MAINT SYSTEM HISTORY'),T('60 LIBRARY','SIM')],[],[back]]);
      default:return null;
    }
  }
  const api={maps,render};if(typeof module==='object')module.exports=api;else root.McduMaintPages=api;
})(globalThis);
