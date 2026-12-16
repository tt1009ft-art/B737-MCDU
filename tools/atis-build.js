#!/usr/bin/env node
'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const dataset=require('../systems/atis/recorded-dataset');const policy=require('../systems/atis/license-policy');
const root=path.join(__dirname,'../data/atis');
const args=process.argv.slice(2);
const arg=name=>args[args.indexOf(name)+1] && args.includes(name)?args[args.indexOf(name)+1]:null;
function modelDate(value){const date=dataset.date(value);if(!date)throw Error('Invalid published-at timestamp');return date;}
async function main(){
  const version=arg('--version')||'2026.12.11-r1';
  if(!dataset.validVersion(version))throw Error('Invalid version');
  const airports=JSON.parse(await fs.readFile(path.join(root,'airports.json'),'utf8'));
  const original=[];
  for(const a of airports){const item=JSON.parse(await fs.readFile(path.join(root,'current',a.icao+'.json'),'utf8'));if(item.airportIcao!==a.icao||!Array.isArray(item.records)||item.records.some(r=>r.airportIcao!==a.icao))throw Error('Invalid airport file '+a.icao);original.push(...item.records);}
  const input=arg('--import');let all=original;
  if(input){const parsed=JSON.parse(await fs.readFile(input,'utf8'));const incoming=Array.isArray(parsed)?parsed:parsed.records;if(!Array.isArray(incoming))throw Error('Import records required');for(const record of incoming)if(!airports.some(a=>a.icao===record.airportIcao))throw Error('Airport not in current target index: '+record.airportIcao);all=dataset.merge(original,incoming);}
  const licenseText=await fs.readFile(path.join(root,'licenses.json'),'utf8'),registryText=await fs.readFile(path.join(root,'ATIS_v5.0.1_collection_registry.json'),'utf8');const licenses=JSON.parse(licenseText),registry=JSON.parse(registryText);
  const validated=await dataset.validateDataset({schemaVersion:1,datasetVersion:version,trainingOnly:true},airports,all,true);
  const summary=policy.releaseSummary(validated,registry,licenses);
  if(summary.licensedFullTextRecords!==summary.fullTextRecords)throw Error('Unapproved or insufficient public license');
  if(args.includes('--archive')&&!policy.canArchive(original,licenses))throw Error('Archive license not permitted');
  // Complete all validation before writing. Git commit is the atomic publication unit.
  const files=[];const publications=[];
  for(const a of airports){const relative='current/'+a.icao+'.json';const text=JSON.stringify({airportIcao:a.icao,records:validated.records.filter(r=>r.airportIcao===a.icao)},null,2)+'\n';files.push({airportIcao:a.icao,path:relative,sha256:await dataset.hash(text)});publications.push([relative,text]);}
  const indexText=JSON.stringify(airports,null,2)+'\n';const manifest={schemaVersion:1,datasetVersion:version,applicationVersion:'5.0.1',releaseStatus:'draft',collectionReferenceDate:version.slice(0,10).replaceAll('.','-'),publishedAtUtc:arg('--published-at')?modelDate(arg('--published-at')):null,updateIntervalDays:14,...dataset.stats(airports,validated.records),trainingOnly:true,licenseHash:await dataset.hash(licenseText),collectionRegistryHash:await dataset.hash(registryText),airportIndexHash:await dataset.hash(indexText),files};
  if(args.includes('--archive')){const previous=JSON.parse(await fs.readFile(path.join(root,'manifest.json'),'utf8'));if(!dataset.validVersion(previous.datasetVersion))throw Error('Invalid previous version');const dest=path.join(root,'archive',previous.datasetVersion);await fs.mkdir(dest,{recursive:true});await fs.cp(path.join(root,'current'),path.join(dest,'current'),{recursive:true,errorOnExist:true,force:false});await fs.copyFile(path.join(root,'manifest.json'),path.join(dest,'manifest.json'));await fs.copyFile(path.join(root,'airports.json'),path.join(dest,'airports.json'));await fs.copyFile(path.join(root,'licenses.json'),path.join(dest,'licenses.json'));await fs.copyFile(path.join(root,'ATIS_v5.0.1_collection_registry.json'),path.join(dest,'ATIS_v5.0.1_collection_registry.json'));}
  publications.push(['airports.json',indexText],['manifest.json',JSON.stringify(manifest,null,2)+'\n']);
  const previous=await Promise.all(publications.map(async ([name])=>[name,await fs.readFile(path.join(root,name))]));
  try{for(const [filename,text] of publications)await fs.writeFile(path.join(root,filename),text);}
  catch(error){for(const [filename,data] of previous)await fs.writeFile(path.join(root,filename),data);throw error;}
  console.log(JSON.stringify(dataset.stats(airports,validated.records),null,2));
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
