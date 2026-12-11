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
