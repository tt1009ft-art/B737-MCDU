const assert=require('node:assert/strict'),test=require('node:test');
const summary=require('../systems/atis/factual-summary'),recorded=require('../systems/atis/recorded-dataset');
const link=require('../systems/acars/datalink'),printer=require('../systems/printer/spooler');
const airports=require('../data/atis/airports.json').map(a=>a.icao);
const NOW=Date.UTC(2026,11,11),expiry=new Date(NOW+86400000).toISOString();
const approval={sourceName:'AUTHORED FIXTURE',evidence:'Authored synthetic test fixture only; no provider data.',localStorageAllowed:true,printExportAllowed:false,expiresAtUtc:expiry};
const sample={recordId:'TEST-RJTT-DEP',airportIcao:'RJTT',serviceType:'DEPARTURE',serviceTypeBasis:'SOURCE_LABEL',informationCode:'X',
  sourceLabelTimeUtc:'2026-12-10T09:15:00Z',issuedAtUtc:null,retrievedAtUtc:null,sourceName:'AUTHORED FIXTURE',sourceUrl:'https://example.test/fixture',rawText:null,
  recordStatus:'FACTUAL_FIELDS_ONLY_NOT_FULL_ATIS',currentValidity:'UNVERIFIED_HISTORICAL_SNAPSHOT',trainingOnly:true,publicReleaseEligible:false,
  observedFields:{wind:{directionDeg:null,directionRangeDeg:[120,140],variable:false,speed:3,gust:null,unit:'MPS'},visibility:{cavok:false,value:9999,unit:'M',qualifier:'CODE_9999'},temperatureC:null,dewPointC:null,pressure:29.55,pressureUnit:'INHG',arrivalRunways:[],departureRunways:['01']}};
const data=(records=[sample],version='2026.12.11-r2')=>{const have=new Set(records.map(r=>r.airportIcao));return {manifest:{schemaVersion:2,datasetVersion:version,trainingOnly:true,publicReleaseReady:false,targetAirportCount:49,licensedFullTextRecordCount:0,airportsWithFacts:have.size,factualRecordCount:records.length,missingAirports:airports.filter(a=>!have.has(a))},records}};
test('Schema-2 summary requires explicit private storage authorization; raw/public and malformed declarations rejected',async()=>{
  for(const a of [{}, {...approval,localStorageAllowed:false},{...approval,evidence:''},{...approval,sourceName:'OTHER'},{...approval,expiresAtUtc:'2026-12-10T00:00:00Z'},{...approval,expiresAtUtc:'2027-02-01T00:00:00Z'}])await assert.rejects(summary.validate(data(),airports,a,NOW));
  for(const records of [[{...sample,rawText:'NOT A SUMMARY'}],[{...sample,publicReleaseEligible:true}],[sample,sample],[{...sample,sourceUrl:'https://example.test/?token=x'}],[{...sample,observedFields:{...sample.observedFields,wind:{...sample.observedFields.wind,unit:'KMH'}}}]])await assert.rejects(summary.validate(data(records),airports,approval,NOW));
  const wrong=data();wrong.manifest.factualRecordCount=99;await assert.rejects(summary.validate(wrong,airports,approval,NOW));
  const valid=await summary.validate(data(),airports,approval,NOW);assert.equal(valid.recordCount,1);assert.equal(valid.records[0].issuedAtUtc,null);assert.equal(valid.records[0].retrievedAtUtc,null);
  assert.equal(valid.records[0].rawText,null);assert.equal(valid.records[0].publicReleaseEligible,false);
  await assert.rejects(recorded.normalize(valid.records[0],{publicData:true}),/Invalid data type/);
});
test('Summary lookup differentiates ARR and DEP, respects legitimate COMBINED, excludes inferred COMBINED and unsupported service',async()=>{
  const records=[sample,{...sample,recordId:'TEST-COMB',airportIcao:'RJAA',serviceType:'COMBINED'},
    {...sample,recordId:'TEST-INFERRED',airportIcao:'RJBB',serviceType:'COMBINED',serviceTypeBasis:'INFERRED_BOTH_OPERATIONS_GENERIC_REPORT'}];
  const d=await summary.validate(data(records),airports,approval,NOW);
  assert.equal(d.airportCount,3);assert.equal(d.searchableAirportCount,2);
  assert.equal(summary.lookup(d,'RJTT','ARRIVAL ATIS',null,false,NOW).record,null);
  assert.equal(summary.lookup(d,'RJTT','DEPARTURE ATIS',null,false,NOW).record.recordId,sample.recordId);
  assert.equal(summary.lookup(d,'RJAA','ARRIVAL ATIS',null,false,NOW).record.recordId,'TEST-COMB');
  assert.equal(summary.lookup(d,'RJBB','DEPARTURE ATIS',null,false,NOW).record,null);
  assert.equal(summary.lookup(d,'RJTT','ENROUTE INFO SERVICE',null,false,NOW).record,null);
  assert.equal(summary.lookup(d,'RJTT','DEPARTURE ATIS',null,false,Date.parse(expiry)).record,null);
});
test('Summary display preserves units and nulls; exact source timestamp label, no original text or inferred conversion',async()=>{
  const d=await summary.validate(data(),airports,approval,NOW),r=d.records[0],reply=summary.format(r,NOW);
  assert.equal(reply.title,'ATIS DATA SUMMARY');assert.ok(reply.lines.includes('NOT ORIGINAL ATIS'));assert.ok(reply.lines.includes('VALIDITY UNVERIFIED'));
  assert.ok(reply.lines.includes('SOURCE LABEL UTC'));assert.ok(reply.lines.includes('ISSUE TIME UNVERIFIED'));assert.ok(reply.lines.includes('WIND 120-140 3 MPS'));
  assert.ok(reply.lines.includes('VIS CODE 9999 M'));assert.ok(reply.lines.includes('PRESS 29.55 INHG'));assert.ok(!reply.lines.some(x=>x.startsWith('TEMP ')));
  assert.equal(reply.payload.atisRecord.rawText,null);
  assert.equal(link.chunks(reply).flat().every(line=>line.length<=24),true);
  assert.equal(summary.format(r,Date.parse(expiry)),null);
});
test('Manual update tracks time and content, not merely dataset version; expired or duplicate snapshot is not a new report',async()=>{
 const a=await summary.validate(data(),airports,approval,NOW),same=await summary.validate(data([sample],'2026.12.11-r3'),airports,approval,NOW);
 assert.equal(summary.lookup(same,'RJTT','DEPARTURE ATIS',summary.identity(a.records[0]),false,NOW).record,null);
 const newer={...sample,recordId:'TEST-NEW',sourceLabelTimeUtc:'2026-12-10T10:00:00Z'};
 const b=await summary.validate(data([newer],'2026.12.11-r4'),airports,approval,NOW);
 assert.equal(summary.lookup(b,'RJTT','DEPARTURE ATIS',summary.identity(a.records[0]),false,NOW).record.recordId,'TEST-NEW');
});
test('Shared ACARS and spooler enforce permission, summarize immutable copies, and purge only expired summary history',async()=>{
 const d=await summary.validate(data(),airports,approval,NOW),d2=await summary.validate(data(),airports,{...approval,printExportAllowed:true},NOW);
 const state=link.initial(),message=link.receive(state,summary.format(d.records[0],NOW),NOW,NOW,'ATS');
 assert.equal(link.print(state,message,NOW),null);
 const normal=link.receive(state,{title:'OTHER',lines:['TRAINING OTHER']},NOW,NOW,'AOC');
 const allowed=link.receive(state,summary.format(d2.records[0],NOW),NOW,NOW,'ATS');
 assert.equal(link.latestAtis(state,false),undefined);assert.equal(link.latestAtis(state,true).id,allowed.id);
 const job=link.print(state,allowed,NOW);
 assert.ok(job.content.includes('RECORDED DATA SUMMARY — TRAINING ONLY — NOT ORIGINAL ATIS'));assert.ok(job.content.includes('SOURCE URL https://example.test/fixture'));
 assert.ok(!job.content.includes('--- ORIGINAL TEXT ---'));assert.equal(printer.exportAllowed(job,NOW),true);
 assert.equal(printer.exportAllowed(job,Date.parse(expiry)),false);
 assert.equal(link.print(state,allowed,Date.parse(expiry)),null);assert.equal(link.purgeExpiredSummaries(state,Date.parse(expiry)),true);
 assert.deepEqual(state.rx.map(m=>m.id),[normal.id]);assert.equal(state.printer.length,0);
});
