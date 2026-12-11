(function (root) {
  'use strict';
  const model=typeof module==='object'?require('./recorded-dataset'):root.McduRecordedAtis;
  const policy=typeof module==='object'?require('./license-policy'):root.McduAtisLicenses;
  const dbName='mcdu-recorded-atis-v1',storeName='datasets';
  function open() {
    return new Promise((resolve,reject)=>{const req=indexedDB.open(dbName,1);req.onupgradeneeded=()=>req.result.createObjectStore(storeName);req.onerror=()=>reject(req.error);req.onsuccess=()=>resolve(req.result);});
  }
  // Separate private summary slot: not part of public records, export or rollback.
  async function privateSummary(now=Date.now()) {
    const db=await open();
    try{return await new Promise((resolve,reject)=>{
      const tx=db.transaction(storeName,'readwrite'),store=tx.objectStore(storeName),req=store.get('privateSummary');let result=null;
      req.onsuccess=()=>{const candidate=req.result;if(candidate&&Number.isFinite(Date.parse(candidate.expiresAtUtc))&&Date.parse(candidate.expiresAtUtc)>now)result=candidate;else if(candidate)store.delete('privateSummary');};
      tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
    });}finally{db.close();}
  }
  async function removePrivateSummary() {
    const db=await open();
    try{await new Promise((resolve,reject)=>{
      const tx=db.transaction(storeName,'readwrite');tx.objectStore(storeName).delete('privateSummary');
      tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
    });}finally{db.close();}
  }
  async function installPrivateSummary(next,now=Date.now()) {
    if(!next||!Number.isFinite(Date.parse(next.expiresAtUtc))||Date.parse(next.expiresAtUtc)<=now)throw Error('PRIVATE STORAGE PERMISSION REQUIRED');
    const db=await open();let error=null;
    try{await new Promise((resolve,reject)=>{
      const tx=db.transaction(storeName,'readwrite'),store=tx.objectStore(storeName),req=store.get('privateSummary');
      req.onsuccess=()=>{
        const prior=req.result;
        if(prior&&Date.parse(prior.expiresAtUtc)>now){
          const cmp=model.compareVersion(next.version,prior.version);
          const keys=x=>JSON.stringify(x.records.map(r=>r.contentHash).sort());
          if(cmp<0||cmp===0&&keys(next)!==keys(prior)){error=Error('Private summary version conflict');tx.abort();return;}
        }
        store.put(next,'privateSummary');
      };
      tx.oncomplete=resolve;tx.onerror=()=>reject(error||tx.error);tx.onabort=()=>reject(error||tx.error);
    });}finally{db.close();}
  }
  async function stored(key) {
    const db=await open();try{return await new Promise((resolve,reject)=>{const tx=db.transaction(storeName,'readonly'),req=tx.objectStore(storeName).get(key);req.onsuccess=()=>resolve(req.result??null);req.onerror=()=>reject(req.error);});}finally{db.close();}
  }
  async function switchDataset(next) {
    const db=await open();try{await new Promise((resolve,reject)=>{const tx=db.transaction(storeName,'readwrite'),store=tx.objectStore(storeName),req=store.get('current');req.onsuccess=()=>{if(req.result){const prior=req.result;const privateIds=new Set((prior.privateRecords||[]).map(model.identity));const publicRecords=prior.records.filter(r=>!privateIds.has(model.identity(r)));if(policy.canArchive(publicRecords,prior.licenseRegistry))store.put({...prior,records:publicRecords,privateRecords:[],manifest:{...prior.manifest,...model.stats(prior.airports,publicRecords)}},'previous');else store.delete('previous');}store.put(next,'current');};tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}finally{db.close();}
  }
  async function rollback() {
    const db=await open();try{return await new Promise((resolve,reject)=>{const tx=db.transaction(storeName,'readwrite'),store=tx.objectStore(storeName),curr=store.get('current'),prev=store.get('previous');let restored=null;prev.onsuccess=()=>{if(prev.result){restored=preservePrivate(prev.result,curr.result);if(curr.result){const old=curr.result;const privateIds=new Set((old.privateRecords||[]).map(model.identity));const records=old.records.filter(r=>!privateIds.has(model.identity(r)));if(policy.canArchive(records,old.licenseRegistry))store.put({...old,records,privateRecords:[],manifest:{...old.manifest,...model.stats(old.airports,records)}},'previous');else store.delete('previous');}store.put(restored,'current');}};tx.oncomplete=()=>resolve(restored);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}finally{db.close();}
  }
  async function getText(path,fetcher=fetch,cache='default') {const res=await fetcher(path,{cache,credentials:'same-origin'});if(!res.ok)throw Error('Dataset asset unavailable: '+path);return res.text();}
  async function getManifest(base,fetcher=fetch,networkOnly=false) {const raw=await getText(base+'manifest.json'+(networkOnly?'?check=1':''),fetcher,networkOnly?'no-store':'default');const manifest=JSON.parse(raw);if(manifest.schemaVersion!==1||!model.validVersion(manifest.datasetVersion)||manifest.trainingOnly!==true||!Array.isArray(manifest.files))throw Error('Dataset manifest invalid');return manifest;}
  async function download(base,manifest,fetcher=fetch) {
    const raw=await getText(base+'airports.json?dataset='+encodeURIComponent(manifest.datasetVersion),fetcher,'no-store');
    if(await model.hash(raw)!==manifest.airportIndexHash)throw Error('Airport index hash mismatch');const airports=JSON.parse(raw);
    if(!Array.isArray(airports)||manifest.files.length!==airports.length||manifest.files.length>1000)throw Error('Dataset airport count mismatch');
    const seen=new Set();for(const file of manifest.files){if(!model.validAirport(file.airportIcao)||file.path!=='current/'+file.airportIcao+'.json'||seen.has(file.airportIcao)||!airports.some(a=>a.icao===file.airportIcao))throw Error('Invalid dataset file list');seen.add(file.airportIcao);}
    const groups=await Promise.all(manifest.files.map(async file=>{const text=await getText(base+file.path+'?dataset='+encodeURIComponent(manifest.datasetVersion),fetcher,'no-store');if(await model.hash(text)!==file.sha256)throw Error('Dataset hash mismatch: '+file.airportIcao);const json=JSON.parse(text);if(json.airportIcao!==file.airportIcao||!Array.isArray(json.records)||json.records.some(r=>r.airportIcao!==file.airportIcao||r.datasetVersion!==manifest.datasetVersion))throw Error('Dataset record airport mismatch');return json.records;}));
    const validated=await model.validateDataset(manifest,airports,groups.flat(),true);
    let licenseRegistry=null,collectionRegistry=null,releaseSummary=null;
    const hasReal=validated.records.some(r=>r.rawText!==null&&r.dataType==='RECORDED_REAL_ATIS');
    if(manifest.licenseHash||manifest.collectionRegistryHash||hasReal){
      if(!manifest.licenseHash||!manifest.collectionRegistryHash)throw Error('Public ATIS requires license and collection registries');
      const [licenseText,collectionText]=await Promise.all([getText(base+'licenses.json?dataset='+encodeURIComponent(manifest.datasetVersion),fetcher,'no-store'),getText(base+'ATIS_v5.0.1_collection_registry.json?dataset='+encodeURIComponent(manifest.datasetVersion),fetcher,'no-store')]);
      if(await model.hash(licenseText)!==manifest.licenseHash||await model.hash(collectionText)!==manifest.collectionRegistryHash)throw Error('ATIS registry hash mismatch');
      licenseRegistry=JSON.parse(licenseText);collectionRegistry=JSON.parse(collectionText);releaseSummary=policy.releaseSummary(validated,collectionRegistry,licenseRegistry);
      if(releaseSummary.fullTextRecords!==releaseSummary.licensedFullTextRecords)throw Error('Unapproved public ATIS license');
    }
    return {...validated,licenseRegistry,collectionRegistry,releaseSummary,installedAtUtc:new Date().toISOString(),privateRecords:[]};
  }
  async function importRecords(current,inputs,version) {
    const normalized=[];for(const input of inputs)normalized.push(await model.normalize(input,{version,publicData:false,metadataAllowed:false}));
    const existingIds=new Map(current.records.map(record=>[record.recordId,model.identity(record)]));for(const record of normalized){const key=model.identity(record);if(existingIds.has(record.recordId)&&existingIds.get(record.recordId)!==key)throw Error('Record ID conflicts with another record');existingIds.set(record.recordId,key);}
    if(!normalized.length)throw Error('No records to import');
    const privateRecords=model.merge(current.privateRecords||[],normalized);const all=model.merge(current.records,normalized);
    const airports=current.airports.slice();for(const record of normalized)if(!airports.some(a=>a.icao===record.airportIcao))airports.push({icao:record.airportIcao,region:'PRIVATE IMPORT',target:false});
    return {...current,airports,records:all,privateRecords,installedAtUtc:new Date().toISOString(),manifest:{...current.manifest,...model.stats(airports,all)}};
  }
  function preservePrivate(next,previous) {const privateRecords=model.merge(next.privateRecords||[],previous?.privateRecords||[]);const airports=next.airports.slice();for(const r of privateRecords)if(!airports.some(a=>a.icao===r.airportIcao))airports.push({icao:r.airportIcao,region:'PRIVATE IMPORT',target:false});const records=model.merge(next.records,privateRecords);return {...next,privateRecords,airports,records,manifest:{...next.manifest,...model.stats(airports,records)}};}
  const api={stored,switchDataset,rollback,getManifest,download,importRecords,preservePrivate,privateSummary,installPrivateSummary,removePrivateSummary};if(typeof module==='object')module.exports=api;else root.McduAtisStorage=api;
})(globalThis);
