import { eligible, importBank, loadBank, snapshotQuestion, subjects } from './question-bank.mjs';
import { makeExam, missing, remainingSeconds, summarize, targetScore } from './exam-engine.mjs';
import { openExamStorage } from './storage.mjs';

const moduleId = 'cbt-examination';
const channel = 'b737-training-module';
const main = document.getElementById('content');
const notice = document.getElementById('notice');
const nav = document.getElementById('training-menu');
const clock = document.getElementById('clock');
const countdown = document.getElementById('countdown');
const standalone = window.parent === window;
const bySubject = id => subjects.find(subject => subject.id === id);
const dateTime = new Intl.DateTimeFormat('ja-JP',{ dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tokyo' });
const duration = seconds => `${Math.floor(seconds / 60)}分${String(seconds % 60).padStart(2,'0')}秒`;
const percent = (correct, total) => `${Math.round(100 * correct / total)}%`;
const points = score => score === null ? '—' : `${Number(score.toFixed(1))}点`;
let storage, data, baseBank, bank;
let setup = null, practice = null, statsSubject = null;
let updates = Promise.resolve();
let broadcast;

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function button(label, action, { className = '', disabled = false, id = '' } = {}) {
  const node = element('button', label, className);
  node.type = 'button'; node.disabled = disabled;
  if (id) node.id = id;
  node.addEventListener('click', action);
  return node;
}

function actionRow(...controls) {
  const row = element('div', undefined, 'actions');
  row.append(...controls);
  return row;
}

function title(eyebrow, text, intro) {
  const node = element('header', undefined, 'screen-title');
  const heading = element('h1', text);
  heading.tabIndex = -1;
  node.append(element('p', eyebrow, 'eyebrow'), heading);
  if (intro) node.append(element('p', intro, 'intro'));
  return node;
}

function terms(rows) {
  const list = element('dl', undefined, 'terms');
  for (const [label, value] of rows) {
    const row = element('div');
    row.append(element('dt', label),element('dd', value));
    list.append(row);
  }
  return list;
}

function warn(message) {
  notice.textContent = message;
  notice.hidden = !message;
}

function relay(type) {
  if (!standalone) window.parent.postMessage({ channel, id: moduleId, type }, location.origin);
}

function refreshBank(next) {
  if (data && data.privateRevision === next.privateRevision) return;
  bank = baseBank;
  if (next.privateBank) {
    try { bank = importBank(baseBank, next.privateBank); }
    catch (error) { warn('端末内の取込バンクを利用できません。' + error.message); }
  }
}

function apply(command, { focus, quiet = false } = {}) {
  updates = updates.then(async () => {
    const next = await storage.apply(command);
    refreshBank(next);
    data = next;
    if (!quiet) broadcast?.postMessage('changed');
    render();
    if (focus) (document.getElementById(focus) ?? main.querySelector('h1'))?.focus();
  }).catch(error => warn('操作を保存できませんでした。' + error.message));
  return updates;
}

function refresh() {
  updates = updates.then(async () => {
    if (!storage) return;
    let next = await storage.read();
    if (next.active && remainingSeconds(next.active, Date.now()) === 0) {
      next = await storage.apply({ type: 'tick' });
      broadcast?.postMessage('changed');
    }
    refreshBank(next);
    data = next;
    render();
  }).catch(error => warn('保存状態の確認に失敗しました。' + error.message));
}

function listFor(subject, settings = bank) {
  return settings.questions.filter(q => q.subject === subject.id);
}

function subjectSelection() {
  const header = title('一等航空整備士（飛行機）', '科目選択', '4科目の模擬試験と復習を利用できます。問題数と制限時間はこの教材の設定です。');
  const grid = element('div', undefined, 'subjects');
  for (const subject of subjects) {
    const history = data.history.filter(result => result.subject === subject.id);
    const summary = summarize(history);
    const questions = listFor(subject);
    const ready = questions.filter(q => eligible(q, bank)).length;
    const card = element('section', undefined, 'card');
    card.append(element('h2', subject.name), element('p', `${subject.count}問　·　${subject.seconds / 60}分`, 'subject-format'),
      terms([['問題バンク', `${questions.length}問（出題可能 ${ready}問）`], ['受験回数', history.length ? `${history.length}回` : '未受験'],
        ['前回', points(summary.last)], ['最高', points(summary.best)], ['直近5回平均', points(summary.five)]]),
      actionRow(button('模擬試験を開始', () => { setup = subject; render(); main.querySelector('h1').focus(); }, { className: 'primary', disabled: ready < subject.count }),
        button('復習', () => { practice = { subject, mode: 'incorrect', topic: '', index: 0, show: false }; render(); main.querySelector('h1').focus(); }),
        button('成績', () => { statsSubject = subject; render(); main.querySelector('h1').focus(); })));
    if (ready < subject.count) card.append(element('p', `受験には承認済み問題が${subject.count}問必要です。`, 'muted'));
    grid.append(card);
  }
  const info = element('details', undefined, 'card private');
  const picker = element('input');
  picker.type = 'file'; picker.accept = '.json,application/json'; picker.id = 'private-bank';
  const label = element('label', '問題バンクJSONを選択'); label.htmlFor = picker.id;
  picker.addEventListener('change', async () => {
    const file = picker.files[0];
    if (!file) return;
    try {
      if (file.size > 16 * 1024 * 1024) throw new Error('16 MB以下のJSONを指定してください。');
      const bundle = JSON.parse(await file.text());
      importBank(baseBank, bundle);
      await apply({ type: 'import', bundle });
      if (data.privateBank?.version === bundle.version) warn('問題バンクをこの端末に保存しました。');
    } catch (error) { warn(error.message); }
  });
  info.append(element('summary', '問題バンクの管理'), element('p', `使用中の問題バンク ${bank.version}`),
    element('p', '確認・承認済みの問題JSONを端末に取り込めます。新しい取込は前回の取込バンクを置き換えます。成績と提出後の解説は受験時の状態で保存されます。', 'muted'), label, picker);
  if (data.privateBank) info.append(button('取込バンクを外す', () => apply({ type: 'import', bundle: null })));
  return [header, grid, info];
}

function setupScreen(subject) {
  const card = element('section', undefined, 'card narrow');
  card.append(terms([['出題数', `${subject.count}問`], ['制限時間', `${subject.seconds / 60}分`], ['学習目標', `${targetScore}点`], ['問題バンク', bank.version]]));
  if (subject.id === 'aviation-law') card.append(element('p', '国土交通省の現行案内では法規は40分です。この模擬試験では60分で練習します。', 'muted'));
  const rules = element('ul', undefined, 'rules');
  for (const rule of ['開始後は締切まで時間が進みます。画面を閉じたり、端末がスリープしたりしている間も時間に含まれます。',
    '試験中は番号で移動し、見直しを登録できます。締切までは回答を変更できます。',
    '時間内は全問解答後に提出できます。時間切れの場合は未解答を含めて提出されます。']) rules.append(element('li', rule));
  card.append(rules, actionRow(button('科目選択へ', () => { setup = null; render(); }), button('試験を開始する', () => {
    try {
      const previous = summarize(data.history.filter(item => item.subject === subject.id)).recent[0];
      const session = makeExam(bank, subject, previous, Date.now(), crypto.randomUUID());
      setup = null;
      apply({ type: 'start', session }, { focus: 'question-title' });
    } catch (error) { warn(error.message); }
  }, { className: 'primary', id: 'start-exam' })));
  return [title('試験前の確認', subject.name), card];
}

function figure(question) {
  if (!question.figure) return null;
  const node = element('figure', undefined, 'figure');
  const img = element('img'); img.src = question.figure.src; img.alt = question.figure.alt;
  node.append(img);
  return node;
}

function examScreen(session) {
  const subject = bySubject(session.subject);
  const q = session.questions[session.index];
  const aside = element('aside', undefined, 'card navigator');
  const completed = session.questions.length - missing(session).length;
  aside.append(element('h2', '問題一覧'), element('p', `解答済み ${completed} / ${session.questions.length}`, 'muted'));
  const numbers = element('nav', undefined, 'numbers'); numbers.setAttribute('aria-label','問題番号');
  session.questions.forEach((item, i) => {
    const answered = Object.hasOwn(session.answers, item.questionId);
    const flagged = session.flags.includes(item.questionId);
    const node = button(`${i + 1}${flagged ? ' ⚑' : ''}`, () => commit({ type:'jump', index:i }, 'question-title'), { className: answered ? 'answered' : '' });
    node.id = `question-${i + 1}`;
    node.setAttribute('aria-label', `${i + 1}番 ${answered ? '解答済み' : '未解答'}${flagged ? ' 見直し登録済み' : ''}`);
    if (i === session.index) node.setAttribute('aria-current', 'step');
    numbers.append(node);
  });
  aside.append(numbers, element('p', '塗りつぶし＝解答済み　⚑＝見直し', 'muted'));
  const card = element('article', undefined, 'card question');
  const heading = element('h2', q.prompt); heading.id = 'question-title'; heading.tabIndex = -1;
  card.append(element('p', `第${session.index + 1}問 / ${session.questions.length}`, 'eyebrow'), heading);
  const drawing = figure(q);
  if (drawing) card.append(drawing);
  const fieldset = element('fieldset', undefined, 'choices');
  fieldset.append(element('legend','解答を一つ選択'));
  q.choices.forEach((choice, i) => {
    const label = element('label',undefined,'choice');
    const control = element('input'); control.type = 'radio'; control.name = 'choice'; control.value = choice.id;
    control.id = `choice-${i + 1}`; control.checked = session.answers[q.questionId] === choice.id;
    control.addEventListener('change', () => commit({ type:'answer', questionId:q.questionId, choiceId:choice.id }, control.id));
    label.append(control, element('span', `${i + 1}. ${choice.text}`));
    fieldset.append(label);
  });
  const flagged = session.flags.includes(q.questionId);
  const flag = button(flagged ? '⚑ 見直し登録済み' : '⚐ 見直しに登録', () => commit({ type:'flag', questionId:q.questionId }, 'flag'), {id:'flag'});
  flag.setAttribute('aria-pressed', String(flagged));
  function commit(command, focus) { apply({ ...command, id:session.id }, { focus }); }
  card.append(fieldset, flag, actionRow(button('‹ 前の問題', () => commit({ type:'jump', index:session.index - 1 }, 'question-title'), {disabled:session.index === 0}),
    button('次の問題 ›', () => commit({ type:'jump', index:session.index + 1 }, 'question-title'), {disabled:session.index === session.questions.length - 1}),
    button('解答を確認・提出', () => commit({ type:'confirm' }, 'confirm-title'), {className:'primary', id:'confirm-exam'})));
  const layout = element('div', undefined, 'exam-layout'); layout.append(card, aside);
  return [title('模擬試験', subject.name), layout];
}

function confirmation(session) {
  const unanswered = missing(session);
  const header = title(bySubject(session.subject).name, '解答確認', unanswered.length ? '時間内に提出するには、すべての問題に解答してください。' : '全問に解答しました。提出すると採点が始まり、以後の解答変更はできません。');
  header.querySelector('h1').id = 'confirm-title';
  const card = element('section', undefined, 'card narrow');
  const flagged = session.questions.flatMap((q,i) => session.flags.includes(q.questionId) ? [i] : []);
  for (const [label,indexes] of [['未解答',unanswered], ['見直し登録',flagged]]) {
    card.append(element('h2', `${label} ${indexes.length}問`));
    const row = element('div', undefined, 'actions');
    for (const i of indexes) row.append(button(`${i + 1}番`, () => apply({type:'jump', id:session.id, index:i}, {focus:'question-title'})));
    card.append(row);
  }
  card.append(actionRow(button('試験に戻る', () => apply({type:'jump', id:session.id, index:session.index}, {focus:'question-title'})),
    button('提出して採点', () => apply({ type:'submit', id:session.id }, {focus:'result-title'}), {className:'primary', disabled:unanswered.length>0, id:'submit-exam'})));
  return [header, card];
}

function resultScreen(result) {
  const h = title(bySubject(result.subject).name,'採点結果', result.timedOut ? '制限時間に達したため自動提出されました。' : '模擬試験を提出しました。');
  h.querySelector('h1').id = 'result-title';
  const card = element('section', undefined, 'card result');
  const score = element('div', undefined, 'score');
  score.append(element('strong', String(result.score)), element('span',' / 100点'));
  card.append(score, element('p', `学習目標 ${result.targetScore}点 · ${result.score >= result.targetScore ? '到達' : '未到達'}`, 'target'),
    terms([['正解', `${result.correct}問`], ['不正解',`${result.incorrect}問`], ['未解答',`${result.unanswered}問`],
      ['正答率',percent(result.correct,result.questions.length)], ['解答時間',duration(result.elapsedSeconds)], ['終了日時',dateTime.format(result.endedAt)], ['問題バンク',result.bankVersion]]));
  const table = element('section', undefined, 'card'); table.append(element('h2','分野別正答率'));
  for (const topic of result.topics) table.append(rate(topic.name,topic.correct,topic.count));
  return [h, card, table, actionRow(button('全問題の解答・解説', () => apply({type:'review',resultId:result.id}, {focus:'review-title'}), {className:'primary', id:'open-review'}),
    button('終了・科目選択へ', () => apply({type:'subjects'}, {focus:'subjects-title'})))];
}

function rate(label, correct, count) {
  const row = element('div', undefined, 'rate');
  const bar = element('progress'); bar.max = count; bar.value = correct; bar.setAttribute('aria-label', label);
  row.append(element('span',label), bar, element('strong',`${correct}/${count} · ${percent(correct,count)}`));
  return row;
}

function explanation(q, answer, number) {
  const card = element('article', undefined, 'card explanation');
  const choice = id => q.choices.find(item => item.id === id)?.text ?? '未解答';
  if (number) card.append(element('p', `第${number}問　${answer === undefined ? '未解答' : answer === q.correctChoiceId ? '正解' : '不正解'}`, 'eyebrow'));
  card.append(element('h2',q.prompt), element('p', `分野　${q.topic} / ${q.subtopic}`, 'muted'));
  const drawing = figure(q);
  if (drawing) card.append(drawing);
  card.append(terms([...(number ? [['あなたの解答', choice(answer)]] : []), ['正答', choice(q.correctChoiceId)]]), element('p',q.explanation,'explain-text'));
  const answers = element('ol',undefined,'choice-notes');
  for (const c of q.choices) {
    const row = element('li'); row.dataset.correct = String(c.id === q.correctChoiceId);
    row.append(element('strong',`${c.id === q.correctChoiceId ? '正答 · ' : ''}${c.text}`),element('p',q.choiceExplanations[c.id]));
    answers.append(row);
  }
  card.append(answers);
  if (q.calculation) card.append(element('h3','計算過程'),terms([
    ['与えられた値',q.calculation.given],['求める値',q.calculation.required],['式',q.calculation.formula],['単位換算',q.calculation.conversion],
    ['代入',q.calculation.substitution],['途中計算',q.calculation.intermediate],['答え',q.calculation.answer]]));
  card.append(element('h3','出典'));
  const refs = element('ul', undefined, 'refs');
  for (const ref of q.references) {
    const row = element('li'); const caption = `${ref.title} · ${ref.locator}`;
    if (ref.url) { const link = element('a',caption); link.href=ref.url; link.target='_blank'; link.rel='noopener noreferrer'; row.append(link); }
    else row.textContent = caption;
    refs.append(row);
  }
  card.append(refs);
  return card;
}

function review(result) {
  const header = title(bySubject(result.subject).name, '解答・解説'); header.querySelector('h1').id='review-title';
  return [header, ...result.questions.map((q,i) => explanation(q,result.answers[q.questionId],i+1)),
    actionRow(button('採点結果に戻る', () => apply({type:'result',resultId:result.id}, {focus:'result-title'})),
      button('終了・科目選択へ', () => apply({type:'subjects'}, {focus:'subjects-title'}), {className:'primary', id:'finish-review'}))];
}

function statistics(subject) {
  const summary = summarize(data.history.filter(result => result.subject === subject.id));
  const header = title(subject.name, '学習成績');
  const card = element('section', undefined, 'card');
  card.append(terms([['総受験回数', `${summary.recent.length}回`], ['総解答数', `${summary.answered}問`], ['正答数',`${summary.correct}問`],
    ['不正解数',`${summary.incorrect}問`], ['平均点',points(summary.average)], ['最高点',points(summary.best)], ['平均解答時間',summary.elapsed === null ? '—' : duration(Math.round(summary.elapsed))]]));
  if (!summary.recent.length) card.append(element('p','未受験','muted'));
  else {
    card.append(element('h2','得点推移'));
    for (const record of summary.recent.slice(0,10).reverse()) card.append(rate(dateTime.format(record.endedAt),record.score,100));
    card.append(element('h2','分野別正答率'),element('p','受験済みの分野を正答率の低い順に表示します。','muted'));
    for (const [topic, item] of [...summary.topics].sort((a,b)=>a[1].correct/a[1].served-b[1].correct/b[1].served)) card.append(rate(topic,item.correct,item.served));
    const details = element('details'); details.append(element('summary','問題別正答率'));
    for (const [id, item] of summary.questions) details.append(rate(id,item.correct,item.served));
    card.append(details, element('h2','受験履歴'));
    for (const record of summary.recent) card.append(button(`${dateTime.format(record.endedAt)} · ${record.score}点`, () => {
      statsSubject = null; apply({type:'result',resultId:record.id},{focus:'result-title'});
    }));
  }
  return [header, card, actionRow(button('科目選択へ', () => { statsSubject=null; render(); document.getElementById('subjects-title').focus(); }))];
}

function practiceScreen(options) {
  const header = title(options.subject.name,'復習');
  const history = summarize(data.history.filter(item=>item.subject===options.subject.id));
  const current = listFor(options.subject).filter(q=>eligible(q,bank)).map(q=>snapshotQuestion(q,bank));
  const collection = new Map(current.map(q=>[q.questionId,q]));
  for (const result of history.recent) for (const q of result.questions) if (!collection.has(q.questionId)) collection.set(q.questionId,q);
  const categories = [['incorrect','不正解のみ'],['new','未出題'],['topic','分野別'],['flagged','見直し登録']];
  const matches = [...collection.values()].filter(q => {
    const record = history.questions.get(q.questionId);
    return options.mode==='incorrect' ? record?.incorrect>0 : options.mode==='new' ? !record :
      options.mode==='flagged' ? record?.flagged : !options.topic || options.topic===q.topic;
  });
  const card = element('section', undefined, 'card');
  const controls = element('div',undefined,'actions');
  for (const [value,label] of categories) {
    const node = button(label, () => { Object.assign(options,{mode:value,index:0,show:false}); render(); });
    node.setAttribute('aria-pressed',String(options.mode===value)); controls.append(node);
  }
  card.append(controls);
  if (options.mode==='topic') {
    const label=element('label','分野 '), picker=element('select'); picker.append(new Option('すべて',''));
    for (const topic of new Set([...collection.values()].map(q=>q.topic))) picker.add(new Option(topic,topic));
    picker.value=options.topic;
    picker.addEventListener('change',()=>{ Object.assign(options,{topic:picker.value,index:0,show:false}); render(); });
    label.append(picker); card.append(label);
  }
  card.append(element('p',`${matches.length}問`, 'muted'));
  const q = matches[options.index];
  if (q) {
    card.append(element('p',`${options.index+1} / ${matches.length}`,'eyebrow'),element('h2',q.prompt));
    if (!options.show) {
      const drawing=figure(q);if (drawing) card.append(drawing);
      const list=element('ol');q.choices.forEach(c=>list.append(element('li',c.text)));card.append(list);
    }
    const step = delta => { options.index+=delta; options.show=false; render(); };
    card.append(actionRow(button('‹ 前',()=>step(-1),{disabled:options.index<=0}),
      button('解説を表示',()=>{options.show=true;render();},{className:'primary',disabled:options.show}),
      button('次 ›',()=>step(1),{disabled:options.index>=matches.length-1})));
  } else card.append(element('p','該当する問題はありません。','muted'));
  return [header,card,...(q&&options.show?[explanation(q)]:[]),actionRow(button('科目選択へ',()=>{practice=null;render();document.getElementById('subjects-title').focus();}))];
}

function updateClock() {
  countdown.hidden = !data?.active;
  if (!data?.active) return;
  const seconds = remainingSeconds(data.active,Date.now());
  clock.textContent = `${String(Math.floor(seconds / 60)).padStart(2,'0')}:${String(seconds % 60).padStart(2,'0')}`;
  clock.dateTime = `PT${seconds}S`;
  countdown.classList.toggle('urgent',seconds<=60);
  if (seconds===0 && !updateClock.pending) {
    updateClock.pending=true;
    apply({type:'tick'},{focus:'result-title'}).finally(()=>{ updateClock.pending=false; });
  }
}

function render() {
  let nodes;
  const active = data.active;
  if (active) {
    setup=null; practice=null; statsSubject=null;
    nodes = data.screen.name==='confirm' ? confirmation(active) : examScreen(active);
  } else if (setup) nodes = setupScreen(setup);
  else if (practice) nodes = practiceScreen(practice);
  else if (statsSubject) nodes = statistics(statsSubject);
  else {
    const result=data.history.find(item=>item.id===data.screen.resultId);
    nodes = data.screen.name==='review' && result ? review(result) : data.screen.name==='result' && result ? resultScreen(result) : subjectSelection();
    if (!result || data.screen.name==='subjects') nodes[0].querySelector('h1').id='subjects-title';
  }
  main.replaceChildren(...nodes);
  main.setAttribute('aria-busy','false');
  updateClock();
}

nav.addEventListener('click', () => {
  if (standalone) { location.href='../../?training=menu'; return; }
  relay('request-menu');
});
window.addEventListener('message', event => {
  if (event.source===parent && event.origin===location.origin && event.data?.channel===channel &&
      event.data.id===moduleId && event.data.type==='activate') refresh();
});
window.addEventListener('pageshow',refresh);
document.addEventListener('visibilitychange',()=>{ if (!document.hidden) refresh(); });

try {
  [baseBank, storage] = await Promise.all([loadBank(), openExamStorage()]);
  if ('BroadcastChannel' in window) {
    broadcast = new BroadcastChannel('b737-training-cbt');
    broadcast.onmessage = refresh;
  }
  if (standalone && 'serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(()=>{});
  data = await storage.apply({type:'tick'});
  bank = baseBank;
  if (data.privateBank) {
    try { bank = importBank(baseBank,data.privateBank); }
    catch (error) { warn('端末内の取込バンクを利用できません。'+error.message); }
  }
  render();
  setInterval(updateClock, 250);
  relay('ready');
} catch (error) {
  main.replaceChildren(title('CBT EXAMINATION','学科試験を読み込めませんでした'),element('p',error.message),button('再読み込み',()=>location.reload()));
  main.setAttribute('aria-busy','false');
  relay('failed');
}
