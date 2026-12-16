(function (root) {
  'use strict';
  const catalog = {
    'FMCS': ['fmc1','fmc2','cdu','cdu2','navDatabase','fmc1Ofp','fmc2Ofp','airframePin','enginePin'],
    'DFCS':['fcc'],'A/T':['autothrottle','eecL','eecR'],'ADIRS L':['adiruL','adiruIrL','adiruAdrL','adiruAcL','adiruDcL','adiruLowDcL','irsMotionL'],
    'ADIRS R':['adiruR','adiruIrR','adiruAdrR','adiruAcR','adiruDcR','adiruLowDcR','irsMotionR'], 'CDS':['deu','deu2','du','duCaptIn','duFoIn','duFoOut','duUpper','duLower','efisL','efisR'],
    'ENGINES':['eecL','eecR','deu','deu2'],'APU':['apuEcu','deu','deu2'],'FQIS':['fqis']
  };
  const initial=()=>({history:[],active:[],session:null});
  function update(state, faults, leg, now) {
    const active=Object.values(catalog).flat().filter((id,i,all)=>all.indexOf(id)===i&&faults(id));
    for(const id of active)if(!state.active.includes(id))state.history.unshift({id,sourceSystem:Object.keys(catalog).filter(key=>catalog[key].includes(id)),detectedAtUtc:now,detectedFlightLegId:leg,active:true,verification:'SIMULATED'});
    for(const item of state.history)if(item.active&&!active.includes(item.id)){item.active=false;item.clearedAtUtc=now;}
    state.active=active;const legs=[...new Set(state.history.map(item=>item.detectedFlightLegId))].slice(0,40);state.history=state.history.filter(item=>legs.includes(item.detectedFlightLegId)).slice(0,300);
  }
  function eligibility(system, context, category='AUTO') {
    if(!context.ground)return 'ON GROUND REQUIRED';
    if(system==='A/T'&&(!context.fmcValid||context.apEngaged||!context.enginesStopped))return 'A/T BITE INOP';
    if(category==='SURFACE'&&!context.hydraulic)return 'HYD POWER REQUIRED';
    return null;
  }
  function request(state,system,test,context,now){
    if(state.session?.status==='IN_PROGRESS')return false;
    const reason=eligibility(system,context,test==='SURFACE'?'SURFACE':'AUTO');
    const implemented=['FMCS','DFCS','A/T','ADIRS L','ADIRS R','FQIS'].includes(system)&&['GROUND','AUTO','INTERACTIVE','SURFACE'].includes(test);
    state.session={system,test,status:reason?'INHIBITED':implemented?'IN_PROGRESS':'NOT IMPLEMENTED',reason,started:now};return true;
  }
  function tick(state,context,now,fault){const s=state.session;if(!s||s.status!=='IN_PROGRESS')return false;if(eligibility(s.system,context,s.test==='SURFACE'?'SURFACE':'AUTO')){s.status='ABORTED';return true;}if(now-s.started<1800)return false;const adiru=s.system.startsWith('ADIRS')?context.adirs?.[s.system.at(-1)]:null;s.status=(catalog[s.system]||[]).some(fault)||adiru&&(adiru.faultActive||adiru.powerSource==='NONE'||!adiru.adrValid)?'FAIL':'PASS';s.completedAt=now;return true;}
  function abort(state){if(state.session?.status==='IN_PROGRESS')state.session.status='ABORTED';}
  function erase(state,system){state.history=state.history.filter(item=>!item.sourceSystem.includes(system));}
  const api={catalog,initial,update,eligibility,request,tick,abort,erase};if(typeof module==='object')module.exports=api;else root.McduMaintenanceBite=api;
})(globalThis);
