(function(root){
  'use strict';
  const model=typeof module==='object'?require('./recorded-dataset'):root.McduRecordedAtis;
  const type='RECORDED_FACTUAL_SUMMARY';
  const actualTypes=['ARRIVAL','DEPARTURE','COMBINED'];
  const nonblank=(v,max=500)=>typeof v==='string'&&v.trim()&&v.length<=max;
  const nullableNumber=(v,lo,hi)=>v===null||Number.isFinite(v)&&v>=lo&&v<=hi;
  const nullableDate=v=>v===null||!!model.date(v);
  const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  const optional=(v,f)=>v===null||f(v);
  function requireCondition(condition,message){if(!condition)throw Error(message);}
  function approvalValid(approval,now=Date.now()){
    const expires=model.date(approval?.expiresAtUtc);
    return approval?.localStorageAllowed===true&&nonblank(approval?.sourceName,80)&&nonblank(approval?.evidence,5000)&&
      typeof approval?.printExportAllowed==='boolean'&&!!expires&&Date.parse(expires)>now&&Date.parse(expires)<=now+14*86400000;
  }
  function cleanFields(f){
    requireCondition(object(f),'Invalid observed fields');
    const w=f.wind,v=f.visibility;
    requireCondition(optional(w,x=>object(x)&&nullableNumber(x.directionDeg,0,360)&&
      optional(x.directionRangeDeg,r=>Array.isArray(r)&&r.length===2&&r.every(n=>Number.isFinite(n)&&n>=0&&n<=360))&&
      typeof x.variable==='boolean'&&nullableNumber(x.speed,0,300)&&nullableNumber(x.gust,0,300)&&['KT','MPS'].includes(x.unit)),'Invalid wind fields');
    requireCondition(optional(v,x=>object(x)&&typeof x.cavok==='boolean'&&nullableNumber(x.value,0,100000)&&
      [null,'M','KM','SM'].includes(x.unit)&&[null,'AS_REPORTED','>=','>','CODE_9999'].includes(x.qualifier)&&
      (x.cavok||x.value===null||x.unit!==null)),'Invalid visibility fields');
    requireCondition(nullableNumber(f.temperatureC,-100,70)&&nullableNumber(f.dewPointC,-100,70)&&
      nullableNumber(f.pressure,0,1200)&&[null,'HPA','INHG'].includes(f.pressureUnit)&&
      (f.pressure===null||f.pressureUnit!==null),'Invalid temperature/pressure fields');
    for(const k of ['arrivalRunways','departureRunways'])requireCondition(Array.isArray(f[k])&&f[k].length<=36&&f[k].every(v=>typeof v==='string'&&/^(0[1-9]|[12][0-9]|3[0-6])[LRC]?$/.test(v)),'Invalid runway fields');
    return {wind:w===null?null:{directionDeg:w.directionDeg,directionRangeDeg:w.directionRangeDeg,variable:w.variable,speed:w.speed,gust:w.gust,unit:w.unit},
      visibility:v===null?null:{cavok:v.cavok,value:v.value,unit:v.unit,qualifier:v.qualifier},
      temperatureC:f.temperatureC,dewPointC:f.dewPointC,pressure:f.pressure,pressureUnit:f.pressureUnit,
      arrivalRunways:[...f.arrivalRunways],departureRunways:[...f.departureRunways]};
  }
  async function validate(input,targets,approval,now=Date.now()){
    requireCondition(approvalValid(approval,now),'PRIVATE STORAGE PERMISSION REQUIRED');
    const m=input?.manifest,records=input?.records;
    requireCondition(m?.schemaVersion===2&&model.validVersion(m.datasetVersion)&&m.trainingOnly===true&&m.publicReleaseReady===false&&
      m.licensedFullTextRecordCount===0&&Array.isArray(records)&&records.length>0&&records.length<=5000,'Invalid factual summary manifest');
    const airports=new Set(targets);
    requireCondition(airports.size===49&&m.targetAirportCount===49&&[...airports].every(model.validAirport),'49 target airports required');
    requireCondition(m.factualRecordCount===records.length,'Manifest record count mismatch');
    const seen=new Set(),out=[];
    for(const raw of records){
      requireCondition(object(raw)&&nonblank(raw.recordId,160)&&/^[A-Za-z0-9_.:-]+$/.test(raw.recordId)&&!seen.has(raw.recordId),'Invalid or duplicate summary ID');
      requireCondition(airports.has(raw.airportIcao)&&actualTypes.includes(raw.serviceType)&&
        ['SOURCE_LABEL','INFERRED_BOTH_OPERATIONS_GENERIC_REPORT'].includes(raw.serviceTypeBasis)&&
        (raw.serviceTypeBasis==='SOURCE_LABEL'||raw.serviceType==='COMBINED'),'Invalid summary airport/service');
      requireCondition(raw.rawText===null&&raw.recordStatus==='FACTUAL_FIELDS_ONLY_NOT_FULL_ATIS'&&
        raw.currentValidity==='UNVERIFIED_HISTORICAL_SNAPSHOT'&&raw.trainingOnly===true&&raw.publicReleaseEligible===false,
        'Summary cannot be a public or full-text record');
      requireCondition((raw.informationCode===null||/^[A-Z]$/.test(raw.informationCode))&&nullableDate(raw.sourceLabelTimeUtc)&&
        nullableDate(raw.issuedAtUtc)&&nullableDate(raw.retrievedAtUtc)&&
        !(raw.issuedAtUtc&&raw.retrievedAtUtc&&Date.parse(raw.retrievedAtUtc)<Date.parse(raw.issuedAtUtc)),'Invalid source timestamp or code');
      requireCondition(raw.sourceName===approval.sourceName&&nonblank(raw.sourceUrl,500),'Source license mismatch');
      let url;try{url=new URL(raw.sourceUrl);}catch{}
      requireCondition(url?.protocol==='https:'&&!url.username&&!url.password&&!url.search&&!url.hash,'Invalid source URL');
      const fields=cleanFields(raw.observedFields);
      const record={recordId:raw.recordId,airportIcao:raw.airportIcao,serviceType:raw.serviceType,serviceTypeBasis:raw.serviceTypeBasis,
        informationCode:raw.informationCode,sourceLabelTimeUtc:raw.sourceLabelTimeUtc,issuedAtUtc:raw.issuedAtUtc,retrievedAtUtc:raw.retrievedAtUtc,
        sourceName:raw.sourceName,sourceUrl:url.href,observedFields:fields,datasetVersion:m.datasetVersion,dataType:type,rawText:null,
        trainingOnly:true,publicReleaseEligible:false,printExportAllowed:approval.printExportAllowed,licenseExpiresAtUtc:model.date(approval.expiresAtUtc)};
      record.contentHash=await model.hash(JSON.stringify({recordId:record.recordId,airportIcao:record.airportIcao,serviceType:record.serviceType,
        serviceTypeBasis:record.serviceTypeBasis,informationCode:record.informationCode,sourceLabelTimeUtc:record.sourceLabelTimeUtc,
        issuedAtUtc:record.issuedAtUtc,retrievedAtUtc:record.retrievedAtUtc,sourceName:record.sourceName,sourceUrl:record.sourceUrl,observedFields:fields}));
      seen.add(raw.recordId);out.push(record);
    }
    const covered=new Set(out.map(r=>r.airportIcao)),missing=[...airports].filter(a=>!covered.has(a)).sort();
    requireCondition(m.airportsWithFacts===covered.size&&Array.isArray(m.missingAirports)&&
      JSON.stringify([...m.missingAirports].sort())===JSON.stringify(missing),'Manifest airport coverage mismatch');
    const searchable=out.filter(r=>r.serviceTypeBasis==='SOURCE_LABEL');
    return {version:m.datasetVersion,trainingOnly:true,sourceName:approval.sourceName,expiresAtUtc:model.date(approval.expiresAtUtc),
      printExportAllowed:approval.printExportAllowed,licenseEvidence:approval.evidence.trim(),records:out,
      airportCount:covered.size,recordCount:out.length,searchableAirportCount:new Set(searchable.map(r=>r.airportIcao)).size,
      searchableRecordCount:searchable.length,missingAirports:missing};
  }
  const usable=(r,now=Date.now())=>r?.dataType===type&&r.trainingOnly===true&&r.publicReleaseEligible===false&&
    Number.isFinite(Date.parse(r.licenseExpiresAtUtc))&&Date.parse(r.licenseExpiresAtUtc)>now;
  const identity=r=>[r.datasetVersion,r.recordId,r.issuedAtUtc||r.sourceLabelTimeUtc||'',r.contentHash].join('|');
  function lookup(dataset,airport,service,after=null,earliest=false,now=Date.now()){
    if(!dataset||Date.parse(dataset.expiresAtUtc)<=now)return {status:'SUMMARY PERMISSION REQUIRED',record:null};
    const wanted=model.serviceType(service);
    if(!wanted||!model.validAirport(airport))return {status:'SUMMARY SERVICE UNAVAILABLE',record:null};
    const matches=dataset.records.filter(r=>usable(r,now)&&r.airportIcao===airport&&r.serviceTypeBasis==='SOURCE_LABEL'&&
      (r.serviceType===wanted||r.serviceType==='COMBINED')).sort((a,b)=>
      String(b.issuedAtUtc||b.sourceLabelTimeUtc||'').localeCompare(String(a.issuedAtUtc||a.sourceLabelTimeUtc||''))||
      Number(b.serviceType===wanted)-Number(a.serviceType===wanted));
    if(!matches.length)return {status:'SUMMARY NOT RECORDED',record:null};
    if(after){
      const index=matches.findIndex(r=>identity(r)===after);
      if(index===0)return {status:'NO NEW RECORD',record:null};
      if(index>0)return {status:'SUMMARY AVAILABLE',record:matches[index-1]};
      // A different installed version is not itself evidence of a newer broadcast.
      const prior=Date.parse(after.split('|')[2]);
      const newer=Number.isFinite(prior)?matches.filter(r=>Date.parse(r.issuedAtUtc||r.sourceLabelTimeUtc)>prior):[];
      return newer.length?{status:'SUMMARY AVAILABLE',record:newer.at(-1)}:{status:'NO NEW RECORD',record:null};
    }
    return {status:'SUMMARY AVAILABLE',record:earliest?matches.at(-1):matches[0]};
  }
  function lines(r){
    const f=r.observedFields,w=f.wind,v=f.visibility;
    const labelTime=r.sourceLabelTimeUtc?['SOURCE LABEL UTC',r.sourceLabelTimeUtc]:['LABEL TIME UNAVAILABLE'];
    const result=['ATIS DATA SUMMARY','TRAINING ONLY','NOT ORIGINAL ATIS','VALIDITY UNVERIFIED',r.airportIcao+' '+r.serviceType,
      'INFO '+(r.informationCode??'---'),...labelTime,r.issuedAtUtc?'ISSUED '+r.issuedAtUtc:'ISSUE TIME UNVERIFIED'];
    if(w){const d=w.variable?'VRB':w.directionRangeDeg?w.directionRangeDeg.join('-'):w.directionDeg===null?'---':String(w.directionDeg).padStart(3,'0');
      result.push('WIND '+d+' '+(w.speed??'---')+(w.gust===null?'':' G'+w.gust)+' '+w.unit);}
    if(v)result.push(v.cavok?'VIS CAVOK':'VIS '+(v.qualifier==='CODE_9999'?'CODE ':'')+(['>=','>'].includes(v.qualifier)?v.qualifier:'')+(v.value??'---')+' '+(v.unit??''));
    if(f.temperatureC!==null)result.push('TEMP '+f.temperatureC+' C');
    if(f.dewPointC!==null)result.push('DEW '+f.dewPointC+' C');
    if(f.pressure!==null)result.push('PRESS '+f.pressure+' '+f.pressureUnit);
    if(f.arrivalRunways.length)result.push('ARR RWY '+f.arrivalRunways.join('/'));
    if(f.departureRunways.length)result.push('DEP RWY '+f.departureRunways.join('/'));
    result.push('SOURCE '+r.sourceName,'DATASET '+r.datasetVersion,'VALIDITY UNVERIFIED');
    return result;
  }
  function format(r,now=Date.now()){
    if(!usable(r,now))return null;
    return {title:'ATIS DATA SUMMARY',lines:lines(r),payload:{atisRecord:JSON.parse(JSON.stringify(r))},
      from:'RECORDED FACTUAL SUMMARY',advisory:'ATIS',atis:true};
  }
  const api={type,approvalValid,validate,usable,identity,lookup,lines,format};
  if(typeof module==='object')module.exports=api;else root.McduAtisSummary=api;
})(globalThis);
