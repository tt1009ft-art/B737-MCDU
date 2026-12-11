const { enterSimulator } = require('./helpers/launcher.cjs');
const assert=require('node:assert/strict'),test=require('node:test');
const {chromium,devices}=require('playwright');
const url=process.env.MCDU_TEST_URL||'http://127.0.0.1:3000/';
const data=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('mcdu-v3')));
const wait=(p,sel,value)=>p.waitForFunction(([s,v])=>document.querySelector(s)?.textContent.includes(v),[sel,value],{timeout:15000});
async function setup(t,device=devices['iPad Mini']){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});t.after(()=>browser.close());
 const {defaultBrowserType,...config}=device,context=await browser.newContext(config),p=await context.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));t.after(()=>assert.deepEqual(errors,[]));await p.goto(url); await enterSimulator(p);await wait(p,'#display','MENU');
 return {p,context};
}
test('No.10-1 ISDU keypad, independent selectors, true simulation clock, ND flags, AC backup and PWA', {timeout:80000},async t=>{
 const {p,context}=await setup(t);
 await p.waitForFunction(()=>navigator.serviceWorker.controller);
 await p.locator('#show-adirs').click();await wait(p,'#msu-status','POWER_CHECK');
 assert.equal(await p.locator('#isdu-unit').count(),1);assert.equal(await p.locator('#adirs-unit select,#adirs-unit input').count(),0);
 assert.ok(await p.locator('#msu-gps').boundingBox().then(async g=>g.y<(await p.locator('#msu-sides').boundingBox()).y));
 const entry=async (...keys)=>{for(const k of keys)await p.locator('[data-isdu-key="'+k+'"]').tap();};
 await entry('2',...'35330');
 assert.equal(await p.locator('[data-isdu-key="ENT"]').evaluate(el=>el.classList.contains('lit')),true);
 await entry('ENT','6',...'139460','ENT');await p.waitForFunction(()=>JSON.parse(localStorage.getItem('mcdu-v3')).adirs.R.positionSource==='ISDU_KEYBOARD');
 assert.equal((await data(p)).adirs.L.positionSource,'ISDU_KEYBOARD');
 // Prior to completion the ND reports invalid track; AIR DATA is not an IR output.
 await p.locator('#show-nd').click();await p.waitForFunction(()=>document.querySelector('#nd-svg [data-alert="TRK"]'));
 await p.locator('#show-adirs').click();await p.locator('#msu-profile').selectOption('ACCELERATED');await wait(p,'#msu-status','L NAV / NAV');
 await p.locator('#msu-profile').selectOption('REAL');assert.equal((await data(p)).clock.rate,1);
 const selector=p.locator('#isdu-mode-knob');await selector.press('ArrowLeft');await selector.press('ArrowLeft');
 await wait(p,'#isdu-left','N3533');const b=(await data(p)).adirs.isdu.brightness;await p.locator('#isdu-brt').press('ArrowLeft');assert.equal((await data(p)).adirs.isdu.brightness,b-10);
 await p.locator('#isdu-side').press('ArrowRight');assert.equal((await data(p)).adirs.isdu.side,'R');
 const left=p.locator('#msu-L');await left.press('ArrowRight');assert.equal((await data(p)).adirs.L.selectedMode,'NAV');await left.press('Space');await left.press('ArrowRight');assert.equal((await data(p)).adirs.L.selectedMode,'ATT');assert.equal((await data(p)).adirs.R.selectedMode,'NAV');
 await p.locator('#show-mcdu').click();await p.locator('details').filter({hasText:'Independent Fault Injection'}).first().evaluate(el=>el.open=true);
 await p.locator('#fault-adiruAcL').check();await p.locator('#show-adirs').click();await wait(p,'#msu-status','DC 28V');
 await p.locator('#msu-voltage').fill('17.9');await p.locator('#msu-voltage').press('Tab');await wait(p,'#msu-status','L ATT / OFF');
 await p.locator('#show-mcdu').click();await p.locator('#fault-gpsL').check();await p.locator('#show-adirs').click();assert.equal(await p.locator('#msu-gps').evaluate(el=>el.classList.contains('on')),false);
 await p.locator('#msu-caution-push').focus();await p.keyboard.down('Space');
 await p.waitForFunction(()=>document.querySelector('#msu-gps').classList.contains('on'));
 await p.keyboard.up('Space');await p.waitForFunction(()=>!document.querySelector('#msu-gps').classList.contains('on'));
 await p.locator('#show-mcdu').click();await p.locator('#fault-gpsR').check();await p.locator('#show-adirs').click();await p.waitForFunction(()=>document.querySelector('#msu-gps').classList.contains('on'));
 await context.setOffline(true);await p.reload(); await enterSimulator(p);await wait(p,'#display','MENU');await p.locator('#show-adirs').click();await wait(p,'#msu-status','L ATT');assert.equal((await data(p)).adirs.isdu.side,'R');
});
test('No.10-1 iPhone narrow hardware and portrait/landscape preserve CDU and touch target layout', {timeout:40000},async t=>{
 const {p}=await setup(t,devices['iPhone 13 Mini']);await p.locator('#show-adirs').click();await wait(p,'#msu-status','L NAV');
 const check=async()=>{
  assert.ok(await p.locator('#isdu-unit').evaluate(el=>el.getBoundingClientRect().width<=innerWidth));
  assert.ok(await p.locator('#adirs-unit').evaluate(el=>el.getBoundingClientRect().width<=innerWidth));
  assert.equal(await p.locator('#isdu-keys button').count(),12);
  const rects=await p.locator('#isdu-keys button').evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]}));
  for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){const a=rects[i],b=rects[j];assert.ok(a[2]<=b[0]||b[2]<=a[0]||a[3]<=b[1]||b[3]<=a[1]);}
 };
 await check();await p.setViewportSize({width:812,height:375});await check();await p.locator('#show-mcdu').click();await wait(p,'#display','MENU');assert.equal(await p.locator('#display').evaluate(el=>el.children.length),14);
});
test('MSU original SVG and No.10-2 ISDU independent ENT/TEST, 13 slots and hold cancellation', {timeout:60000},async t=>{
 const {p}=await setup(t,devices['iPhone 13 Mini']);await p.locator('#show-adirs').click();await wait(p,'#msu-status','L NAV');
 assert.equal(await p.locator('#msu-svg').getAttribute('viewBox'),'0 0 360 248');
 assert.equal(await p.locator('#isdu-left [data-slot]').count(),6);assert.equal(await p.locator('#isdu-right [data-slot]').count(),7);
 const screen=()=>p.locator('#sim-screens').getAttribute('data-screen');
 const checkSize=async()=>{
  const layout=await p.locator('#isdu-keys button,#isdu-brt,#isdu-side,#isdu-mode-knob,#msu-L,#msu-R').evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return {id:el.id||el.dataset.isduKey,w:r.width,h:r.height,x:r.x,right:r.right};}));
  for(const r of layout){assert.ok(r.w>=43.9&&r.h>=43.9,JSON.stringify(r));assert.ok(r.x>=-1&&r.right<=await p.evaluate(()=>innerWidth)+1,JSON.stringify(r));}
  const left=await p.locator('#msu-L').boundingBox(),svg=await p.locator('#msu-svg').boundingBox();
  assert.ok(Math.abs((left.x+left.width/2-svg.x)/svg.width-87/360)<.003);
 };
 await p.waitForTimeout(350);await checkSize();await p.setViewportSize({width:320,height:568});await checkSize();await p.setViewportSize({width:812,height:375});await checkSize();await p.setViewportSize({width:375,height:812});
 const push=async(...keys)=>{for(const k of keys)await p.locator('[data-isdu-key="'+k+'"]').tap();};
 await push('2','3');assert.equal(await p.locator('#isdu-left').textContent(),'    N3');assert.equal((await data(p)).adirs.commandHistory.length,0);
 await push('5','0','0','0','ENT');await p.waitForFunction(()=>JSON.parse(localStorage.getItem('mcdu-v3')).adirs.commandHistory.some(c=>c.type==='LATITUDE'));
 let s=(await data(p)).adirs;assert.deepEqual(s.commandHistory.at(-1).sentTo,['L','R']);assert.equal(s.L.enteredFields.latitude.value,35);assert.equal(s.L.enteredPosition,null);assert.equal((await p.locator('#isdu-left').textContent()).includes('N35000'),false);
 const mode=p.locator('#isdu-mode-knob');await mode.press('ArrowLeft');await mode.press('ArrowLeft');await wait(p,'#isdu-left','N35000');
 await mode.press('ArrowLeft');await mode.press('ArrowLeft');await wait(p,'#msu-status','SIMULATED TEST PREVIEW');assert.equal(await p.locator('#isdu-left').textContent(),'888888');assert.equal(await p.locator('#isdu-right').textContent(),'8888888');
 s=(await data(p)).adirs;assert.equal(s.L.isduTestRequested,true);assert.equal(s.R.isduTestRequested,true);assert.equal(await p.locator('[data-isdu-key="ENT"]').isDisabled(),true);
 await mode.press('ArrowRight');assert.equal((await data(p)).adirs.L.isduTestRequested,false);
 const brt=p.locator('#isdu-brt');await brt.press('ArrowLeft');assert.equal(await p.locator('#isdu-unit').evaluate(el=>el.style.getPropertyValue('--isdu-backlight')),'0.9');
 const knob=p.locator('#msu-L');await knob.scrollIntoViewIfNeeded();const r=await knob.boundingBox();
 await p.mouse.move(r.x+r.width/2,r.y+r.height/2);await p.mouse.down();await p.waitForTimeout(510);assert.equal(await knob.getAttribute('data-pulled'),'true');await p.mouse.up();assert.equal(await knob.getAttribute('data-pulled'),'false');
 await knob.press('ArrowRight');assert.equal((await data(p)).adirs.L.selectedMode,'NAV');
 await knob.press('Space');await p.locator('#show-mcdu').click();await p.locator('#show-adirs').click();await knob.press('ArrowRight');assert.equal((await data(p)).adirs.L.selectedMode,'NAV');assert.equal(await screen(),'adirs');
 const labelsBefore=await p.locator('#msu-labels-L').evaluate(el=>el.outerHTML);await knob.press('Space');await knob.press('ArrowRight');assert.equal(await p.locator('#msu-labels-L').evaluate(el=>el.outerHTML),labelsBefore);assert.equal((await data(p)).adirs.R.selectedMode,'NAV');
 await p.locator('#show-mcdu').click();await wait(p,'#display','MENU');assert.equal(await p.locator('#display').evaluate(el=>el.children.length),14);
});
test('No.10-2 CDU SET IRS HDG and ISDU share actual ATT manual heading without overwriting position', {timeout:45000},async t=>{
 const {p}=await setup(t);
 await p.locator('#show-adirs').click();await wait(p,'#msu-status','L NAV');
 const knob=p.locator('#msu-L');await knob.press('Space');await knob.press('ArrowRight');
 await p.locator('#msu-profile').selectOption('ACCELERATED');await wait(p,'#msu-status','L ATT / ATT ·');
 await p.locator('#msu-profile').selectOption('REAL');
 await knob.press('ArrowLeft');await wait(p,'#msu-status','L NAV / ATT ·');
 for(const k of ['5',...'123','ENT'])await p.locator('[data-isdu-key="'+k+'"]').tap();
 const prior=(await data(p)).pos.irs;
 await p.locator('#show-mcdu').click();await wait(p,'#display','MENU');await p.locator('#unit').getByRole('button',{name:'LSK 1L',exact:true}).tap();await wait(p,'#display','IDENT');
 await p.locator('#unit').getByRole('button',{name:'LSK 6R',exact:true}).tap();await wait(p,'#display','SET IRS HDG');
 await wait(p,'#display','123');
 const key=async k=>p.locator('#unit').getByRole('button',{name:k,exact:true}).tap();
 for(let i=0;i<3;i++)await key('CLR');
 for(const k of '321')await key(k);
 await key('LSK 5R');
 await p.waitForFunction(()=>JSON.parse(localStorage.getItem('mcdu-v3')).adirs.L.manualHeadingDeg===321);
 assert.equal((await data(p)).pos.irs,prior);assert.equal((await data(p)).adirs.R.manualHeadingDeg,null);await wait(p,'#display','321');
 await p.locator('#show-adirs').click();await wait(p,'#isdu-left','321');
});
