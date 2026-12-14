const assert = require('node:assert/strict');
const test = require('node:test');
const { chromium, webkit, devices } = require('playwright');

const url = process.env.MCDU_TEST_URL || 'http://localhost:3000/';
const cards = new Map([
  ['electric-power','electric-power'],['pneumatic-power','pneumatic-power'],['exterior','structure-general'],
  ['interior','interior'],['flight-control','flight-control'],['air-conditioning','air-conditioning'],['engine-air','engine-air'],['engine','engine']
]);
const moduleUrl = (id, directory=false) => new URL('modules/'+id+'/'+(directory?'':'index.html'),url).href;
async function browser(t, { offline=false, web=false, mobile=false }={}) {
  const instance=await (web?webkit.launch():chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}));
  t.after(()=>instance.close());
  const {defaultBrowserType,...options}=devices[mobile?'iPhone 13 Mini':'iPad Mini'];
  const context=await instance.newContext({...options,serviceWorkers:offline?'allow':'block'});
  const page=await context.newPage();
  return {page,context};
}
async function menu(page) {
  await page.goto(url);
  await page.locator('#cover-enter').click();
}
async function enter(page,key) {
  const slug=cards.get(key);
  await page.locator('[data-module="'+key+'"]').click();
  await page.locator('#training-systems[data-module="'+slug+'"][data-boot-state="ready"]').waitFor({state:'visible'});
  return page.frameLocator('#systems-frames iframe[data-module="'+slug+'"]');
}
async function set(frame, values) {
  const first=frame.locator('[name="'+Object.keys(values)[0]+'"]');
  const form=first.locator('xpath=ancestor::form');
  for(const [id,value] of Object.entries(values)) {
    const field=form.locator('[name="'+id+'"]');
    if(await field.evaluate(el=>el.tagName==='SELECT'))await field.selectOption(String(value));
    else await field.fill(String(value));
  }
  await form.getByRole('button',{name:'適用',exact:true}).click();
}
const output=(frame,id)=>frame.locator('[data-reading="'+id+'"]').textContent();
const press=(frame,id)=>frame.locator('[data-control="'+id+'"]').click();

test('eight Training Menu entries lazy load independently, restore focus and support Back/Forward', {timeout:60000}, async t=>{
  const {page}=await browser(t);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  let mcduBoot=0;
  page.on('request',req=>{if(new URL(req.url()).pathname.endsWith('/app.js')&&!req.url().includes('/modules/')) mcduBoot+=1;});
  await menu(page);
  assert.equal(await page.locator('.module-count strong').textContent(),'11');
  assert.equal(await page.locator('[data-training-entry]').count(),9);
  assert.equal(await page.locator('.training-module[aria-disabled="true"]').count(),0);
  for(const [key,id] of cards){
    const frame=await enter(page,key);
    await frame.locator('#module-title').waitFor({state:'visible'});
    await frame.locator('#tab-schematic').click();
    const options=await frame.locator('#observe option').count();
    assert.ok(options>=8,id);
    assert.ok(await frame.locator('#diagram svg [role="button"]').count()>=8,id);
    await frame.locator('#training-return').click();
    await page.waitForFunction(key=>document.activeElement?.dataset.module===key,key);
  }
  assert.equal(mcduBoot,0);
  assert.equal(await page.locator('#display > *').count(),0);
  await page.evaluate(()=>history.back());
  await page.locator('#training-systems[data-module="engine"]').waitFor({state:'visible'});
  await page.evaluate(()=>history.forward());
  await page.locator('#training-menu').waitFor({state:'visible'});
  assert.equal(await page.locator('#systems-frames iframe').count(),8);
  assert.deepEqual(errors,[]);
});

test('ATA24 panel, AC path, exercise scoring and IndexedDB after reload', {timeout:45000}, async t=>{
  const {page}=await browser(t);
  await menu(page);
  let frame=await enter(page,'electric-power');
  await frame.locator('#tab-exercise').click();
  await frame.locator('#scenario-select').selectOption('E01');
  await frame.locator('#scenario-start').click();
  await frame.locator('#tab-panel').click();
  await set(frame,{gpu:true});
  assert.equal(await frame.locator('[data-instrument-light="groundAvailable"][data-color="blue"]').getAttribute('data-active'),'true');
  await press(frame,'groundService');
  assert.match(await output(frame,'ground'),/給電 \/ 給電/);
  assert.equal(await output(frame,'epc'),'OPEN / OPEN');
  await press(frame,'gpuOn');
  assert.equal(await output(frame,'sources'),'GPU / GPU');
  await frame.getByRole('button',{name:'AC METER GRD PWR',exact:true}).click();
  assert.equal(await frame.locator('[data-meter="acV"]').textContent(),'115');
  assert.equal(await frame.locator('[data-meter="acAmp"]').textContent(),'');
  await frame.locator('#tab-exercise').click();
  await frame.locator('#scenario-check').click();
  assert.match(await frame.locator('#exercise-result').textContent(),/確認しました/);
  await frame.locator('#training-return').click();
  await page.locator('#training-menu').waitFor({state:'visible'});
  await page.reload();
  await page.locator('#cover-enter').click();
  frame=await enter(page,'electric-power');
  assert.match(await frame.locator('#exercise-progress').textContent(),/1 \/ 22/);
  await frame.locator('#tab-panel').click();
  assert.equal(await output(frame,'sources'),'GPU / GPU');
  await frame.locator('#tab-exercise').click();
  await frame.locator('#scenario-exit').click();
  await frame.locator('#tab-panel').click();
  assert.equal(await output(frame,'sources'),'無給電 / 無給電');
});

test('Standalone Exterior Mobile and access fixtures, momentary release, explicit Menu return', {timeout:40000}, async t=>{
  const {page}=await browser(t,{mobile:true});
  await page.goto(moduleUrl('structure-general'));
  await page.locator('#tab-overview').waitFor({state:'visible'});
  await page.locator('#tab-panel').tap();
  const unlock=page.locator('[data-control="unlock"]');
  await unlock.press('Space');
  assert.equal(await unlock.getAttribute('aria-pressed'),'false');
  await press(page,'request');
  assert.equal(await output(page,'unlk'),'点滅');
  await page.locator('#step-ms').fill('30000');
  await page.locator('#step-value button').click();
  assert.match(await output(page,'access'),/RELEASED/);
  for(const width of [320,375,812,1024]){
    await page.setViewportSize({width,height:800});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    const bounds=await unlock.boundingBox();
    assert.ok(bounds.width>=44&&bounds.height>=44,width);
  }
  await page.locator('#training-return').tap();
  await page.locator('#training-menu').waitFor({state:'visible'});
  assert.equal(new URL(page.url()).searchParams.has('training'),false);
});

test('Module asset failure can retry without dependent MCDU and without duplicating a generation', {timeout:45000}, async t=>{
  const {page}=await browser(t);
  let blocked=true;
  await page.route('**/modules/engine/model.mjs',route=>blocked?route.abort():route.continue());
  await menu(page);
  const card=page.locator('[data-module="engine"]');
  await card.evaluate(el=>{el.click();el.click();});
  await page.locator('#systems-retry').waitFor({state:'visible'});
  assert.equal(await page.locator('#systems-frames iframe').count(),1);
  blocked=false;
  await page.locator('#systems-retry').click();
  await page.locator('#training-systems[data-boot-state="ready"]').waitFor({state:'visible'});
  assert.equal(await page.locator('#systems-frames iframe').count(),1);
  assert.equal(await page.locator('#training-simulator-entry').count(),0);
  await page.frameLocator('#systems-frames iframe').locator('#training-return').click();
  await page.locator('#launch-mcdu').click();
  await page.waitForFunction(()=>window.B737TrainingLauncher.ready);
  assert.deepEqual(await page.evaluate(()=>['#display > *','#l button','#r button'].map(q=>document.querySelectorAll(q).length)),[14,6,6]);
});

test('Ver.6.0.0 caches all eight modules for offline direct navigation and keeps hydraulic and MCDU usable', {timeout:60000}, async t=>{
  const {page,context}=await browser(t,{offline:true});
  await menu(page);
  await page.waitForFunction(()=>document.querySelector('#training-cache-status').dataset.ready==='true');
  await context.setOffline(true);
  for(const id of cards.values()){
    await page.goto(moduleUrl(id,true));
    await page.locator('#tab-schematic').click();
    assert.ok(await page.locator('#diagram svg rect').count()>=8,id);
  }
  await page.locator('#training-return').click();
  await page.locator('[data-module="hydraulic-power"]').click();
  await page.locator('#training-hydraulic[data-boot-state="ready"]').waitFor({state:'visible'});
  await page.frameLocator('#hydraulic-frame-slot iframe').locator('#training-return').click();
  await page.locator('#launch-mcdu').click();
  await page.waitForFunction(()=>window.B737TrainingLauncher.ready);
  assert.equal(await page.locator('#display > *').count(),14);
});

test('WebKit ATA21, ATA36 and ATA75 use independent documents, inputs and indications',
  {skip:!process.env.MCDU_TEST_WEBKIT,timeout:42000},async t=>{
    const {page}=await browser(t,{web:true});
    await menu(page);
    const pneu=await enter(page,'pneumatic-power');
    await pneu.locator('#tab-panel').click();
    await pneu.getByRole('button',{name:'ISOLATION VALVE CLOSE',exact:true}).click();
    assert.equal(await output(pneu,'isolation'),'CLOSED / CLOSED');
    await pneu.locator('#training-return').click();
    const air=await enter(page,'engine-air');
    await air.locator('#tab-panel').click();
    await set(air,{adiru:false});
    assert.match(await output(air,'p0Display'),/EEC P0 Sensor/);
    await air.locator('#training-return').click();
    const cabin=await enter(page,'air-conditioning');
    await cabin.locator('#tab-panel').click();
    await set(cabin,{cpcMode:'MAN'});
    assert.equal(await cabin.locator('[data-instrument-light="cpcManual"][data-color="green"]').getAttribute('data-active'),'true');
  });

test('QSG Exterior live door faceplate, P7 and narrow pane access stay in sync', {timeout:50000}, async t=>{
  const {page}=await browser(t);
  await menu(page);
  const frame=await enter(page,'exterior');
  await frame.locator('#tab-panel').click();
  await set(frame,{door:'AFT CARGO'});
  await press(frame,'forward');
  assert.equal(await frame.locator('[data-window="AFT CARGO"]').getAttribute('data-active'),'true');
  assert.equal(await frame.locator('.plate-windows [data-window][data-active="true"]').count(),2);
  await frame.getByRole('button',{name:'MASTER CAUTION · L',exact:true}).click();
  assert.equal(await frame.locator('[data-window="AFT CARGO"]').getAttribute('data-active'),'true');
  assert.equal(await frame.locator('[data-window="p7Doors"]').getAttribute('data-active'),'false');
  await page.setViewportSize({width:390,height:844});
  assert.equal(await frame.locator('[data-window]').count(),28);
  await frame.getByRole('button',{name:'L FWD ON',exact:true}).click();
  assert.equal(await frame.locator('[data-window="LFwdOn"]').getAttribute('data-active'),'true');
  assert.equal(await frame.locator('[data-window="RForwardOn"]').getAttribute('data-active'),'false');
  assert.equal(await frame.locator('body').evaluate(el=>el.scrollWidth<=el.ownerDocument.defaultView.innerWidth+1),true);
  await frame.locator('#tab-schematic').click();
  assert.match(await frame.locator('#diagram svg').textContent(),/117 FT 5 IN/);
});

test('QSG Flight Control and Interior operate from independent panel controls', {timeout:50000}, async t=>{
  const {page}=await browser(t);
  await menu(page);
  const flight=await enter(page,'flight-control');
  await flight.locator('#tab-panel').click();
  await set(flight,{aileron:60});
  await flight.locator('#step1000').click();
  await flight.locator('meter[aria-label="AILERON"][value="60"]').waitFor({state:'visible'});
  await flight.getByRole('button',{name:'FLT CONTROL A OFF',exact:true}).click();
  assert.match(await output(flight,'supplies'),/^未成立 \/ 成立/);
  await flight.locator('#training-return').click();
  const cabin=await enter(page,'interior');
  await cabin.locator('#tab-panel').click();
  await cabin.getByRole('button',{name:'CABIN PROFILE INT',exact:true}).click();
  assert.match(await output(cabin,'seats'),/INT 144/);
  await cabin.getByRole('button',{name:'P5 OFF',exact:true}).click();
  await cabin.getByRole('button',{name:'ATTENDANT ON',exact:true}).click();
  assert.equal(await cabin.locator('[data-window="actual"]').getAttribute('data-active'),'true');
  assert.equal(await cabin.locator('[data-window="charging"]').getAttribute('data-active'),'false');
});
