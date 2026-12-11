const {enterSimulator}=require('./helpers/launcher.cjs'),{webkit,devices}=require('playwright'),assert=require('node:assert/strict'),test=require('node:test');
test('ADIRS original SVG, ISDU and CDU responsive geometry on Linux WebKit', {skip:process.env.MCDU_TEST_WEBKIT!=='1',timeout:45000},async t=>{
 const b=await webkit.launch();t.after(()=>b.close());const {defaultBrowserType,...device}=devices['iPad Mini'];const p=await b.newPage({...device,serviceWorkers:'block'});const errors=[];p.on('pageerror',e=>errors.push(e.message));t.after(()=>assert.deepEqual(errors,[]));
 await p.goto(process.env.MCDU_TEST_URL||'http://127.0.0.1:3000/');await enterSimulator(p);await p.locator('#show-adirs').click();await p.waitForFunction(()=>document.querySelector('#msu-status').textContent.includes('NAV'));
 await p.waitForTimeout(350);
 for(const [width,height] of [[768,1024],[1024,768],[375,812],[320,568]]){
  await p.setViewportSize({width,height});
  assert.equal(await p.locator('#isdu-displays [data-slot]').count(),13);
  for(const sel of ['#isdu-unit','#adirs-unit']){const r=await p.locator(sel).boundingBox();assert.ok(r.width<=width&&r.x>=-1,JSON.stringify(r));}
  for(const target of await p.locator('#isdu-keys button,#msu-L,#msu-R,#isdu-brt').evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return [r.width,r.height];})))assert.ok(target.every(n=>n>=43.9),JSON.stringify(target));
 }
 const key=p.locator('[data-isdu-key="2"]');await key.tap();assert.equal(await p.locator('#isdu-left').textContent(),'     N');
 await p.locator('#show-mcdu').click();await p.waitForFunction(()=>document.querySelector('#display').children.length===14);
});
