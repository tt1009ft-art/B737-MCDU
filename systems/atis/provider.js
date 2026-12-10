(function(root){
  'use strict';
  const station=typeof module==='object'?require('../acars/virtual-ground-station'):root.McduGroundStation;
  const initial=()=>({enabled:false,endpoint:'',records:[],lastSuccess:null,lastFailure:null,lastAttempt:null,status:'MOCK TRAINING',requestStatus:null});
  const validAirport=value=>/^[A-Z]{4}$/.test(value||'');
  const serviceType=service=>service==='ARRIVAL ATIS'?'ARRIVAL':service==='DEPARTURE ATIS'?'DEPARTURE':null;
  const identity=r=>[r.airportIcao,r.serviceType,r.informationCode,r.issuedAtUtc,r.rawText].join('|');
  const issued=r=>typeof r.issuedAtUtc==='number'?r.issuedAtUtc:Date.parse(r.issuedAtUtc);
  function validate(record){return record&&validAirport(record.airportIcao)&&['ARRIVAL','DEPARTURE','COMBINED'].includes(record.serviceType)&&typeof record.rawText==='string'&&record.rawText.trim()&&typeof record.source==='string'&&record.source.trim()&&Number.isFinite(issued(record))&&Number.isFinite(record.retrievedAtUtc)&&record.simulated!==true;}
  function merge(state,records,now){if(!Array.isArray(records)||records.some(r=>!validate(r)))throw Error('INVALID ATIS RECORD');const all=new Map(state.records.map(r=>[identity(r),r]));for(const record of records)all.set(identity(record),{...record,receivedByPwaAtUtc:now});state.records=[...all.values()].sort((a,b)=>issued(b)-issued(a)).slice(0,100);state.lastSuccess=now;state.status='AUTHORIZED CACHE';}
  function targets(route,alternate,selected){return [...new Set([route?.origin,route?.dest,alternate,selected].filter(validAirport))];}
  function lookup(state,airport,service){const type=serviceType(service);return type?state.records.find(r=>r.airportIcao===airport&&(r.serviceType===type||r.serviceType==='COMBINED'))??null:null;}
  function format(record){return {title:'ATIS/AEIS',lines:['RECORDED ATIS - TRAINING ONLY',record.airportIcao+' '+record.serviceType,record.informationCode||'---',new Date(issued(record)).toISOString(),...record.rawText.split(/\r?\n/)],payload:{atisRecord:{...record}},from:'AUTHORIZED CACHE',advisory:'ATIS',atis:true};}
  function response(state,payload,utc){if(payload.mode==='STOP AUTO-UPDATES')return {title:'ATIS UPDATE',lines:['TRAINING DATA','AUTO UPDATE STOPPED'],payload,from:'VIRTUAL GROUND'};if(!state.enabled)return station.response('ATIS',payload,utc);const record=lookup(state,payload.station,payload.service);state.requestStatus=record?'AVAILABLE':'UNAVAILABLE';return record?format(record):null;}
  function freshness(state,now){if(!state.enabled)return 'MOCK TRAINING';if(!state.records.length)return 'UNAVAILABLE';return state.lastSuccess==null||state.lastFailure>state.lastSuccess||now-state.lastSuccess>120000?'STALE / OFFLINE':'AUTHORIZED CACHE';}
  function endpoint(value){try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password&&!url.search&&!url.hash?url:null;}catch{return null;}}
  async function refresh(state,airports,fetcher=fetch,now=Date.now()){
    if(!state.enabled||!airports.length||!endpoint(state.endpoint))return false;
    state.lastAttempt=now;try{const url=endpoint(state.endpoint);url.searchParams.set('airports',airports.join(','));const response=await fetcher(url.href,{method:'GET',cache:'no-store',credentials:'omit',redirect:'error'});if(!response.ok)throw Error('UNAVAILABLE');const payload=await response.json();merge(state,payload.records,now);return true;}catch{state.lastFailure=now;state.status=freshness(state,now);return false;}
  }
  const api={initial,validAirport,serviceType,identity,issued,validate,merge,targets,lookup,format,response,freshness,endpoint,refresh};if(typeof module==='object')module.exports=api;else root.McduAtisProvider=api;
})(globalThis);
