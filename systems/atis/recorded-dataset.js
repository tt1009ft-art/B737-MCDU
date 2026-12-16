(function (root) {
  'use strict';
  const types = ['ARRIVAL','DEPARTURE','COMBINED'];
  const dataTypes = ['RECORDED_REAL_ATIS','SYNTHETIC_TRAINING_ATIS'];
  const versionPattern = /^(\d{4})\.(\d{2})\.(\d{2})-r([1-9]\d*)$/;
  const validAirport = value => /^[A-Z]{4}$/.test(value || '');
  function date(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) return null;
    const timestamp = Date.parse(value);
    if (!Number.isFinite(timestamp)) return null;
    const iso = new Date(timestamp).toISOString();
    return iso.slice(0,19) === value.slice(0,19) ? iso : null;
  }
  function validVersion(value) {
    const parts = versionPattern.exec(value || '');
    return !!parts && !!date(`${parts[1]}-${parts[2]}-${parts[3]}T00:00:00Z`);
  }
  function compareVersion(a,b) {
    const av = versionPattern.exec(a), bv = versionPattern.exec(b);
    if (!av || !bv) throw Error('Invalid dataset version');
    for(let i=1;i<=4;i++){const delta=Number(av[i])-Number(bv[i]);if(delta)return Math.sign(delta);}
    return 0;
  }
  async function hash(value) {
    const bytes = new TextEncoder().encode(value);
    const digest = await root.crypto.subtle.digest('SHA-256',bytes);
    return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2,'0')).join('');
  }
  function sourceUrl(value) {
    try { const url=new URL(value);return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password ? url.href:null; } catch {return null;}
  }
  const nonblank = value => typeof value==='string'&&value.trim().length>0;
  const flag = value => value===true||value==='true'?true:value===false||value==='false'?false:null;
  function identity(record) { return [record.airportIcao,record.serviceType,record.issuedAtUtc,record.informationCode,record.contentHash].join('|'); }
  function serviceType(service) { return service==='ARRIVAL ATIS'?'ARRIVAL':service==='DEPARTURE ATIS'?'DEPARTURE':null; }
  async function normalize(input,{version,publicData=false,metadataAllowed=true}={}) {
    if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Invalid record');
    const airportIcao=String(input.airportIcao??'').toUpperCase().trim();
    const service=String(input.serviceType??'').toUpperCase().trim();
    const informationCode=input.informationCode==null||input.informationCode===''?null:String(input.informationCode).toUpperCase().trim();
    const rawText=input.rawText==null||input.rawText===''?null:input.rawText;
    const issuedAtUtc=input.issuedAtUtc==null||input.issuedAtUtc===''?null:date(input.issuedAtUtc);
    const retrievedAtUtc=input.retrievedAtUtc==null||input.retrievedAtUtc===''?null:date(input.retrievedAtUtc);
    const datasetVersion=version??input.datasetVersion;
    const redistributionPermitted=flag(input.redistributionPermitted),offlineStoragePermitted=flag(input.offlineStoragePermitted);
    const url=sourceUrl(input.sourceUrl);
    if(!validAirport(airportIcao))throw Error('Invalid ICAO');
    if(!types.includes(service))throw Error('Invalid service type');
    if(informationCode!==null&&!/^[A-Z]$/.test(informationCode))throw Error('Invalid information code');
    if(input.issuedAtUtc&&!issuedAtUtc||input.retrievedAtUtc&&!retrievedAtUtc)throw Error('Invalid UTC timestamp');
    if(!(nonblank(input.sourceName)&&url))throw Error('Missing or invalid source');
    if(!validVersion(datasetVersion))throw Error('Invalid dataset version');
    if(!dataTypes.includes(input.dataType))throw Error('Invalid data type');
    if(rawText!==null){
      if(!nonblank(rawText)||rawText.length>100000)throw Error('Invalid raw text');
      if(!informationCode||!issuedAtUtc||!retrievedAtUtc||Date.parse(retrievedAtUtc)<Date.parse(issuedAtUtc))throw Error('Raw record requires valid issue/retrieval times and code');
      if(offlineStoragePermitted!==true||!nonblank(input.licenseName)||!nonblank(input.licenseEvidence))throw Error('Offline permission and license evidence required');
      if(publicData&&redistributionPermitted!==true)throw Error('Public redistribution permission required');
    }else if(!metadataAllowed)throw Error('Raw ATIS text required');
    const contentHash=rawText===null?null:await hash(rawText);
    if(input.contentHash!=null&&input.contentHash!==contentHash)throw Error('Content hash mismatch');
    if(input.recordId!=null&&(!nonblank(input.recordId)||input.recordId.length>160))throw Error('Invalid record ID');
    const printExportPermitted=flag(input.printExportAllowed),archiveAllowed=flag(input.archiveAllowed);
    const record={recordId:input.recordId||`${airportIcao}-${service}-${(issuedAtUtc||'UNKNOWN').replace(/[:.]/g,'')}-${informationCode||'X'}-${contentHash?.slice(0,12)||'META'}`,airportIcao,serviceType:service,informationCode,issuedAtUtc,retrievedAtUtc,rawText,sourceName:input.sourceName,sourceUrl:url,redistributionPermitted,offlineStoragePermitted,licenseName:input.licenseName??null,licenseEvidence:input.licenseEvidence??null,datasetVersion,dataType:input.dataType,contentHash,...(rawText!==null?{printExportAllowed:printExportPermitted,archiveAllowed}: {})};
    return record;
  }
  function merge(existing,incoming) {
    const records=new Map(existing.map(r=>[identity(r),r]));
    for(const record of incoming){const key=identity(record),prior=records.get(key);if(!prior||Date.parse(record.retrievedAtUtc||0)>=Date.parse(prior.retrievedAtUtc||0))records.set(key,record);}
    return [...records.values()].sort((a,b)=>(Date.parse(b.issuedAtUtc)||0)-(Date.parse(a.issuedAtUtc)||0)||(Date.parse(b.retrievedAtUtc)||0)-(Date.parse(a.retrievedAtUtc)||0)||a.airportIcao.localeCompare(b.airportIcao)||a.serviceType.localeCompare(b.serviceType));
  }
  function stats(airports,records) {
    const real=records.filter(r=>r.dataType==='RECORDED_REAL_ATIS');
    const metadata=real.filter(r=>r.rawText===null),full=real.filter(r=>r.rawText!==null);
    return {targetAirportCount:airports.filter(a=>a.target!==false).length,installedAirportCount:new Set(records.map(r=>r.airportIcao)).size,
      verifiedMetadataAirportCount:new Set(metadata.map(r=>r.airportIcao)).size,metadataOnlyRecordCount:metadata.length,
      fullTextAirportCount:new Set(full.map(r=>r.airportIcao)).size,fullTextRecordCount:full.length,
      syntheticRecordCount:records.filter(r=>r.dataType==='SYNTHETIC_TRAINING_ATIS').length,recordCount:records.length};
  }
  function lookup(dataset,airport,service,after=null,earliest=false,dataType='RECORDED_REAL_ATIS') {
    if(!dataset)return {status:'DATASET INVALID',record:null};
    if(!validAirport(airport)||!dataset.airports.some(a=>a.icao===airport)&&!dataset.records.some(r=>r.airportIcao===airport))return {status:'AIRPORT NOT FOUND',record:null};
    const type=serviceType(service);if(!type)return {status:'SERVICE UNAVAILABLE',record:null};
    const matches=dataset.records.filter(r=>r.airportIcao===airport&&r.dataType===dataType);
    if(!matches.length)return {status:'ATIS NOT RECORDED',record:null};
    const typed=matches.filter(r=>r.serviceType===type||r.serviceType==='COMBINED');
    if(!typed.length)return {status:type+' ATIS UNAVAILABLE',record:null};
    const full=typed.filter(r=>r.rawText!==null);
    if(!full.length)return {status:'METADATA ONLY',record:null};
    if(after){
      const index=full.findIndex(r=>identity(r)===after);
      if(index===0)return {status:'NO NEW RECORD',record:null};
      if(index>0)return {status:'AVAILABLE',record:full[index-1]};
      const priorTime=Date.parse(after.split('|')[2]);
      if(Number.isFinite(priorTime)){const newer=full.filter(record=>Date.parse(record.issuedAtUtc)>=priorTime&&identity(record)!==after);return newer.length?{status:'AVAILABLE',record:newer.at(-1)}:{status:'NO NEW RECORD',record:null};}
    }
    return {status:'AVAILABLE',record:earliest?full.at(-1):full[0]};
  }
  function format(record) {
    return {title:'ATIS/AEIS',lines:[record.dataType==='SYNTHETIC_TRAINING_ATIS'?'SYNTHETIC ATIS - TRAINING ONLY':'RECORDED ATIS - TRAINING ONLY',record.airportIcao+' '+record.serviceType,'INFO '+record.informationCode,record.issuedAtUtc,...record.rawText.split(/\r?\n/)],payload:{atisRecord:JSON.parse(JSON.stringify(record))},from:'RECORDED DATASET',advisory:'ATIS',atis:true};
  }
  function parseWeather(rawText) {
    const text=String(rawText||'').toUpperCase();const find=regex=>regex.exec(text);
    const wind=find(/\b(\d{3}|VRB)(\d{2,3})(?:G(\d{2,3}))?KT\b/);const temp=find(/\b(M?\d{2})\/(M?\d{2})\b/);
    const qnh=find(/\b(?:QNH\s*|Q)(\d{4})\b/),altimeter=find(/\b(?:A|ALTIMETER\s*)(\d{4})\b/);
    const vis=find(/\b(?:VIS(?:IBILITY)?\s+)(\d+(?:\.\d+)?)\s*(KM|M|SM)\b/);
    const decode=t=>Number(t.replace('M','-'));
    const rvr=[...text.matchAll(/\bR(\d{2}[LRC]?)\/([MP]?\d{4})(?:V([MP]?\d{4}))?(FT)?\b/g)].map(m=>({runway:m[1],value:m[2],variable:m[3]||null,unit:m[4]?'FT':'M'}));
    const clouds=[...text.matchAll(/\b(?:FEW|SCT|BKN|OVC|VV)\d{3}(?:CB|TCU)?\b/g)].map(m=>m[0]);
    const wx=[...text.matchAll(/\b(?:[-+])?(?:TS|SH|FZ)?(?:RA|SN|DZ|BR|FG|HZ|DU|SA|GR|GS)\b/g)].map(m=>m[0]);
    const arr=find(/\b(?:ARR|ARRIVAL)(?:\s+RUNWAY|\s+RWY)?\s+(\d{2}[LRC]?)\b/);const dep=find(/\b(?:DEP|DEPARTURE)(?:\s+RUNWAY|\s+RWY)?\s+(\d{2}[LRC]?)\b/);
    const approach=find(/\b(ILS|RNAV|VOR|LOC|RNP)\s+(?:APPROACH|APCH)\b/),transition=find(/\b(?:TRANSITION LEVEL|TL)\s+(FL\s*\d{2,3}|\d{2,3})\b/);const condition=find(/\b(?:RWY|RUNWAY)\s+(?:CONDITION|COND)\s+(DRY|WET|CONTAMINATED)\b/);const remarks=find(/\b(?:RMK|REMARKS)\s+(.+)$/s);
    return {windDirectionDeg:wind&&wind[1]!=='VRB'?Number(wind[1]):null,windSpeedKt:wind?Number(wind[2]):null,gustKt:wind&&wind[3]?Number(wind[3]):null,
      visibility:vis?{value:Number(vis[1]),unit:vis[2]}:null,temperatureC:temp?decode(temp[1]):null,dewPointC:temp?decode(temp[2]):null,
      qnhHpa:qnh?Number(qnh[1]):null,altimeterInHg:altimeter?Number(altimeter[1])/100:null,runwayVisualRange:rvr.length?rvr:null,weather:wx.length?wx:null,cloud:clouds.length?clouds:null,arrivalRunway:arr?.[1]??null,departureRunway:dep?.[1]??null,approachType:approach?.[1]??null,transitionLevel:transition?.[1]??null,runwayCondition:condition?.[1]??null,operationalRemarks:remarks?.[1]??null};
  }
  function parseCsv(text) {
    const rows=[];let row=[],value='',quoted=false;
    for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}else if(c===','&&!quoted){row.push(value);value='';}else if(c==='\n'&&!quoted){row.push(value.replace(/\r$/,''));rows.push(row);row=[];value='';}else value+=c;}
    if(quoted)throw Error('Unterminated CSV quote');if(value||row.length){row.push(value.replace(/\r$/,''));rows.push(row);}
    const fields=rows.shift();if(!fields?.includes('airportIcao'))throw Error('CSV header airportIcao required');
    return rows.filter(row=>row.some(Boolean)).map(row=>{if(row.length!==fields.length)throw Error('CSV field count mismatch');return Object.fromEntries(fields.map((key,i)=>[key,row[i]||null]));});
  }
  function parseInput(text,format='JSON') {
    if(format==='CSV')return parseCsv(text);
    if(format==='XML'){
      if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('XML DTD/entities are disabled');
      if(typeof DOMParser==='undefined')throw Error('Use normalized XML conversion tool');
      const doc=new DOMParser().parseFromString(text,'application/xml');if(doc.querySelector('parsererror'))throw Error('Invalid XML');
      const records=[...doc.querySelectorAll('record')];if(!records.length)throw Error('XML requires record elements');
      return records.map(node=>Object.fromEntries([...node.children].map(child=>[child.localName,child.textContent])));
    }
    const input=JSON.parse(text);return Array.isArray(input)?input:Array.isArray(input.records)?input.records:[input];
  }
  async function validateDataset(manifest,airports,records,publicData=true) {
    if(manifest?.schemaVersion!==1||!validVersion(manifest.datasetVersion)||manifest.trainingOnly!==true||!Array.isArray(airports)||!Array.isArray(records))throw Error('Dataset manifest invalid');
    const ids=new Set();for(const a of airports){if(!validAirport(a.icao)||ids.has(a.icao))throw Error('Airport index invalid');ids.add(a.icao);}
    const normalized=[];const versions=new Set();const recordIds=new Set();
    for(const item of records){const record=await normalize(item,{version:manifest.datasetVersion,publicData});if(!ids.has(record.airportIcao))throw Error('Unknown airport in dataset');const id=identity(record);if(versions.has(id)||recordIds.has(record.recordId))throw Error('Duplicate record');versions.add(id);recordIds.add(record.recordId);normalized.push(record);}
    const actual=stats(airports,normalized);for(const [key,value] of Object.entries(actual))if(manifest[key]!=null&&manifest[key]!==value)throw Error('Manifest count mismatch: '+key);
    return {manifest:{...manifest,...actual},airports,records:merge([],normalized)};
  }
  const api={validAirport,validVersion,compareVersion,date,hash,identity,serviceType,normalize,merge,stats,lookup,format,parseWeather,parseCsv,parseInput,validateDataset};
  if(typeof module==='object')module.exports=api;else root.McduRecordedAtis=api;
})(globalThis);
