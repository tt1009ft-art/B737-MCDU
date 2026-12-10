
(()=>{const $=id=>document.getElementById(id),copy=x=>JSON.parse(JSON.stringify(x)),newRoute=()=>({legs:[]});let page='MENU',scratch='',err='',power=true,boot=false,sub='',armed=false,token=0,result='',lp=0,rp=0,terminalPage=0;
const navigation=window.McduNavigation,flightModel=window.McduFlight,navPages=window.McduNavigationPages;
const navigationData=window.MCDU_NAV_DATA,database=flightModel.makeDatabase(navigationData.points);
let panel;
let db={sim:flightModel.initialFlight(Date.now()),initial:newRoute(),active:null,draft:null,perf:{},pos:{},hold:{},fix:{},history:[],logs:[]};try{let x=JSON.parse(localStorage.getItem('mcdu-v3'));if(x)db={...db,...x,sim:{...db.sim,...x.sim}}}catch(e){}
const save=()=>{try{localStorage.setItem('mcdu-v3',JSON.stringify(db))}catch(e){}},log=x=>{db.logs.unshift(new Date().toISOString()+' '+x);db.logs=db.logs.slice(0,40)},R=()=>db.draft||db.active||db.initial, fault=()=>$('fault').value,primary=()=>$('source').value==='BOTH ON R'?'fmc2':'fmc1',secondary=()=>primary()==='fmc1'?'fmc2':'fmc1',available=()=>fault()!==primary(),live=()=>power&&!boot&&fault()!=='cdu',ground=()=>$('ground').value==='ground';
const F=(label,obj,key,blank='-----',type='text')=>({label,obj,key,blank,type}),T=(label,v)=>({label,v}),L=(v,to)=>({v,to}),A=(v,action,arg)=>({v,action,arg}),P=(...r)=>Array.from({length:6},(_,i)=>r[i]||[]);
function readAircraft(now=Date.now()){
 return {...flightModel.readFlight(db.sim,now,{powered:power,fmcAvailable:!boot&&available()}),gpsEnabled:db.sim.gps};
}
function copyPosition(point){return point?navigation.coordinateParts(point).join(''):''}
function terminalView(){
 return window.McduTerminalPages.render(page,{route:R(),database,position:readAircraft().position,pageIndex:terminalPage},{F,T,L,A,P});
}
function rows(terminal=terminalView()){
 if(terminal)return terminal.rows;
 let r=R();
 const now=Date.now();
 const flightRows=navPages.render(page,{route:r,database,flight:db.sim,stored:db,snapshot:readAircraft(now),
   now,navDate:navigationData.updated,legPage:lp,routePage:rp},{F,T,L,A,P});
 if(flightRows)return flightRows;
 switch(page){
case'MENU':return P([available()?A('<FMC','connect'):null,T('',sub==='FMC'?'<ACT>':'')],[L('<ACARS','ACARS')],[L('<DFDAU','DFDAU')],[L('<CDS','CDS'),T('',sub==='CDS'?'<ACT>':'')]);
case'INIT/REF INDEX':return P([L('<IDENT','IDENT')],[L('<POS','POS INIT'),L('POS REF>','POS REF')],[L('<PERF','PERF INIT')],[L('<TAKEOFF','TAKEOFF REF')],[L('<APPROACH','APPROACH REF')],[L('<MAINT','MAINT INDEX')]);
case'PERF INIT':return P([F('GR WT','perf','gw','□□□.□','weight'),F('CRZ ALT','perf','alt','□□□□□','alt')],[T('FUEL','5.0 DEMO'),F('CRZ WIND','perf','wind','---/---','wind')],[F('ZFW','perf','zfw','□□□.□','weight'),F('ISA DEV','perf','isa','---','temp')],[F('RESERVES','perf','res','□□.□','reserve')],[F('COST INDEX','perf','ci','□□□□','ci')],[L('<INDEX','INIT/REF INDEX'),L('N1 LIMIT>','N1 LIMIT')]);
case'N1 LIMIT':return P([F('SEL/OAT','perf','oat'),T('N1','NOT CALC')],[A('<TO','mode','TO')],[A('<TO-1','mode','TO-1')],[A('<TO-2','mode','TO-2')],[T('MODE',db.perf.mode||'TO')],[L('<PERF INIT','PERF INIT'),L('TAKEOFF>','TAKEOFF REF')]);
case'TAKEOFF REF':return P([F('FLAPS','perf','flaps','□□','flaps'),F('V1','perf','v1','---','speed')],[null,F('VR','perf','vr','---','speed')],[F('CG','perf','cg','--.-%','cg'),F('V2','perf','v2','---','speed')],[T('TRIM','NOT CALC')],[],[L('<INDEX','INIT/REF INDEX')]);
case'APPROACH REF':return P([T('GROSS WT',db.perf.gw||'-----'),T('FLAP/SPD','NOT CALC')],[],[],[],[],[L('<INDEX','INIT/REF INDEX')]);
case'DEP/ARR INDEX':return P([L('<'+(r.origin||'DEP'),'DEPARTURES'),L((r.dest||'ARR')+'>','ARRIVALS')],[],[],[],[],[L('<ROUTE','RTE 1')]);
case'CLB':case'CRZ':case'DES':return P([F('CRZ ALT','perf','alt','-----','alt')],[F('TGT SPD','perf',page+'spd','---','speed')],[],[],[],[L('<PERF INIT','PERF INIT')]);
case'HOLD':return P([F('HOLD AT','hold','name','-----','wp')],[F('INBD CRS','hold','course','---','course')],[A('<TURN '+(db.hold.turn||'R'),'turn')]);
case'ACARS':case'DFDAU':return P([T('','OFFLINE / NOT IMPLEMENTED')],[],[],[],[],[L('<MENU','MENU')]);
case'MAINT INDEX':return P([L('<CDS','CDS')],[L('<FMCS STATUS','FMCS STATUS')],[],[],[],[L('<INDEX','INIT/REF INDEX')]);
case'FMCS STATUS':return P([T('FMC 1',fault()==='fmc1'?'FAIL':'NORMAL')],[T('FMC 2',fault()==='fmc2'?'FAIL':'NORMAL')],[T('SOURCE',$('source').value)],[],[],[L('<INDEX','MAINT INDEX')]);
case'CDS':return P([L('<CURRENT STATUS','CURRENT STATUS')],[L('<FAULT HISTORY','FAULT HISTORY')],[L('<GROUND TESTS','GROUND TESTS')],[],[],[L('<MENU','MENU')]);
case'CURRENT STATUS':return P([T('DEU 1',fault()==='deu'?'FAULT':'NORMAL')],[T('CAPT OUTBD DU',fault()==='du'?'FAULT':'NORMAL')],[],[],[],[L('<INDEX','CDS')]);
case'FAULT HISTORY':return P(...Array.from({length:5},(_,i)=>[T(i===0?'STORED FAULTS':'',db.history[i]||(i===0?'NO FAULT':''))]),[L('<INDEX','CDS')]);
case'GROUND TESTS':return P([L('<DU OPTICAL TEST','DU OPTICAL TEST')],[L('<DU LOOP TEST','DU LOOP TEST')],[L('<DEU SELF-TEST','DEU SELF-TEST')],[],[],[L('<INDEX','CDS')]);
case'DU OPTICAL TEST':return P(...['red','green','blue','stripe'].map(x=>[A('<'+x.toUpperCase(),'optical',x)]),[T('PATTERN',result||'SELECT TEST')],[L('<INDEX','GROUND TESTS')]);
case'DU LOOP TEST':case'DEU SELF-TEST':return P([A('<START TEST','test')],[],[T('TEST RESULT',result||'READY')],[],[],[L('<INDEX','GROUND TESTS')]);default:return P()}}
function val(c){if(!c)return '';if(!c.obj)return c.v||'';return String((c.obj==='route'?R()[c.key]:c.obj==='leg'?R().legs[c.key]?.name:c.obj==='constraint'?R().legs[c.key]?.constraint:db[c.obj][c.key])||c.blank)}
function line(a,b,small=false){let e=document.createElement('div');e.className='line'+(small?' small':'');for(let v of [a,b]){let t=document.createElement('span');t.textContent=v||'';e.append(t)}return e}
function draw(persist=true){const terminal=terminalView();let e=$('display');e.replaceChildren();if(power&&boot&&fault()!=='cdu')e.append(line('SELF TEST',''));else if(live()){let title=['RTE 1','RTE 2','LEGS'].includes(page)?(db.draft?'MOD ':db.active?'ACT ':'')+page:page;e.append(line(title,terminal?terminal.indicator:page==='RTE 1'?'1/'+(2+Math.floor(R().legs.length/5)):page==='RTE 2'?(rp+2)+'/'+(2+Math.floor(R().legs.length/5)):page==='LEGS'?(lp+1)+'/'+(1+Math.floor(R().legs.length/5)):'1/1'));for(let r of rows(terminal)){let d=document.createElement('div');d.className='drow';d.append(line(r[0]?.label,r[1]?.label,true),line(val(r[0]),val(r[1])));e.append(d)}let s=document.createElement('div');s.className='scratch';s.textContent=err||scratch;e.append(s)}$('msg').className=power&&(boot||err)?'on':'';$('fail').className=power&&boot?'on':'';$('ofst').className=power&&boot?'on':'';$('execbar').className='execbar'+(power&&(boot||armed)?' on':'');$('status').textContent=['fmc1','fmc2','cdu'].map(k=>k.toUpperCase()+': '+(!power?'OFF':boot?'TEST':fault()===k?'FAIL':'OK')).join('   ');$('warning').textContent=power&&(!available()||fault()===secondary()&&$('source').value==='NORMAL')?'FMC WARNING (SIM)':'';$('power').textContent=power?'POWER OFF':'POWER ON';$('state').textContent=JSON.stringify({primary:primary(),sub,armed,...db},null,2);panel?.refresh();if(persist)save()}
function go(x){token++;page=x;terminalPage=0;err='';result='';if(x==='RTE 1')rp=0;if(x==='LEGS')lp=0;if(['CDS','ACARS','DFDAU'].includes(x))sub=x;draw()}
function connect(){if(!available()){err='FMC NOT AVAILABLE';draw();return}sub='FMC';go('IDENT');if(fault()===secondary())err='SINGLE FMC OPERATION';draw()}
function valid(c,v){let n=Number(v),num=/^\d+(\.\d+)?$/.test(v);switch(c.type){case'airport':return /^[A-Z]{3,4}$/.test(v);case'wp':return /^[A-Z0-9]{2,7}$/.test(v);case'rwy':return /^(0[1-9]|[12]\d|3[0-6])[LRC]?$/.test(v);case'weight':return num&&n>0&&n<100;case'reserve':return num&&n>=0&&n<30;case'ci':return /^\d+$/.test(v)&&n<=999;case'alt':return /^(FL\d{2,3}|\d{3,5})$/.test(v);case'speed':return /^\d{2,3}$/.test(v)&&n>0&&n<=400;case'flaps':return ['1','5','10','15','25'].includes(v);case'cg':return num&&n>0&&n<100;case'course':return /^\d{1,3}$/.test(v)&&n<=360;case'constraint':return /^(\d{2,3})?\/(FL\d{2,3}|\d{3,5})[AB]?$/.test(v);case'wind':return /^\d{3}\/\d{1,3}$/.test(v);case'temp':return /^-?\d{1,2}$/.test(v);case'irs':return !!navigation.readCoordinate(v);case'radial':return !!navPages.parseRadial(v);default:return v.length<=24}}
function write(c,v,del){if(['route','leg','constraint'].includes(c.obj)){if(c.obj==='leg'&&(c.key>R().legs.length||del&&c.key===R().legs.length)||c.obj==='constraint'&&!R().legs[c.key])return false;if(db.active&&!db.draft)db.draft=copy(db.active);if(db.active)armed=true;let r=R();if(c.obj==='route')r[c.key]=del?'':v;else if(c.obj==='leg'){if(del)r.legs.splice(c.key,1);else if(r.legs[c.key])r.legs[c.key].name=v;else r.legs.push({name:v,via:'DIRECT',constraint:''})}else r.legs[c.key].constraint=del?'':v}else{if(del)delete db[c.obj][c.key];else db[c.obj][c.key]=v;
 if(c.obj==='pos'&&c.key==='irs')flightModel.align(db.sim,del?null:navigation.readCoordinate(v),Date.now());
 if(c.obj==='perf'&&!del){if(c.key==='zfw')db.perf.gw=(Number(v)+5).toFixed(1);if(c.key==='gw'&&Number(v)>5)db.perf.zfw=(Number(v)-5).toFixed(1)}}log('SET '+c.obj+'.'+c.key);return true}
function lsk(i,j){if(!live())return;if(err){err='';draw();return}let c=rows()[i][j];if(!c)return;if(c.to){if(c.to==='GROUND TESTS'&&!ground()){err='TEST INHIBITED';draw();return}go(c.to);return}if(c.obj){if(!scratch){let v=val(c);scratch=v===c.blank?'':v}else if((scratch==='DELETE'||valid(c,scratch))&&write(c,scratch,scratch==='DELETE'))scratch='';else err='INVALID ENTRY'}else switch(c.action){case'connect':connect();return;case'gps':scratch=copyPosition(readAircraft().gps);break;
 case'ref':scratch=copyPosition(database.find(db.pos.ref,readAircraft().position,true));break;
 case'terminal-choice':
   write({obj:'route',key:c.arg.field},c.arg.value,false);
   scratch='';
   go(c.arg.section);
   return;
 case'sequence':db.sim.sequence++;log('NEXT LEG');break;case'activate':if(!R().origin||!R().dest)err='ENTER ORIGIN/DEST';else{db.draft=copy(R());armed=true}break;case'erase':db.draft=null;armed=false;break;case'mode':db.perf.mode=c.arg;break;case'turn':db.hold.turn=db.hold.turn==='L'?'R':'L';break;case'optical':if(!ground()){err='TEST INHIBITED';break}result=c.arg.toUpperCase();$('du').textContent='';$('du').style.background=c.arg==='stripe'?'repeating-linear-gradient(90deg,white 0 10px,black 10px 20px)':c.arg;break;case'test':if(!ground()){err='TEST INHIBITED';break}if(result==='IN PROGRESS')break;result='IN PROGRESS';let t=++token;setTimeout(()=>{if(t!==token||!live())return;result=(page==='DU LOOP TEST'&&fault()==='du'||page==='DEU SELF-TEST'&&fault()==='deu')?'FAIL (SIM)':'PASS (SIM)';log(page+' '+result);draw()},1800);break}draw()}
function executeRoute(){
 if(!armed||!db.draft||!available())return;
 if(!db.draft.origin||!db.draft.dest){err='ENTER ORIGIN/DEST';return}
 const courseNames=route=>[route.origin,...route.legs.map(leg=>leg.name),route.dest].join('/');
 if(!db.active||courseNames(db.draft)!==courseNames(db.active)){
   db.sim.sequence=0;
   const snapshot=readAircraft();
   db.draft.navReference=snapshot.fmc||snapshot.position;
 }
 db.active=copy(db.draft);
 db.draft=null;
 armed=false;
 log('EXEC');
}
const fn={'INIT REF':'INIT/REF INDEX','RTE':'RTE 1','CLB':'CLB','CRZ':'CRZ','DES':'DES','LEGS':'LEGS','DEP ARR':'DEP/ARR INDEX','HOLD':'HOLD','PROG':'PROGRESS','N1 LIMIT':'N1 LIMIT','FIX':'FIX INFO'};
function key(k){if(!live())return;if(k==='MENU'){go('MENU');return}if(fn[k]){if(!available()){err='FMC NOT AVAILABLE';draw();return}if(sub!=='FMC'){connect();return}go(fn[k]);return}if(k==='EXEC'){executeRoute()}else if(k==='NEXT PAGE'||k==='PREV PAGE'){let d=k==='NEXT PAGE'?1:-1;if(page==='RTE 1'&&d===1)go('RTE 2');else if(page==='RTE 2'){if(d===-1&&rp===0)go('RTE 1');else rp=Math.max(0,Math.min(Math.floor(R().legs.length/5),rp+d))}else if(page==='LEGS')lp=Math.max(0,Math.min(Math.floor(R().legs.length/5),lp+d))
 else {
   const terminal=terminalView();
   if(terminal)terminalPage=Math.max(0,Math.min(terminal.total-1,terminalPage+d));
 }}else if(k==='CLR'){if(err)err='';else scratch=scratch==='DELETE'?'':scratch.slice(0,-1)}else if(k==='DEL'){scratch='DELETE';err=''}else{err='';if(scratch==='DELETE')scratch='';if(k==='+/-')scratch=scratch.startsWith('-')?scratch.slice(1):'-'+scratch;else if(scratch.length<24)scratch+=k==='SP'?' ':k}draw()}
function b(parent,label,cb){let x=document.createElement('button');x.textContent=label;x.onclick=cb;$(parent).append(x);return x}for(let i=0;i<6;i++){b('l','—',()=>lsk(i,0)).setAttribute('aria-label','LSK '+(i+1)+'L');b('r','—',()=>lsk(i,1)).setAttribute('aria-label','LSK '+(i+1)+'R')}
['INIT REF','RTE','CLB','CRZ','DES','BRT','MENU','LEGS','DEP ARR','HOLD','PROG','EXEC','N1 LIMIT','FIX','PREV PAGE','NEXT PAGE'].forEach(k=>{let x=b('f',k.replace(' ','\n'),()=>{if(k==='BRT'){$('brt').value=$('brt').value==='100'?50:100;$('brt').oninput()}else key(k)});if(k==='EXEC'){let a=document.createElement('div');a.id='execbar';a.className='execbar';x.prepend(a)}});
'123456789.0'.split('').concat('+/-').forEach(k=>b('n',k,()=>key(k)));'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').concat(['SP','DEL','/','CLR']).forEach(k=>{let x=b('a',k,()=>key(k));if(k.length>1)x.className='special'});
function on(){flightModel.align(db.sim,null,Date.now());delete db.pos.irs;power=true;boot=true;sub='';page='MENU';scratch=err='';armed=false;db.draft=null;let t=++token;log('Power up / BITE');draw();setTimeout(()=>{if(t!==token)return;boot=false;draw()},1100)}
function off(){token++;power=false;boot=false;draw()}
$('power').onclick=()=>power?off():on();$('cycle').onclick=()=>{off();on()};$('brt').oninput=()=>$('display').style.opacity=$('brt').value/100;$('night').onchange=()=>$('unit').classList.toggle('backlit',$('night').checked);
$('fault').onchange=()=>{if(['deu','du'].includes(fault()))db.history.unshift(fault()==='deu'?'DEU 1 FAULT':'CAPT OUTBD DU FAULT');if(boot){on();return}token++;result='';if(!available()&&sub==='FMC'){sub='';page='MENU'}else if(fault()===secondary()&&sub==='FMC')err='SINGLE FMC OPERATION';draw()};
$('source').onchange=()=>{if(boot){on();return}sub='';go('MENU')};$('ground').onchange=()=>{if(boot){draw();return}token++;result='';if(!ground()&&page.includes('TEST')){page='CDS';err='TEST INHIBITED'}draw()};
$('reset').onclick=()=>{db={sim:flightModel.initialFlight(Date.now()),initial:newRoute(),active:null,draft:null,perf:{},pos:{},hold:{},fix:{},history:[],logs:[]};$('fault').value='normal';$('source').value='NORMAL';$('ground').value='ground';$('du').style.background='#050a07';$('du').textContent='DU STANDBY';on();panel.sync()};
db.draft=null;
panel=window.McduAircraftPanel.mount({
 read:readAircraft,data:navigationData,land:window.MCDU_LAND,
 apply:(values,reposition)=>{
   if(!flightModel.setAircraft(db.sim,values,reposition,Date.now()))return false;
   if(reposition)delete db.pos.irs;
   log('AIRCRAFT SETTINGS');
   draw();
   return true;
 },
 setGps:enabled=>{db.sim.gps=enabled;log('GPS '+(enabled?'AVAILABLE':'UNAVAILABLE'));draw()}
});
draw();
setInterval(()=>{
 if(live()&&['POS INIT','POS REF','FIX INFO','PROGRESS'].includes(page))draw(false);
 else panel.refresh();
},1000);
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(()=>$('offline').textContent='Offline cache ready').catch(()=>$('offline').textContent='Offline setup failed');else $('offline').textContent='Local preview — PWA requires HTTPS hosting';
})();
