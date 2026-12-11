(function (root) {
  'use strict';
  const model=root.McduRecordedAtis, storage=root.McduAtisStorage, summaryModel=root.McduAtisSummary;
  function mount({onChange,onWeather,readMock,setMock,readSummary,setSummary,onRemoveSummary}) {
    const $=id=>document.getElementById(id);
    const base=new URL('data/atis/',location.href).href;
    let current=null, privateSummary=null, available=null, busy=false, status='LOADING DATASET', requestStatus='', lastRecord=null;
    const controls=['atis-check','atis-install','atis-import','atis-manual-import','atis-export','atis-rollback','atis-summary-install','atis-summary-remove'];
    const notify=()=>{update();onChange();};
    function expire(){
      if(privateSummary&&Date.parse(privateSummary.expiresAtUtc)<=Date.now()){
        privateSummary=null;status='PRIVATE SUMMARY PERMISSION EXPIRED';
        storage.privateSummary().catch(()=>{status='PRIVATE SUMMARY EXPIRY CLEANUP FAILED';});
        return true;
      }
      return false;
    }
    function update(){
      expire();
      const stats=current?model.stats(current.airports,current.records):null;
      $('atis-status').textContent=[status,'DATASET VERSION '+(current?.manifest.datasetVersion||'---'),'TARGET AIRPORTS '+(stats?.targetAirportCount??'---'),
        'INSTALLED AIRPORTS '+(stats?.installedAirportCount??'---'),'ATIS RECORDS '+(stats?.recordCount??'---'),'METADATA AIRPORTS '+(stats?.verifiedMetadataAirportCount??'---'),'METADATA ONLY '+(stats?.metadataOnlyRecordCount??'---'),
        'FULL TEXT AIRPORTS '+(stats?.fullTextAirportCount??'---'),'FULL TEXT RECORDS '+(stats?.fullTextRecordCount??'---'),
        current?.releaseSummary?'PUBLIC LICENSED AIRPORTS '+current.releaseSummary.licensedAirports+' / 49':'PUBLIC LICENSED AIRPORTS NOT VERIFIED',
        current?.releaseSummary?.releaseBlocked?'RELEASE BLOCKED — ATIS PERMISSIONS / COVERAGE':'',
        'SYNTHETIC RECORDS '+(stats?.syntheticRecordCount??'---'),
        'PRIVATE SUMMARY VERSION '+(privateSummary?.version||'NOT INSTALLED'),
        'PRIVATE SUMMARY AIRPORTS '+(privateSummary?.airportCount??0)+' / RECORDS '+(privateSummary?.recordCount??0),
        'SOURCE-LABELED SUMMARY AIRPORTS '+(privateSummary?.searchableAirportCount??0)+' / RECORDS '+(privateSummary?.searchableRecordCount??0),
        'SUMMARY STORAGE UNTIL '+(privateSummary?.expiresAtUtc||'PERMISSION REQUIRED'),
        readSummary()?'RECORDED FACTUAL SUMMARY MODE — NOT ORIGINAL ATIS':'FULL TEXT / SYNTHETIC MODE','LAST INSTALLED '+(current?.installedAtUtc||'---'),'RECORDED / TRAINING ONLY',
        available?'ATIS DATABASE UPDATE AVAILABLE: '+available.datasetVersion:'',requestStatus?'REQUEST: '+requestStatus:''].filter(Boolean).join('\n');
      for(const id of controls)$(id).disabled=busy;
      $('atis-install').disabled=busy||!available;
      $('atis-export').disabled=!current||busy;
      $('atis-apply-weather').disabled=readSummary()||!lastRecord||lastRecord.dataType!=='RECORDED_REAL_ATIS';
      $('atis-mock').checked=readMock();$('atis-summary-mode').checked=readSummary();
    }
    async function operation(work) {
      if(busy)return false;
      busy=true;update();try{await work();return true;}catch(error){status=error.message;return false;}finally{busy=false;notify();}
    }
    async function check(){return operation(async()=>{try{const manifest=await storage.getManifest(base,fetch,true);const cmp=current?model.compareVersion(manifest.datasetVersion,current.manifest.datasetVersion):-1;available=current&&(cmp>0||cmp===0&&manifest.licenseHash&&(manifest.licenseHash!==current.manifest.licenseHash||manifest.collectionRegistryHash!==current.manifest.collectionRegistryHash))?manifest:null;status=available?'ATIS DATABASE UPDATE AVAILABLE':'DATASET CHECKED';}catch(error){if(!current)throw error;status='UPDATE CHECK UNAVAILABLE / USING INSTALLED DATASET';}});}
    async function install(){return operation(async()=>{if(!available)throw Error('No update available');const next=await storage.download(base,available);const merged=storage.preservePrivate(next,current);await storage.switchDataset(merged);current=merged;available=null;status='DATASET INSTALLED';});}
    async function initialize(){await operation(async()=>{privateSummary=await storage.privateSummary();current=await storage.stored('current');if(!current){const manifest=await storage.getManifest(base);const next=await storage.download(base,manifest);await storage.switchDataset(next);current=next;}else if(!current.manifest.licenseHash){try{const manifest=await storage.getManifest(base);if(manifest.licenseHash&&model.compareVersion(manifest.datasetVersion,current.manifest.datasetVersion)>=0){const merged=storage.preservePrivate(await storage.download(base,manifest),current);await storage.switchDataset(merged);current=merged;}}catch{}}status='DATASET LOADED';});if(current)await check();}
    async function importData(records){return operation(async()=>{if(!current)throw Error('Dataset unavailable');const next=await storage.importRecords(current,records,current.manifest.datasetVersion);await storage.switchDataset(next);current=next;status='PRIVATE IMPORT INSTALLED';});}
    function downloadJson(name,data){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
    $('atis-check').onclick=check;$('atis-install').onclick=install;
    $('atis-import').onclick=async()=>{const file=$('atis-file').files[0];if(!file){status='SELECT FILE';notify();return;}if(file.size>20*1024*1024){status='File too large';notify();return;}try{const text=await file.text();const format=file.name.toLowerCase().endsWith('.csv')?'CSV':file.name.toLowerCase().endsWith('.xml')?'XML':'JSON';await importData(model.parseInput(text,format));}catch(error){status=error.message;notify();}};
    $('atis-manual-import').onclick=()=>{
      const record={airportIcao:$('atis-import-icao').value,serviceType:$('atis-import-type').value,informationCode:$('atis-import-code').value,
        issuedAtUtc:$('atis-import-issued').value,retrievedAtUtc:$('atis-import-retrieved').value,rawText:$('atis-import-text').value,
        sourceName:$('atis-import-source').value,sourceUrl:$('atis-import-url').value,licenseName:$('atis-import-license').value,licenseEvidence:$('atis-import-evidence').value,
        offlineStoragePermitted:$('atis-import-offline').checked,printExportAllowed:$('atis-import-print').checked,redistributionPermitted:$('atis-import-redistribute').checked?true:null,dataType:$('atis-import-datatype').value};
      importData([record]);
    };
    $('atis-rollback').onclick=()=>operation(async()=>{const restored=await storage.rollback();if(!restored)throw Error('No previous dataset');current=restored;available=null;status='PREVIOUS DATASET RESTORED';});
    $('atis-export').onclick=()=>{if(current)downloadJson('atis-private-local-'+current.manifest.datasetVersion+'.json',{manifest:current.manifest,airports:current.airports,records:current.records.filter(r=>!r.rawText||r.dataType!=='RECORDED_REAL_ATIS'||r.printExportAllowed===true)});};
    $('atis-info').onclick=()=>{const text=current?.airports.map(a=>{const records=current.records.filter(r=>r.airportIcao===a.icao);return [a.icao,records.filter(r=>r.rawText!==null).length+' full / '+records.filter(r=>r.rawText===null).length+' meta',records.length?'':'NOT RECORDED'].join(' ');}).join('\n');$('atis-info-output').textContent=text||'DATASET UNAVAILABLE';};
    $('atis-sources').onclick=()=>{$('atis-info-output').textContent=current?.records.map(r=>r.airportIcao+' '+r.serviceType+' '+r.sourceName+' '+r.sourceUrl+' / '+(r.licenseName||'LICENSE UNVERIFIED')+' / '+(r.rawText===null?'METADATA ONLY':r.redistributionPermitted===true?'PERMISSION DECLARED':'PRIVATE')).join('\n')||'NO SOURCE RECORDS';};
    $('atis-apply-weather').onclick=()=>{if(!readSummary()&&lastRecord&&lastRecord.dataType==='RECORDED_REAL_ATIS'){onWeather(lastRecord,model.parseWeather(lastRecord.rawText));status='RECORDED WEATHER SELECTED (GROUND TRAINING)';notify();}};
    $('atis-mock').onchange=()=>{setMock($('atis-mock').checked);if(readMock())setSummary(false);notify();};
    $('atis-summary-mode').onchange=()=>{setSummary($('atis-summary-mode').checked);if(readSummary()){setMock(false);lastRecord=null;}notify();};
    $('atis-summary-install').onclick=()=>operation(async()=>{
      if(!current)throw Error('Dataset unavailable');
      const approval={sourceName:$('atis-summary-source').value.trim(),evidence:$('atis-summary-evidence').value,
        expiresAtUtc:$('atis-summary-expiry').value.trim(),localStorageAllowed:$('atis-summary-permit').checked,printExportAllowed:$('atis-summary-print').checked};
      if(!summaryModel.approvalValid(approval))throw Error('PRIVATE STORAGE PERMISSION REQUIRED');
      const file=$('atis-summary-file').files[0];if(!file)throw Error('SELECT SUMMARY JSON FILE');
      if(file.size>20*1024*1024)throw Error('File too large');
      const input=JSON.parse(await file.text());
      const next=await summaryModel.validate(input,current.airports.filter(a=>a.target!==false).map(a=>a.icao),approval);
      await storage.installPrivateSummary(next);privateSummary=next;status='AUTHORIZED PRIVATE SUMMARY INSTALLED';
      $('atis-summary-file').value='';$('atis-summary-evidence').value='';$('atis-summary-permit').checked=false;$('atis-summary-print').checked=false;
    });
    $('atis-summary-remove').onclick=()=>{
      if(!root.confirm('Remove the private summary dataset and all received summary messages and printed summary copies? Other training data is retained.'))return;
      operation(async()=>{await storage.removePrivateSummary();privateSummary=null;setSummary(false);onRemoveSummary();status='PRIVATE SUMMARY REMOVED';});
    };
    function summaryRequest(){expire();return readSummary()?{dataMode:summaryModel.type,summaryVersion:privateSummary?.version??null}:null;}
    function matchingSummary(payload,after=null){
      expire();
      if(!privateSummary)return {status:'SUMMARY PERMISSION REQUIRED',record:null};
      if(!payload.recordIdentity&&payload.summaryVersion!==privateSummary.version)return {status:'SUMMARY DATASET CHANGED',record:null};
      return summaryModel.lookup(privateSummary,payload.station,payload.service,after,payload.mode==='START AUTO-UPDATES'&&!after);
    }
    function matching(payload,after=null){return model.lookup(current,payload.station,payload.service,after,payload.mode==='START AUTO-UPDATES'&&!after,readMock()?'SYNTHETIC_TRAINING_ATIS':'RECORDED_REAL_ATIS');}
    function response(payload,utc){
      if(payload.mode==='STOP AUTO-UPDATES'){requestStatus='AUTO UPDATE STOPPED';return {title:'ATIS UPDATE',lines:['TRAINING DATA','AUTO UPDATE STOPPED'],payload,from:'VIRTUAL GROUND'};}
      if(payload.dataMode===summaryModel.type){
        let result=matchingSummary(payload,payload.autoFrom||null);
        if(payload.recordIdentity&&result.record&&summaryModel.identity(result.record)!==payload.recordIdentity)result={status:'SUMMARY DATASET CHANGED',record:null};
        requestStatus=result.status;lastRecord=null;return result.record?summaryModel.format(result.record):null;
      }
      let result=matching(payload,payload.autoFrom||null);
      if(readMock()&&!result.record&&!payload.recordIdentity){requestStatus='SYNTHETIC TRAINING';return root.McduGroundStation.response('ATIS',payload,utc);}
      if(payload.recordIdentity&&result.record&&model.identity(result.record)!==payload.recordIdentity){result={status:'DATASET CHANGED',record:null};}
      requestStatus=result.status;if(result.record){lastRecord=result.record;return model.format(result.record);}
      return null;
    }
    function checkUpdate(payload,lastIdentity){
      if(payload.dataMode===summaryModel.type){
        expire();if(!readSummary()||!privateSummary)return null;
        const result=summaryModel.lookup(privateSummary,payload.station,payload.service,lastIdentity);
        return result.record&&summaryModel.identity(result.record);
      }
      const result=matching({...payload,mode:'SINGLE REPORT'},lastIdentity);return result.record&&model.identity(result.record);
    }
    function statusText(){return {current:current?{version:current.manifest.datasetVersion,...model.stats(current.airports,current.records)}:null,status,requestStatus,available:available?.datasetVersion||null,privateSummary:privateSummary?{version:privateSummary.version,recordCount:privateSummary.recordCount,airportCount:privateSummary.airportCount,searchableRecordCount:privateSummary.searchableRecordCount,expiresAtUtc:privateSummary.expiresAtUtc}:null};}
    update();return {initialize,check,update,response,identity:record=>record.dataType===summaryModel.type?summaryModel.identity(record):model.identity(record),checkUpdate,statusText,summaryRequest,expire};
  }
  root.McduAtisManager={mount};
})(globalThis);
