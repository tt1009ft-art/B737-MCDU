(function (root) {
  'use strict';
  const acms = typeof module === 'object' ? require('../../systems/acms/recorder') : root.McduAcms;
  const maps = {
    'ACMS MAIN MENU': [['REPORT','FDM'],['DATA DISPLAY'],['DATA LOADER','STATUS'],['OPTION SET'],['REPROGRAM','SELECT ON/OFF'],[null,'PRINT']],
    'ACMS REPORTS': [['MAINT RPT'],['STORED RPT'],['EXCEEDANCE RPT'],['MANUAL RPT'],['LAST FLT','ALL FLTS'],['RETURN','PRINT']],
    'ACMS STORED RPTS': [['ENG START/TREND','ENG TO RMR'],['ENG STABLE','ENG RVS RMR'],['ENG OIL MONITOR','AIRCRAFT STABLE'],['APU PFM','APU AUTO SHUTDOWN'],[],['RETURN','PRINT']],
    'ACMS EXCEEDANCE': [['TURBULENCE','ENG EX-RMR'],['OVERWT LDG','OTHER-RMR'],['ENG EXCEED'],[],[],['RETURN','PRINT']],
    'ACMS MANUAL RPTS': [['ENGINE DATA','FLYING REPORT'],['PERFORMANCE CHECK'],[],[],[],['RETURN','PRINT']],
    'ACMS ENGINE START': [['ENGINE 1 START','ENGINE 2 START'],['ENGINE 1 TREND','ENGINE 2 TREND'],[],[],[],['RETURN','PRINT']],
    'ACMS REPORT LIST': [['REPORT'],['REPORT'],['REPORT'],['REPORT'],['REPORT'],['RETURN']],
    'ACMS REPORT OUTPUT': [['REPORT TYPE'],['FLIGHT / DATE'],['CAPTURE'],['PRINTER','LOADER'],['ACARS'],['RETURN','PRINT']],
    'ACMS ENG EXC RMR': [['ENGINE NUM','PARAMETER SET'],['SELECT SHORT','REASON'],[null,'BLOCK'],['PRINTER','LOADER'],['ACARS'],['RETURN','PRINT']],
    'ACMS DATA DISPLAY': [['DISP DITS DATA','RPT'],['DISP MNEMONICS','RPT'],['DISP QAR DATA','RPT'],[null,'ALL REPORT'],['SYSTEM DISP'],['RETURN','PRINT']],
    'ACMS DITS DATA': [['LABEL','SDI'],['PORT','FORMAT'],['RAW','SSM'],['VALUE','PARITY'],['TIME'],['RETURN']],
    'ACMS MNEMONICS': [['MNEMONIC','UNIT'],['VALUE','VALIDITY'],['SOURCE'],['TIME'],[],['RETURN']],
    'ACMS QAR DATA': [['SUBFRAME','WORD'],['VALUE','VALIDITY'],['SOURCE'],['TIME'],[],['RETURN']],
    'ACMS SYSTEM DISP': [['ENGINE'],[],['VERT G'],['STABLE'],['MAX SPD'],['RETURN','PRINT']],
    'ACMS ENGINE DISP': [['ENGINE 1','ENGINE 2'],['PARAMETER','PARAMETER'],['PARAMETER','PARAMETER'],['PARAMETER','PARAMETER'],['PARAMETER','PARAMETER'],['RETURN']],
    'ACMS VERT G': [['GMX','GMN'],['GFMX','GFMN'],[],[],[],['RETURN']],
    'ACMS STABLE': [['AIRCRAFT','ENGINE'],['COUNTER'],[],[],[],['RETURN']],
    'ACMS MAX SPD': [['LOW ALT','HIGH ALT'],['CAS','MACH'],['ALT','ISFC'],['LIMIT','EXD'],[],['RETURN','REPORT']],
    'ACMS OPTION SET': [['QAR MANUAL TIMER'],['MINUTES'],[],['REMOTE PRINT'],['ENG S/N'],['RETURN']],
    'ACMS SERIAL': [['ENGINE 1 S/N'],['ENGINE 2 S/N'],['DFDAU S/N'],[],[],['RETURN']],
    'ACMS STATUS': [['DFDAU','ACARS'],['PRINTER','QAR'],[],[],[],['RETURN']],
    'ACMS FDAU FAULTS': [['CURRENT FAULTS','HISTORY FAULTS'],['FAULT'],['FAULT'],['FAULT'],['FAULT'],['RETURN']],
    'ACMS QAR STATUS': [['MEDIA INSTALLED','RCDR READY'],['MEDIA LOW','WRITE FAIL'],['MEDIA FULL'],[],[],['RETURN']],
    'ACMS DATA LOADER': [['DOWN LOAD CONTROL'],['FORMAT'],['DUMP DATA'],['ERROR CODE'],[],['RETURN']],
    'ACMS REPROGRAM': [['STATUS'],[],[],[],[],['RETURN']],
    'ACMS FDM': [['FLIGHT REPORTS'],['FDM MESSAGE SUMMARY'],['PARAMETER DISPLAY'],['PROFILE REQUEST'],[],['RETURN']]
  };
  const initial = () => ({ filter:'LAST', reportType:null, side:null, selected:null, mnemonic:'N1-L', rmrSide:'L', rmrSet:1, block:null, reason:'', faultView:'CURRENT', dits:{}, qar:{}, returnPage:'ACMS REPORTS' });
  const text = val => val == null ? '-----' : typeof val === 'number' ? Number(val.toFixed(2)).toString() : String(val);
  const typeName = id => acms.reportTypes[id];
  function reports(db,ui){return db.reports.filter(r=>(ui.filter==='ALL'||r.flightLegId===db.legId)&&(!ui.reportType||r.reportType===ui.reportType)&&(!ui.side||r.engineSide===ui.side));}
  function render(page, ctx, {T,L,A,P}) {
    const { db, ui, state, system, params, printerOK, acarsOK } = ctx;
    const dest = (label,id) => L('<'+label,id);
    const action = (label,cmd,arg) => A(label,'acms',[cmd,arg]);
    const pick=(label,id,side=null)=>action('<'+label,'list',[typeName(id),side,page]);
    const field=(label,value,cmd,arg)=>({...action(text(value),cmd,arg),label});
    const back=id=>dest('RETURN',id);
    const print=action('PRINT>','page-print');
    const show=(rows,total=1,title=page.replace(/^ACMS /,'ACMS '))=>({rows:P(...rows),total,title,indicator:(Math.min(state.catalog,total-1)+1)+'/'+total});
    const report=db.reports.find(item=>item.id===ui.selected);
    switch(page){
      case 'ACMS MAIN MENU':return show([[dest('REPORT','ACMS REPORTS'),L('FDM>','ACMS FDM')],[dest('DATA DISPLAY','ACMS DATA DISPLAY')],[dest('DATA LOADER','ACMS DATA LOADER'),L('STATUS>','ACMS STATUS')],[dest('OPTION SET','ACMS OPTION SET')],[dest('REPROGRAM','ACMS REPROGRAM'),{...action('SELECT ON/OFF>','qar-toggle'),label:db.qar.manualUntil!=null?'QAR ON':'QAR OFF'}],[null,print]],1,'ACMS MAIN MENU');
      case 'ACMS REPORTS':return show([[action('<MAINT RPT','maint-print')],[dest('STORED RPT','ACMS STORED RPTS')],[dest('EXCEEDANCE RPT','ACMS EXCEEDANCE')],[dest('MANUAL RPT','ACMS MANUAL RPTS')],[action(ui.filter==='LAST'?'<LAST FLT*':'<LAST FLT','filter','LAST'),action(ui.filter==='ALL'?'ALL FLTS*>':'ALL FLTS>','filter','ALL')],[back('ACMS MAIN MENU'),print]]);
      case 'ACMS STORED RPTS':return show([[dest('ENG START/TREND','ACMS ENGINE START'),pick('ENG TO RMR',3)],[pick('ENG STABLE',4),pick('ENG RVS RMR',7)],[pick('ENG OIL MONITOR',5),pick('AIRCRAFT STABLE',6)],[pick('APU PFM',8),pick('APU SHUTDOWN',9)],[],[back('ACMS REPORTS'),print]]);
      case 'ACMS EXCEEDANCE':return show([[pick('TURBULENCE',10),L('ENG EX-RMR>','ACMS ENG EXC RMR')],[pick('OVERWT LDG',11),pick('OTHER-RMR',14)],[pick('ENG EXCEED',12)],[],[],[back('ACMS REPORTS'),print]]);
      case 'ACMS MANUAL RPTS':return show([[pick('ENGINE DATA',16),pick('FLYING RPT',17)],[pick('PERF CHECK',18)],[],[],[],[back('ACMS REPORTS'),print]]);
      case 'ACMS ENGINE START':return show([[pick('ENG 1 START',1,'L'),pick('ENG 2 START',1,'R')],[pick('ENG 1 TREND',2,'L'),pick('ENG 2 TREND',2,'R')],[],[],[],[back('ACMS STORED RPTS'),print]]);
      case 'ACMS REPORT LIST':{const items=reports(db,ui),total=Math.max(1,Math.ceil(items.length/5));const rows=items.slice(state.catalog*5,state.catalog*5+5).map(r=>[{...action('<'+r.id+' '+(r.engineSide||''),'select',r.id),label:new Date(r.eventAtUtc).toISOString().slice(0,10)}]);if(!rows.length)rows.push([T('','NO REPORT GENERATED')]);return show([...Array.from({length:5},(_,i)=>rows[i]||[]),[back(ui.returnPage||'ACMS REPORTS')]],total,'ACMS REPORTS '+ui.filter);}
      case 'ACMS REPORT OUTPUT':return show([[T('REPORT',report?.reportType||'NO REPORT')],[T('FLIGHT',report?.flightNumber||'---'),T('LEG',report?.flightLegId||'---')],[T('CAPTURE',report?.captureStatus||'---')],[action('<PRINTER','output','PRINTER'),action('LOADER>','output','LOADER')],[action('<ACARS','output','ACARS')],[back('ACMS REPORT LIST'),action('PRINT>','output','PRINTER')]]);
      case 'ACMS ENG EXC RMR':return show([[field('ENGINE NUM',ui.rmrSide==='L'?1:2,'rmr-side'),field('PARAMETER SET',ui.rmrSet,'rmr-set')],[T('SELECT SHORT','LONG ONLY'),field('REASON',ui.reason,'rmr-reason')],[null,field('BLOCK',ui.block,'rmr-block')],[action('<PRINTER','rmr-output','PRINTER'),action('LOADER>','rmr-output','LOADER')],[action('<ACARS','rmr-output','ACARS')],[back('ACMS EXCEEDANCE'),action('PRINT>','rmr-output','PRINTER')]]);
      case 'ACMS DATA DISPLAY':return show([[dest('DISP DITS DATA','ACMS DITS DATA'),action('RPT>','data-report',19)],[dest('DISP MNEMONICS','ACMS MNEMONICS'),action('RPT>','data-report',20)],[dest('DISP QAR DATA','ACMS QAR DATA'),action('RPT>','data-report',21)],[null,T('ALL REPORT','UNVERIFIED')],[dest('SYSTEM DISP','ACMS SYSTEM DISP')],[back('ACMS MAIN MENU'),print]]);
      case 'ACMS DITS DATA':{const d=acms.busValue(ui.dits,params);return show([[field('LABEL',ui.dits.label,'dits','label'),field('SDI',ui.dits.sdi,'dits','sdi')],[field('PORT',ui.dits.port,'dits','port'),field('FORMAT',ui.dits.format,'dits','format')],[T('RAW','UNAVAILABLE'),T('SSM',d.ssm)],[T('VALUE',text(d.parameter?.value)),T('PARITY','UNVERIFIED')],[T('SIM MAP',d.mapping?.id||'UNAVAILABLE')],[back('ACMS DATA DISPLAY')]]);}
      case 'ACMS MNEMONICS':{const p=params[ui.mnemonic];return show([[field('MNEMONIC',ui.mnemonic,'mnemonic'),T('UNIT',p?.unit||'---')],[T('VALUE',text(p?.value)),T('VALIDITY',p?.validity||'UNAVAILABLE')],[T('SOURCE',p?.sourceSystem||'---'),T('CHANNEL',p?.sourceChannel||'---')],[T('TIME',p?new Date(p.timestampUtc).toISOString().slice(11,19):'---')],[],[back('ACMS DATA DISPLAY')]]);}
      case 'ACMS QAR DATA':{const d=acms.qarValue(db,ui.qar);return show([[field('SUBFRAME',ui.qar.subframe,'qar-address','subframe'),field('WORD',ui.qar.word,'qar-address','word')],[T('VALUE',text(d.value)),T('VALIDITY',d.value==null?'NCD':'SIMULATED')],[T('SIM MAP',d.mapping?.id||'UNAVAILABLE')],[T('SAMPLE',d.second==null?'---':new Date(d.second*1000).toISOString().slice(11,19))],[],[back('ACMS DATA DISPLAY')]]);}
      case 'ACMS SYSTEM DISP':return show([[dest('ENGINE','ACMS ENGINE DISP')],[],[dest('VERT G','ACMS VERT G')],[dest('STABLE','ACMS STABLE')],[dest('MAX SPD','ACMS MAX SPD')],[back('ACMS DATA DISPLAY'),print]]);
      case 'ACMS ENGINE DISP':{const ids=['T12','T3','P0','PS3','FMV','VSV','VBV','TBV','TRA'];return show([[T('ENGINE 1','L'),T('ENGINE 2','R')],...Array.from({length:4},(_,i)=>{const id=ids[state.catalog*4+i];return id?[T(id,text(params[id+'-L']?.value)),T(id,text(params[id+'-R']?.value))]:[];}),[back('ACMS SYSTEM DISP')]],3);}
      case 'ACMS VERT G':return show([[T('GMX',text(db.maxima.gmx)),T('GMN',text(db.maxima.gmn))],[T('GFMX',text(db.maxima.gfmx)),T('GFMN',text(db.maxima.gfmn))],[],[],[],[back('ACMS SYSTEM DISP')]]);
      case 'ACMS STABLE':return show([[T('AIRCRAFT',db.stable.aircraft?'STABLE':'---'),T('ENGINE',db.stable.engine?'STABLE':'---')],[T('COUNTER',text(db.stable.seconds))],[],[],[],[back('ACMS SYSTEM DISP')]]);
      case 'ACMS MAX SPD':{const max=db.maxima;if(state.catalog===0)return show([[T('LOW ALT',text(max.low?.alt)),T('HIGH ALT',text(max.high?.alt))],[T('CAS',text(max.low?.cas)),T('CAS',text(max.high?.cas))],[T('MACH',text(max.low?.mach)),T('MACH',text(max.high?.mach))],[T('ISFC',text(max.low?.isfc)),T('ISFC',text(max.high?.isfc))],[T('LIMIT','TRAINING ONLY')],[back('ACMS SYSTEM DISP'),pick('REPORT',15)]],3);const flaps=Object.entries(max.byFlap).slice((state.catalog-1)*5,state.catalog*5);return show([...Array.from({length:5},(_,i)=>flaps[i]?[T('FLAP '+flaps[i][0],text(flaps[i][1].cas))]:[]),[back('ACMS SYSTEM DISP'),pick('REPORT',15)]],3);}
      case 'ACMS OPTION SET':return show([[T('QAR MANUAL TIMER','MINUTES')],[field('TIMER',db.options.qarMinutes,'option','qarMinutes')],[],[field('REMOTE PRINT',db.options.remotePrint,'option','remotePrint')],[dest('ENG S/N','ACMS SERIAL')],[back('ACMS MAIN MENU')]]);
      case 'ACMS SERIAL':return show([[field('ENGINE 1 S/N',db.options.serialL,'option','serialL')],[field('ENGINE 2 S/N',db.options.serialR,'option','serialR')],[field('DFDAU S/N',db.options.fdauSerial,'option','fdauSerial')],[],[],[back('ACMS OPTION SET')]]);
      case 'ACMS STATUS':return show([[action('<DFDAU '+(ctx.faults.fdau?'FAIL':'NORMAL'),'fault-page'),T('ACARS',acarsOK?'NORMAL':'FAIL')],[T('PRINTER',printerOK?'NORMAL':'FAIL'),L('QAR>','ACMS QAR STATUS')],[],[],[],[back('ACMS MAIN MENU')]]);
      case 'ACMS FDAU FAULTS':{const records=ui.faultView==='HISTORY'?db.faultHistory.map(r=>r.id):db.activeFaults;return show([[action('<CURRENT FAULTS','fault-view','CURRENT'),action('HISTORY FAULTS>','fault-view','HISTORY')],...Array.from({length:4},(_,i)=>[T('',records[state.catalog*4+i]||(!i?'NO FAULT':'') )]),[back('ACMS STATUS')]],Math.max(1,Math.ceil(records.length/4)));}
      case 'ACMS QAR STATUS':return show([[T('MEDIA INSTALLED',db.qar.installed?'YES':'NO'),T('RCDR READY',db.qar.installed&&!db.qar.writeFail&&db.qar.used<db.qar.capacity?'YES':'NO')],[T('MEDIA LOW',db.qar.capacity-db.qar.used<300?'YES':'NO'),T('WRITE FAIL',db.qar.writeFail?'YES':'NO')],[T('MEDIA FULL',db.qar.used>=db.qar.capacity?'YES':'NO')],[],[],[back('ACMS STATUS')]]);
      case 'ACMS DATA LOADER':return show([[T('DOWN LOAD CONTROL',db.loader.length+' MARKED')],[T('FORMAT','JSON (SIM)')],[action('<DUMP DATA','dump')],[T('ERROR CODE','UNVERIFIED')],[],[back('ACMS MAIN MENU')]]);
      case 'ACMS REPROGRAM':return show([[T('','NOT IMPLEMENTED')],[],[],[],[],[back('ACMS MAIN MENU')]]);
      case 'ACMS FDM':return show([[action('<FLIGHT REPORTS','list',[null,null,page])],[T('FDM MESSAGE SUMMARY','UNAVAILABLE')],[dest('PARAMETER DISPLAY','ACMS MNEMONICS')],[T('PROFILE REQUEST','UNVERIFIED')],[],[back('ACMS MAIN MENU')]]);
      default:return null;
    }
  }
  const api={maps,initial,render,reports};if(typeof module==='object')module.exports=api;else root.McduAcmsPages=api;
})(globalThis);
