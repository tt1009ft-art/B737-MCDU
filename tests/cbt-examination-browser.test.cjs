const { authenticate } = require('./helpers/launcher.cjs');
const assert = require('node:assert/strict');
const test = require('node:test');
const { officialFixture } = require('./helpers/cbt-610-fixture.cjs');
const publicRelease = require('../data/cbt/release.json');
const {chromium,webkit,devices} = require('playwright');
const root = process.env.MCDU_TEST_URL || 'http://localhost:3000/';
const menuUrl = new URL('?training=menu',root).href;
const examUrl = new URL('modules/cbt-examination/',root).href;
const launch = {executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']};

async function environment(t,{offline=false,safari=false,realBank=false,deviceName='iPad Mini landscape'}={}) {
  const browser=await (safari?webkit.launch():chromium.launch(launch));
  t.after(()=>browser.close());
  const {defaultBrowserType,...device}=devices[deviceName];
  const context=await browser.newContext({...device,serviceWorkers:offline?'allow':'block'});
  const page=await context.newPage();
  if (!realBank) {
    const empty = {...publicRelease, historicalQuestions:[], questions:[], approvedManifest:[], sources:[], evidence:[]};
    await page.addInitScript(bundle => {
      const fetchRelease = window.fetch;
      window.fetch = (input, init) => {
        const url = new URL(input instanceof Request ? input.url : input, location.href);
        if (url.origin === location.origin && url.pathname.endsWith('/data/cbt/release.json')) {
          return Promise.resolve(Response.json(bundle));
        }
        return fetchRelease.call(window, input, init);
      };
    }, empty);
  }
  return {context,page};
}
async function fromMenu(page) {
  await page.locator('#training-menu [data-module="cbt-examination"]').click();
  return examFrame(page);
}
async function examFrame(page) {
  await page.locator('#training-systems[data-module="cbt-examination"][data-boot-state="ready"]').waitFor();
  return page.frameLocator('iframe[data-module="cbt-examination"]');
}
async function importFixture(frame, fixture = officialFixture()) {
  await frame.getByText('問題バンクの管理',{exact:true}).click();
  await frame.locator('#private-bank').setInputFiles({
    name: 'cbt-610-test.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(fixture))
  });
  await frame.getByRole('status').filter({ hasText: 'この端末に保存しました' }).waitFor();
}

async function begin(frame,subject) {
  const card=frame.locator('.subjects .card').filter({has:frame.getByRole('heading',{name:subject,exact:true})});
  await card.getByRole('button',{name:'模擬試験を開始'}).click();
  await frame.locator('#start-exam').click();
  await frame.locator('#question-title').waitFor();
}

async function answer(frame,id='a') {
  const question=frame.locator(`#content input[type="radio"][value="${id}"]`);
  await question.check();
  await frame.locator('.numbers button[aria-current="step"].answered').waitFor();
}

test('CBT launches without the MCDU, persists the set, confirms submission, explains all choices and allows retake', {timeout:80000}, async t=>{
  const {page}=await environment(t);
  const unexpected=[];page.on('pageerror',error=>unexpected.push(error.message));
  await page.goto(menuUrl);
  await authenticate(page);
  let frame=await fromMenu(page);
  assert.equal(await page.locator('#display > *').count(),0);
  assert.equal(await page.evaluate(()=>localStorage.getItem('mcdu-v3')),null);
  assert.equal(await frame.locator('.subjects article,.subjects section').count(),4);
  await importFixture(frame);
  await begin(frame,'航空法規');
  assert.equal(await frame.locator('.numbers button').count(),20);
  const first=await frame.locator('#question-title').textContent();
  assert.equal(await frame.locator('.explanation').count(),0);
  await answer(frame,'b');
  await frame.locator('#flag').click();
  await frame.locator('#question-2').click();
  await frame.locator('#question-2[aria-current]').waitFor();
  assert.notEqual(await frame.locator('#question-title').textContent(),first);
  await frame.locator('#confirm-exam').click();
  assert.equal(await frame.locator('#submit-exam').isDisabled(),false);
  assert.match(await frame.locator('#content').textContent(),/解答済み 1問.*未解答 19問/s);
  await page.reload();
  await authenticate(page);
  frame=await examFrame(page);
  await frame.locator('#confirm-title').waitFor();
  assert.equal(await frame.locator('#submit-exam').isDisabled(),false);
  await frame.getByRole('button',{name:'試験に戻る'}).click();
  await frame.locator('#question-title').waitFor();
  await frame.locator('#question-1').click();
  await frame.locator('#question-1[aria-current]').waitFor();
  assert.equal(await frame.locator('#question-title').textContent(),first);
  assert.equal(await frame.locator('input[value="b"]').isChecked(),true);
  assert.equal(await frame.locator('#flag').getAttribute('aria-pressed'),'true');
  const prompts=new Set();
  for(let i=1;i<=20;i++){
    await frame.locator('#question-'+i).click();
    await frame.locator('#question-'+i+'[aria-current]').waitFor();
    prompts.add(await frame.locator('#question-title').textContent());
    await answer(frame);
  }
  assert.equal(prompts.size,20);
  await frame.locator('#confirm-exam').click();
  await frame.locator('#submit-exam').click();
  assert.equal(await frame.locator('.score strong').textContent(),'100');
  await frame.locator('#open-review').click();
  await frame.locator('#review-title').waitFor();
  assert.equal(await frame.locator('.explanation').count(),20);
  assert.equal(await frame.locator('.choice-notes > li').count(),80);
  await frame.locator('#finish-review').click();
  await frame.locator('#subjects-title').waitFor();
  assert.match(await frame.locator('.subjects .card').first().textContent(),/1回.*100点/s);
  await frame.locator('.subjects .card').first().getByRole('button',{name:'成績'}).click();
  assert.match(await frame.locator('#content').textContent(),/問題別正答率/);
  await frame.getByRole('button',{name:'科目選択へ'}).click();
  await frame.locator('.subjects .card').first().getByRole('button',{name:'復習'}).click();
  await frame.getByRole('button',{name:'見直し登録',exact:true}).click();
  assert.match(await frame.locator('#content').textContent(),/1問/);
  await frame.getByRole('button',{name:'解説を表示'}).click();
  await frame.locator('.choice-notes').waitFor();
  await frame.getByRole('button',{name:'科目選択へ'}).click();
  await begin(frame,'航空法規');
  const next=new Set();
  for(let i=1;i<=20;i++){
    await frame.locator('#question-'+i).click();
    await frame.locator('#question-'+i+'[aria-current]').waitFor();
    next.add(await frame.locator('#question-title').textContent());
  }
  assert.ok([...next].some(prompt=>!prompts.has(prompt)));
  await frame.locator('.topbar #training-menu').click();
  await page.locator('#launch-mcdu').click();
  await page.waitForFunction(()=>window.B737TrainingLauncher.ready);
  assert.deepEqual(await page.evaluate(()=>['#display > *','#l button','#r button'].map(sel=>document.querySelectorAll(sel).length)),[14,6,6]);
  assert.deepEqual(unexpected,[]);
});

test('No.12-8 public explanations and manual all-blank submission work offline on iPhone WebKit', {
  skip:!process.env.MCDU_TEST_WEBKIT,timeout:60000
}, async t=>{
  const {createServer}=require('node:http');
  const {resolve,extname,sep}=require('node:path');
  const {readFile}=require('node:fs/promises');
  const site=resolve(__dirname,'..');
  const types={'.html':'text/html','.mjs':'application/javascript','.js':'application/javascript','.css':'text/css','.json':'application/json'};
  let disconnected=false;
  const server=createServer(async (req,res)=>{
    if (disconnected) { res.destroy(); return; }
    try {
      const pathname=new URL(req.url,'http://localhost/').pathname;
      const filename=resolve(site,pathname==='/'?'index.html':pathname.slice(1));
      if (!filename.startsWith(site+sep) || pathname.split('/').some(name=>name.startsWith('.'))) throw new Error('Outside fixture root');
      const bytes=await readFile(filename);
      res.writeHead(200,{'Content-Type':types[extname(filename)] ?? 'application/octet-stream','Cache-Control':'no-store'});
      res.end(bytes);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).once('error',reject));
  t.after(()=>server.close());
  const {page}=await environment(t,{offline:true,safari:true,realBank:true,deviceName:'iPhone 13 Mini'});
  await page.goto(`http://127.0.0.1:${server.address().port}/?training=menu`);
  await authenticate(page);
  await page.waitForFunction(()=>navigator.serviceWorker.controller && document.querySelector('#training-cache-status').dataset.ready==='true');
  disconnected=true;
  const frame=await fromMenu(page);
  const law=frame.locator('.subjects .card').filter({has:frame.getByRole('heading',{name:'航空法規',exact:true})});
  assert.match(await law.textContent(),/復習専用（出題当時の法規）37問.*青本で解説を照合319問.*解説を部分確認15問/s);
  await law.getByRole('button',{name:'復習',exact:true}).tap();
  await frame.getByRole('button',{name:'出題当時の法規'}).tap();
  assert.match(await frame.locator('#content').textContent(), /模擬試験の対象外/);
  assert.equal(await frame.locator('.law-review').count(),0);
  assert.ok(!(await frame.locator('#content').textContent()).includes(publicRelease.historicalQuestions[0].validation.legalCheck));
  const correct = Number(publicRelease.historicalQuestions[0].officialKey.acceptedChoiceIds[0]);
  await frame.locator('#content li button').nth(correct-1).tap();
  assert.match(await frame.locator('.explanation').textContent(), /公式正答.*新航空法規解説/s);
  assert.match(await frame.locator('.law-review').textContent(), /復習専用の理由.*予備品証明/s);
  await frame.getByRole('button',{name:'次 ›'}).tap();
  assert.equal(await frame.locator('.explanation').count(),0);
  await frame.getByRole('button',{name:'試験期別'}).tap();
  await frame.getByLabel('試験期',{exact:true}).selectOption('2017-07');
  await frame.getByLabel('問題番号').selectOption({label:'平成29年7月 問16'});
  assert.equal(await frame.locator('.law-review').count(),0);
  await frame.locator('.practice-choices button').first().tap();
  assert.match(await frame.locator('.law-review').textContent(), /現行法との照合.*2026-12-15.*附属書第三/s);
  assert.match(await frame.getByRole('link',{name:'航空法施行規則第14条'}).getAttribute('href'),/327M50000800056.*2026-12-15/);
  await frame.getByRole('button',{name:'科目選択へ'}).tap();
  const electrical=frame.locator('.subjects .card').filter({has:frame.getByRole('heading',{name:'電気装備品',exact:true})});
  assert.match(await electrical.textContent(),/青本で解説を照合406問.*解説を部分確認25問/s);
  await electrical.getByRole('button',{name:'過去問を解く'}).tap();
  assert.equal(await frame.getByLabel('問題番号').locator('option').count(),431);
  await frame.getByLabel('試験期',{exact:true}).selectOption('2018-03');
  await frame.getByLabel('問題番号').selectOption({label:'平成30年3月 問9'});
  await frame.locator('.figure img').first().evaluate(img => img.decode());
  await frame.locator('.practice-choices button').nth(3).tap();
  assert.match(await frame.locator('#content').textContent(), /正解　あなたの解答/);
  assert.match(await frame.locator('.explanation').textContent(), /公式正答.*PDF p/s);
  await frame.getByRole('button',{name:'科目選択へ'}).tap();
  await begin(frame,'航空法規');
  assert.equal(await frame.locator('.explanation').count(),0);
  await frame.locator('#confirm-exam').tap();
  await frame.locator('#confirm-title').waitFor();
  assert.match(await frame.locator('#content').textContent(),/0問.*未解答 20問/s);
  assert.match(await frame.locator('#content').textContent(),/未解答は0点/);
  await frame.locator('#submit-exam').tap();
  await frame.locator('#result-title').waitFor();
  assert.equal(await frame.locator('.score strong').textContent(),'0');
  assert.match(await frame.locator('#content').textContent(),/不正解0問.*未解答20問/s);
  await frame.locator('#open-review').tap();
  const verified = await frame.locator('.explanation').filter({hasText:'根拠確認済み'}).count();
  await frame.locator('#review-filter').selectOption('verified');
  assert.ok(verified > 0);
  assert.equal(await frame.locator('.explanation').count(),verified);
  assert.match(await frame.locator('.explanation').first().textContent(),/獲得点0点.*公式正答.*新航空法規解説.*印刷 p\.\d+.*PDF p\.\d+/s);
  assert.equal(await frame.getByRole('button',{name:/青本を開く/}).count(),0);
  await frame.locator('#review-filter').selectOption('unanswered');
  assert.equal(await frame.locator('.explanation').count(),20);
  await frame.locator('#review-filter').selectOption('incorrect');
  assert.equal(await frame.locator('.explanation').count(),0);
});

test('No.12-8 imports a matching Blue Book locally and creates a page-specific open action', {timeout:35000},async t=>{
  const {page}=await environment(t,{realBank:true});
  const {createHash} = require('node:crypto');
  const pdf=Buffer.from('%PDF-1.4\n%%EOF');
  const fixture=structuredClone(require('../data/cbt/explanations.json'));
  fixture.books.find(book=>book.bookId==='BB11').sha256=createHash('sha256').update(pdf).digest('hex');
  await page.route('**/data/cbt/explanations.json',route=>route.fulfill({json:fixture}));
  await page.addInitScript(()=>{
    window.open=()=>({ location:{replace(url){ window.openedBlueBook=url; }}, close(){} });
  });
  await page.goto(examUrl);
  await authenticate(page);
  await page.getByText('青本PDFの端末内管理',{exact:true}).click();
  const pick=page.locator('#bluebook-pdf');
  await pick.setInputFiles({name:'different.pdf',mimeType:'application/pdf',buffer:Buffer.concat([pdf,Buffer.from('\n')])});
  await page.getByRole('status').filter({hasText:'版と一致しません'}).waitFor();
  await pick.setInputFiles({name:'same.pdf',mimeType:'application/pdf',buffer:pdf});
  await page.getByRole('status').filter({hasText:'この端末に保存しました'}).waitFor();
  await page.reload();
  await authenticate(page);
  await begin(page,'航空法規');
  await page.locator('#confirm-exam').click();
  await page.locator('#submit-exam').click();
  await page.locator('#open-review').click();
  await page.locator('#review-filter').selectOption('verified');
  const open=page.getByRole('button',{name:/青本を開く/}).first();
  const physical=Number((await open.textContent()).match(/p\.(\d+)$/)[1]);
  await open.click();
  await page.waitForFunction(page=>window.openedBlueBook?.endsWith('#page='+page),physical);
});

test('CBT installed assets work offline and advancing the wall clock finalizes an incomplete session once', {timeout:60000},async t=>{
  const {page,context}=await environment(t,{offline:true});
  await page.goto(menuUrl);
  await authenticate(page);
  await page.waitForFunction(()=>document.querySelector('#training-cache-status').dataset.ready==='true');
  await context.setOffline(true);
  const started=new Date('2026-12-14T03:00:00.000Z');
  await page.clock.setFixedTime(started);
  await page.goto(examUrl);
  await authenticate(page);
  await importFixture(page);
  await begin(page,'電気装備品');
  assert.equal(await page.locator('.numbers button').count(),25);
  assert.equal(await page.locator('#clock').textContent(),'80:00');
  await answer(page);
  const again=await context.newPage();
  await again.clock.setFixedTime(new Date(started.getTime()+4802000));
  await again.goto(examUrl);
  await authenticate(again);
  await again.locator('#result-title').waitFor();
  assert.equal(await again.locator('.score strong').textContent(),'4');
  assert.match(await again.locator('#content').textContent(),/未解答24問/);
  await again.reload();
  await authenticate(again);
  assert.equal(await again.locator('.score strong').textContent(),'4');
  await again.locator('#open-review').click();
  await again.locator('#review-title').waitFor();
  assert.equal(await again.locator('.explanation').count(),25);
  await again.locator('#finish-review').click();
  await again.locator('#subjects-title').waitFor();
  assert.match(await again.locator('.subjects .card').filter({hasText:'電気装備品'}).textContent(),/1回/);
});

test('aviation law starts at 40 minutes and submits at the deadline', {timeout:45000}, async t=>{
  const {page}=await environment(t);
  const started=new Date('2026-12-14T03:00:00.000Z');
  await page.clock.setFixedTime(started);
  await page.goto(examUrl);
  await authenticate(page);
  const law=page.locator('.subjects .card').filter({has:page.getByRole('heading',{name:'航空法規',exact:true})});
  assert.match(await law.textContent(),/20問\s*·\s*40分/);
  await importFixture(page);
  await law.getByRole('button',{name:'模擬試験を開始'}).click();
  assert.match(await page.locator('.terms').textContent(),/制限時間40分/);
  await page.locator('#start-exam').click();
  await page.locator('#question-title').waitFor();
  assert.equal(await page.locator('#clock').textContent(),'40:00');
  await answer(page);
  await page.clock.setFixedTime(new Date(started.getTime()+2399000));
  await page.reload();
  await authenticate(page);
  await page.locator('#question-title').waitFor();
  assert.equal(await page.locator('#clock').textContent(),'00:01');
  await page.clock.setFixedTime(new Date(started.getTime()+2400000));
  await page.locator('#result-title').waitFor();
  assert.equal(await page.locator('.score strong').textContent(),'5');
  assert.match(await page.locator('#content').textContent(),/未解答19問.*解答時間40分00秒/s);
});

test('CBT WebKit works by touch in iPad landscape and portrait', {skip:!process.env.MCDU_TEST_WEBKIT,timeout:50000},async t=>{
  const {page}=await environment(t,{safari:true});
  await page.goto(examUrl);
  await authenticate(page);
  await importFixture(page, officialFixture({ withImage:true, choicesCount:6 }));
  await begin(page,'タービン発動機');
  assert.equal(await page.locator('.choice').count(), 6);
  assert.match(await page.locator('.choice').last().textContent(), /（6）/);
  await page.getByRole('button', { name:'図表を拡大', exact:true }).tap();
  assert.equal(await page.locator('.figure.expanded').count(), 1);
  const choice=page.locator('.choice').first();
  await choice.tap();
  assert.equal(await choice.locator('input').isChecked(),true);
  await page.locator('#question-7').tap();
  await page.locator('#question-7[aria-current]').waitFor();
  for(const viewport of [{width:1024,height:768},{width:768,height:1024},{width:390,height:844}]){
    await page.setViewportSize(viewport);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    const rect=await page.locator('#question-7').boundingBox();
    assert.ok(rect.width>=44&&rect.height>=44);
  }
});

test('CBT public offline route starts with official past questions in every subject and grades the law exam', {timeout:60000}, async t=>{
  const {page,context}=await environment(t,{offline:true,realBank:true});
  await page.goto(menuUrl);
  await authenticate(page);
  await page.waitForFunction(()=>document.querySelector('#training-cache-status').dataset.ready==='true');
  await context.setOffline(true);
  await page.goto(examUrl);
  await authenticate(page);
  await page.locator('#subjects-title').waitFor();
  const starts=page.getByRole('button',{name:'模擬試験を開始'});
  assert.equal(await starts.count(),4);
  for (const control of await starts.all()) assert.equal(await control.isEnabled(),true);
  assert.match(await page.locator('.subjects .card').first().textContent(),/20問.*40分.*承認済み334問/s);
  await begin(page,'航空法規');
  const active = await page.evaluate(async () => {
    const {openExamStorage} = await import('./storage.mjs');
    const storage = await openExamStorage();
    return (await storage.read()).active;
  });
  assert.equal(active.questions.length,20);
  assert.equal(active.deadline-active.startedAt,2400000);
  const official = new Map(publicRelease.questions.map(q => [q.id,q]));
  for (const [index,q] of active.questions.entries()) {
    assert.deepEqual(q.officialKey,official.get(q.id).officialKey);
    await page.locator('#question-'+(index+1)).click();
    await page.locator('#question-'+(index+1)+'[aria-current]').waitFor();
    await answer(page,q.officialKey.acceptedChoiceIds[0]);
  }
  await page.locator('#confirm-exam').click();
  await page.locator('#submit-exam').click();
  assert.equal(await page.locator('.score strong').textContent(),'100');
  await page.locator('#open-review').click();
  await page.locator('#review-title').waitFor();
  const source = page.getByRole('link',{name:/国土交通省の公式解答PDF/}).first();
  assert.match(await source.getAttribute('href'),/^https:\/\/(?:web\.archive\.org\/web\/\d+id_\/https:\/\/)?www\.mlit\.go\.jp\/(?:common|koku\/content)\/.+#page=2$/);
});

test('CBT migration completes an old saved attempt offline and keeps it in history only', {timeout:50000}, async t=>{
  const {page,context}=await environment(t,{offline:true});
  await page.goto(menuUrl);
  await authenticate(page);
  await page.waitForFunction(()=>document.querySelector('#training-cache-status').dataset.ready==='true');
  const started = new Date('2026-12-14T03:00:00.000Z');
  await page.clock.setFixedTime(started);
  await context.setOffline(true);
  await page.goto(examUrl);
  await authenticate(page);
  await page.locator('#subjects-title').waitFor();
  const original = require('../data/examination/electrical-equipment.json').questions.find(q => q.figureId);
  const drawing = require('../data/examination/manifest.json').figures.find(fig => fig.id === original.figureId);
  await page.evaluate(async ({ original, drawing }) => {
    const { openExamStorage } = await import('./storage.mjs');
    const storage = await openExamStorage();
    const now = Date.now();
    const question = { ...original, references: [], figure: { ...drawing, src: '../../data/examination/' + drawing.path } };
    await storage.apply({type:'start', session:{id:'legacy-test', subject:original.subject, bankVersion:'6.0.0',
      startedAt:now, deadline:now+10000, questions:[question], answers:{}, flags:[],index:0}});
    storage.close();
  }, { original, drawing });
  await page.reload();
  await authenticate(page);
  await page.locator('#question-title').waitFor();
  const image = page.locator('.figure img');
  await image.evaluate(element => element.decode());
  await answer(page, original.correctChoiceId);
  await page.clock.setFixedTime(new Date(started.getTime()+10000));
  await page.locator('#result-title').waitFor();
  assert.match(await page.locator('#content').textContent(),/旧方式 6\.0\.0/);
  assert.equal(await page.locator('.score strong').textContent(),'100');
  await page.getByRole('button',{name:'終了・科目選択へ'}).click();
  const electrical = page.locator('.subjects .card').filter({hasText:'電気装備品'});
  assert.equal(await electrical.getByRole('button',{name:'模擬試験を開始'}).isDisabled(),true);
  await electrical.getByRole('button',{name:'復習'}).click();
  await page.getByRole('button',{name:'分野別',exact:true}).click();
  await page.getByText('該当する問題はありません。').waitFor();
  await page.getByRole('button',{name:'科目選択へ'}).click();
  await electrical.getByRole('button',{name:'成績'}).click();
  await page.getByRole('button',{name:/旧方式 6\.0\.0/}).waitFor();
});

test('CBT scores an explanation-pending bank offline and shows the official source in results and practice', {timeout:60000},async t=>{
  const {page,context}=await environment(t,{offline:true});
  const fixture=officialFixture();
  delete fixture.evidence;
  fixture.sources=fixture.sources.filter(source=>source.kind!=='BLUEBOOK');
  for (const q of fixture.questions) {
    q.validation.explanationVerified=false;
    q.validation.evidenceVerified=false;
    q.explanation.summary='TEST UNVERIFIED TEXT';
    q.choiceExplanations={a:'TEST LEGACY DRAFT'};
  }
  await page.goto(menuUrl);
  await authenticate(page);
  await page.waitForFunction(()=>document.querySelector('#training-cache-status').dataset.ready==='true');
  await context.setOffline(true);
  const started=new Date('2026-12-14T03:00:00.000Z');
  await page.clock.setFixedTime(started);
  await page.goto(examUrl);
  await authenticate(page);
  await importFixture(page,fixture);
  const airframe=page.locator('.subjects .card').filter({hasText:'機体'});
  assert.match(await airframe.textContent(),/青本で解説を照合0問/);
  await begin(page,'機体');
  await answer(page);
  await page.clock.setFixedTime(new Date(started.getTime()+4800000));
  await page.locator('#result-title').waitFor();
  assert.equal(await page.locator('.score strong').textContent(),'4');
  await page.locator('#open-review').click();
  await page.locator('#review-title').waitFor();
  const details=page.locator('.explanation').first();
  assert.match(await details.textContent(),/公式正答（1） TEST-CHOICE 0/);
  assert.match(await details.textContent(),/青本で解説を未確認/);
  assert.match(await details.textContent(),/採点出典TEST-answer.pdf.*M3列 問/);
  assert.doesNotMatch(await details.textContent(),/TEST UNVERIFIED TEXT|TEST LEGACY DRAFT|TEST BOOK/);
  await page.locator('#finish-review').click();
  await airframe.getByRole('button',{name:'復習',exact:true}).click();
  await page.getByRole('button',{name:'分野別',exact:true}).click();
  await page.getByRole('button',{name:'公式正答を表示',exact:true}).click();
  await page.getByText('出典不明 · 青本で解説を未確認',{exact:true}).waitFor();
  assert.match(await page.locator('.explanation').textContent(),/公式正答.*採点出典/s);
});

test('CBT four corrected originals retain the PDF notation in mobile practice and review', {timeout:45000}, async t => {
  const {page} = await environment(t,{realBank:true,deviceName:'iPhone 13 Mini'});
  await page.goto(examUrl);
  await authenticate(page);
  for (const [subject,period,label,pattern] of [
    ['タービン発動機','2017-07','平成29年7月 問14',/入力歯車の歯数 ＋ 固定歯車の歯数/],
    ['電気装備品','2019-03','平成31年3月 問9',/1.8×10⁻⁸.*10⁻⁴/s],
    ['電気装備品','2021-11','令和3年11月 問9',/1.8 x 10⁻⁸.*10⁻⁴/s],
    ['機体','2020-07','令和2年7月 問15',/欠陥を検出ができる。/]
  ]) {
    const card = page.locator('.subjects .card').filter({has:page.getByRole('heading',{name:subject,exact:true})});
    await card.getByRole('button',{name:'過去問を解く'}).tap();
    await page.getByLabel('試験期',{exact:true}).selectOption(period);
    await page.getByLabel('問題番号').selectOption({label});
    assert.match(await page.locator('#content').textContent(),pattern);
    if (period==='2017-07') {
      assert.equal(await page.locator('.practice-choices .fraction').count(),4);
      const [top,bottom] = await page.locator('.fraction').first().locator('span').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().top));
      assert.ok(top < bottom);
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.locator('.practice-choices button').first().tap();
    assert.match(await page.locator('.explanation').textContent(),pattern);
    await page.getByRole('button',{name:'科目選択へ'}).tap();
  }
});
