const fs = require('node:fs');
const {keys} = require('../systems/cdu-lsk');
const acms = require('../display/pages/acms');
const maint = require('../display/pages/maintenance');
const filename = 'config/cdu-page-spec.json';
let source = fs.readFileSync(filename, 'utf8');
const config = JSON.parse(source);
const metadata = (key,label,refs) => ({key,label:label||null,value:label?'SYSTEM_STATE':null,visibleWhen:label?'PAGE_CELL_CONDITION':'NEVER',enabledWhen:label?'CDU_AND_PAGE_AVAILABLE':'NEVER',inputFormat:null,validation:null,onSelect:label?'RENDERED_PAGE_ACTION':null,onEntry:null,onDelete:null,nextPage:null,stateMutation:null,requiresExec:false,message:null,source:refs.join(', '),verification:'UNVERIFIED',implementation:label?'SIMULATED':'RESERVED'});
const definitions={...acms.maps,...maint.maps};
function format(id, page){return '    '+JSON.stringify(id)+': {\n      "source": '+JSON.stringify(page.source)+',\n      "layout": "fixed",\n      "lsk": {\n'+Object.entries(page.lsk).map(([key,item])=>'        '+JSON.stringify(key)+': '+JSON.stringify(item)).join(',\n')+'\n      }\n    }';}
for(const [id,rows] of Object.entries(definitions)){
  const refs=id.startsWith('ACMS')?['SG3 31-35 D05-01–13 (No.10)']:['SG4 34-21 D01-43 / SG1 22-11 / No.10'];
  const page={source:refs,lsk:Object.fromEntries(keys.map((key,i)=>[key,metadata(key,rows[Math.floor(i/2)]?.[i%2],refs)]))};
  const start=source.indexOf('    '+JSON.stringify(id)+': {');
  if(start>=0){const end=source.indexOf('\n    }',start)+6;source=source.slice(0,start)+format(id,page)+source.slice(end);}
  else {const end=source.lastIndexOf('\n  }');source=source.slice(0,end)+',\n'+format(id,page)+source.slice(end);}
}
const menuStart=source.indexOf('    "MENU": {'), menuEnd=source.indexOf('\n    }',menuStart);
let menu=source.slice(menuStart,menuEnd);
menu=menu.replace(/^        "3L": .*$/m,'        "3L": '+JSON.stringify({...config.pages.MENU.lsk['3L'],label:'ACMS',nextPage:'ACMS MAIN MENU',verification:'UNVERIFIED',implementation:'SIMULATED'})+',');
source=source.slice(0,menuStart)+menu+source.slice(menuEnd);
JSON.parse(source);fs.writeFileSync(filename,source);
const rows=Object.entries(definitions).map(([name,slots])=>'| '+name+' | '+keys.map((_,i)=>slots[Math.floor(i/2)]?.[i%2]||'—').join(' | ')+' |');
fs.writeFileSync('docs/ACMS_PAGE_REGISTRY.md','# No.10 CDU registry\n\n提供文の配置を採用したSIMULATEDのPage Registry。SG/F原図未照合。使用不能欄は実行不可。\n\n| Page | '+keys.join(' | ')+' |\n|---|'+keys.map(()=> '---').join('|')+'|\n'+rows.join('\n')+'\n');
