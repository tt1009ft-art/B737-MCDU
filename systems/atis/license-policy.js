(function(root){
  'use strict';
  const atis=typeof module==='object'?require('./recorded-dataset'):root.McduRecordedAtis;
  function validateRegistry(registry,airports){
    if(registry?.schemaVersion!==1||!Array.isArray(registry.airports)||registry.airports.length!==49||new Set(registry.airports.map(a=>a.airportIcao)).size!==49||airports.length!==49||airports.some(a=>!registry.airports.some(r=>r.airportIcao===a.icao)))throw Error('49-airport collection registry mismatch');
    return registry;
  }
  function approved(record,licenses,days=14,now=Date.now()){
    const permission=licenses?.providers?.find(x=>x.provider===record.sourceName);
    return !!(permission?.permissionStatus==='APPROVED'&&permission.publicRedistribution===true&&permission.offlineStorage===true&&permission.githubDistributionAllowed===true&&permission.gitHistoryAllowed===true&&
      Number.isFinite(permission.retentionDays)&&permission.retentionDays>=days&&typeof permission.printExportAllowed==='boolean'&&
      typeof permission.evidenceReference==='string'&&permission.evidenceReference.trim()&&
      (!permission.expiresAtUtc||atis.date(permission.expiresAtUtc)&&Date.parse(permission.expiresAtUtc)>now)&&
      record.redistributionPermitted===true&&record.offlineStoragePermitted===true&&typeof record.printExportAllowed==='boolean'&&(!record.printExportAllowed||permission.printExportAllowed===true));
  }
  function releaseSummary(dataset,registry,licenses,now=Date.now()){
    validateRegistry(registry,dataset.airports);
    const full=dataset.records.filter(r=>r.dataType==='RECORDED_REAL_ATIS'&&r.rawText!==null);
    const licensed=full.filter(r=>approved(r,licenses,14,now));
    const present=new Set(licensed.map(r=>r.airportIcao));
    const missing=dataset.airports.filter(a=>!present.has(a.icao)).map(a=>a.icao);
    const serviceCoveragePending=registry.airports.filter(a=>{
      const required=Array.isArray(a.verifiedServiceTypes)?a.verifiedServiceTypes:[];
      return !required.length||!a.serviceTypeEvidence||!required.every(type=>atis.serviceType(type+' ATIS')||type==='COMBINED')||!required.every(type=>licensed.some(r=>r.airportIcao===a.airportIcao&&r.serviceType===type));
    }).map(a=>a.airportIcao);
    return {targetAirports:49,candidateIndexListed:registry.airports.filter(a=>a.candidateIndexListed).length,
      collectedAirports:new Set(full.map(r=>r.airportIcao)).size,licensedAirports:present.size,fullTextRecords:full.length,
      licensedFullTextRecords:licensed.length,arrivalRecords:licensed.filter(r=>r.serviceType==='ARRIVAL').length,
      departureRecords:licensed.filter(r=>r.serviceType==='DEPARTURE').length,combinedRecords:licensed.filter(r=>r.serviceType==='COMBINED').length,
      missingAirports:missing,serviceCoveragePending,releaseBlocked:!!missing.length||!!serviceCoveragePending.length||licensed.length!==full.length};
  }
  function canArchive(records,licenses){
    return records.every(r=>!r.rawText||r.dataType==='SYNTHETIC_TRAINING_ATIS'||licenses?.providers?.some(p=>p.provider===r.sourceName&&p.permissionStatus==='APPROVED'&&p.archiveAllowed===true)&&r.archiveAllowed!==false);
  }
  const api={validateRegistry,approved,releaseSummary,canArchive};if(typeof module==='object')module.exports=api;else root.McduAtisLicenses=api;
})(globalThis);
