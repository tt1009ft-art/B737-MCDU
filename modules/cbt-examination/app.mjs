import { acceptedChoiceIds, distinctQuestions, importBank, loadBank, subjects } from './question-bank.mjs';
import { answerResult, makeExam, missing, remainingSeconds, summarize, targetScore } from './exam-engine.mjs';
import { verifyBlueBook } from './explanations.mjs';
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
let booksOnDevice = new Set(), reviewSelection = {};
let updates = Promise.resolve();
let broadcast;

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}

// Keep the plain-text fraction in the bank for hashing, copying and narration.
function formatChoice(node) {
  const match = /^([^()\n]*)\(([^()\n]+)\)／\(([^()\n]+)\)$/u.exec(node.textContent);
  if (!match) return node;
  const [, prefix, numerator, denominator] = match;
  const fraction = element('span', undefined, 'fraction');
  fraction.setAttribute('role', 'math');
  fraction.setAttribute('aria-label', denominator + ' 分の ' + numerator);
  fraction.append(element('span', numerator), element('span', denominator));
  node.replaceChildren(prefix, fraction);
  return node;
}

function button(label, action, { className = '', disabled = false, id = '' } = {}) {
  const node = element('button', label, className);
  node.type = 'button'; node.disabled = disabled;
  if (id) node.id = id;
  node.addEventListener('click', action);
  return node;
}

function sourceLink(label, address, pdfPage) {
  if (typeof label !== 'string' || typeof address !== 'string') return null;
  let url;
  try { url = new URL(address); } catch (_) { return null; }
  if (url.protocol !== 'https:') return null;
  if (pdfPage && url.pathname.endsWith('.pdf')) {
    url.hash = 'page=' + pdfPage;
    if (url.hostname === 'web.archive.org') label += '（保存版）';
  } else if (pdfPage) {
    label = '国土交通省の試験資料一覧';
  }
  const link = element('a', label);
  link.href = url.href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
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
    row.append(element('dt', label),formatChoice(element('dd', value)));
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

async function refreshBank(next) {
  if (data && data.privateRevision === next.privateRevision) return;
  bank = baseBank;
  if (next.privateBank?.schemaVersion === 2) {
    try { bank = await importBank(baseBank, next.privateBank); }
    catch (error) { warn('端末内の取込バンクを利用できません。' + error.message); }
  }
}

function apply(command, { focus, quiet = false } = {}) {
  updates = updates.then(async () => {
    const next = await storage.apply(command);
    await refreshBank(next);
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
    await refreshBank(next);
    data = next;
    render();
  }).catch(error => warn('保存状態の確認に失敗しました。' + error.message));
}

function listFor(subject, settings = bank) {
  return settings.questions.filter(q => q.subject === subject.id);
}

async function openBlueBook(ref) {
  const tab = window.open('about:blank', '_blank');
  if (!tab) { warn('青本を開くには、新しいタブの表示を許可してください。'); return; }
  tab.opener = null;
  try {
    const file = await storage.readBook(ref.bookId);
    const books = baseBank.explanations.books;
    const book = file && await verifyBlueBook(file, books);
    if (book?.bookId !== ref.bookId || !Number.isInteger(ref.pdfPage) || ref.pdfPage < 1 || ref.pdfPage > book.pdfPages) {
      throw new Error('書籍の版またはPDFページが一致しません。');
    }
    const url = URL.createObjectURL(new Blob([file], { type: 'application/pdf' }));
    tab.location.replace(url + '#page=' + ref.pdfPage);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (error) {
    tab.close();
    warn('青本を開けませんでした。' + error.message);
  }
}

function blueBookManagement() {
  const books = baseBank.explanations?.books;
  if (!books?.size) return null;
  const details = element('details', undefined, 'card private');
  const label = element('label', '青本PDFを選択');
  const picker = element('input'); picker.id = 'bluebook-pdf'; picker.type = 'file'; picker.accept = 'application/pdf,.pdf';
  label.htmlFor = picker.id;
  picker.addEventListener('change', async () => {
    const file = picker.files[0];
    if (!file) return;
    picker.disabled = true;
    try {
      const book = await verifyBlueBook(file, books);
      await storage.saveBook(book.bookId, file);
      booksOnDevice.add(book.bookId);
      render();
      document.getElementById('bluebook-pdf').closest('details').open = true;
      warn(`「${book.title}」をこの端末に保存しました。`);
    } catch (error) { warn(error.message); }
    finally { picker.value = ''; picker.disabled = false; }
  });
  details.append(element('summary', '青本PDFの端末内管理'),
    element('p', '台帳と同じ版のPDFを取り込むと、解説の参照ページを開けます。PDFはこの端末に保存します。', 'muted'),
    label, picker);
  for (const id of booksOnDevice) {
    const book = books.get(id);
    if (!book) continue;
    details.append(actionRow(element('span', book.title), button('端末から外す', async () => {
      try {
        await storage.removeBook(id);
        booksOnDevice.delete(id);
        render();
        document.getElementById('bluebook-pdf').closest('details').open = true;
      } catch (error) { warn(error.message); }
    })));
  }
  return details;
}

function subjectSelection() {
  const header = title('一等航空整備士（飛行機）', '科目選択', '原本と公式正答を照合した問題を出題します。青本で確認できた解説は採点後に表示します。');
  const grid = element('div', undefined, 'subjects');
  for (const subject of subjects) {
    const history = data.history.filter(result => result.subject === subject.id);
    const summary = summarize(history.filter(result => result.format === 'CBT-610'));
    const questions = listFor(subject);
    const ready = distinctQuestions(questions).length;
    const candidates = baseBank.candidateCounts[subject.id] ?? 0;
    const published = baseBank.questions.filter(q => q.subject === subject.id).length;
    const archive = baseBank.historicalQuestions.filter(q => q.subject === subject.id);
    const historyOnly = archive.length;
    const conflict = questions.filter(q => q.explanation?.status === 'SOURCE_CONFLICT').length;
    const explained = questions.filter(q => q.explanation && !['PARTIAL', 'SOURCE_CONFLICT'].includes(q.explanation.status)).length;
    const partial = questions.filter(q => q.explanation?.status === 'PARTIAL').length;
    const card = element('section', undefined, 'card');
    card.append(element('h2', subject.name), element('p', `${subject.count}問　·　${subject.seconds / 60}分`, 'subject-format'),
      terms([['収録候補', `${candidates}問`], ['公開過去問', `${published + historyOnly}問`],
        ['保留（公開資料）', `${Math.max(0, candidates - published - historyOnly)}問`],
        ...(historyOnly ? [['復習専用（出題当時の法規）', `${historyOnly}問`]] : []),
        ['承認済み', `${questions.length}問（重複除外後 ${ready}問）`], ['青本で解説を照合', `${explained}問`],
        ...(partial ? [['解説を部分確認', `${partial}問`]] : []),
        ...(conflict ? [['解説に資料間の相違あり', `${conflict}問`]] : []),
        ['受験回数', history.length ? `${history.length}回` : '未受験'],
        ['前回', points(summary.last)], ['最高', points(summary.best)], ['直近5回平均', points(summary.five)]]),
      actionRow(button('模擬試験を開始', () => { setup = subject; render(); main.querySelector('h1').focus(); }, { className: 'primary', disabled: ready < subject.count }),
        ...(published + historyOnly ? [button('過去問を解く', () => {
          practice = { subject, mode: 'past', topic: '', index: 0, show: false };
          render(); main.querySelector('h1').focus();
        })] : []),
        button('復習', () => { practice = { subject, mode: 'incorrect', topic: '', index: 0, show: false }; render(); main.querySelector('h1').focus(); }),
        button('成績', () => { statsSubject = subject; render(); main.querySelector('h1').focus(); })));
    if (ready < subject.count) card.append(element('p', `準備中 · 開始に必要 ${subject.count}問 / 利用可能 ${ready}問`, 'muted'));
    grid.append(card);
  }
  const info = element('details', undefined, 'card private');
  const picker = element('input');
  picker.type = 'file'; picker.accept = '.json,application/json'; picker.id = 'private-bank';
  const label = element('label', '問題バンクJSONを選択'); label.htmlFor = picker.id;
  picker.addEventListener('change', async () => {
    const file = picker.files[0];
    if (!file) return;
    const revision = data.privateRevision ?? 0;
    try {
      if (file.size > 16 * 1024 * 1024) throw new Error('16 MB以下のJSONを指定してください。');
      const bundle = JSON.parse(await file.text());
      await importBank(baseBank, bundle);
      await apply({ type: 'import', bundle, revision });
      if (data.privateRevision === revision + 1 && data.privateBank?.version === bundle.version) warn('承認済み問題バンクをこの端末に保存しました。');
    } catch (error) { warn(error.message); }
  });
  info.append(element('summary', '問題バンクの管理'), element('p', `使用中の問題バンク ${bank.version}`),
    element('p', '照合済みのCBT-610問題バンクJSONを端末に読み込めます。科目を追加するときは、使用する全科目を含む新しいバンクを指定してください。受験当時の出題内容と成績は履歴に残ります。', 'muted'), label, picker);
  if (data.privateBank) info.append(button('取込バンクを外す', () => apply({ type: 'import', bundle: null, revision: data.privateRevision })));
  if (data.privateBank && data.privateBank.schemaVersion !== 2) {
    info.append(element('p', '旧取込バンクは端末に保持しています。新しい受験と復習にはCBT-610方式のバンクが必要です。', 'muted'));
  }
  const attribution = element('p', '出典：国土交通省「航空従事者学科試験問題・解答」。原本をもとに本教材向けに転記し、表示・採点用に加工しています。 ', 'muted');
  attribution.append(sourceLink('国土交通省の利用条件', 'https://www.mlit.go.jp/link.html'));
  return [header, grid, attribution, info, blueBookManagement()].filter(Boolean);
}

function setupScreen(subject) {
  const card = element('section', undefined, 'card narrow');
  card.append(terms([['出題数', `${subject.count}問`], ['制限時間', `${subject.seconds / 60}分`], ['学習目標', `${targetScore}点`], ['問題バンク', bank.version]]));
  const rules = element('ul', undefined, 'rules');
  for (const rule of ['開始後は締切まで時間が進みます。画面を閉じたり、端末がスリープしたりしている間も時間に含まれます。',
    '試験中は番号で移動し、見直しを登録できます。締切までは回答を変更できます。',
    '未解答があっても提出できます。未解答は0点です。時間切れの場合は自動で提出されます。']) rules.append(element('li', rule));
  card.append(rules, actionRow(button('科目選択へ', () => { setup = null; render(); }), button('試験を開始する', () => {
    try {
      const previous = summarize(data.history.filter(item => item.subject === subject.id)).recent[0];
      const session = makeExam(bank, subject, previous, Date.now(), crypto.randomUUID());
      setup = null;
      if (session.repeatedSet) warn('利用できる問題の組合せが限られるため、前回と同じ問題が出題されます。');
      apply({ type: 'start', session, revision: data.privateRevision }, { focus: 'question-title' });
    } catch (error) { warn(error.message); }
  }, { className: 'primary', id: 'start-exam' })));
  return [title('試験前の確認', subject.name), card];
}

function figure(question) {
  const images = question.originalImages ?? (question.figure ? [question.figure] : []);
  if (!images.length) return null;
  const node = element('div', undefined, 'question-images');
  for (const image of images) {
    const frame = element('figure', undefined, 'figure');
    const img = element('img'); img.src = image.src; img.alt = image.alt;
    frame.append(img);
    if (image.pdfPage) {
      const zoom = button('図表を拡大', () => {
        const expanded = frame.classList.toggle('expanded');
        zoom.textContent = expanded ? '図表を元の大きさに戻す' : '図表を拡大';
        zoom.setAttribute('aria-expanded', String(expanded));
      });
      zoom.setAttribute('aria-expanded', 'false');
      node.append(zoom);
    }
    node.append(frame);
  }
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
    label.append(control, formatChoice(element('span', `${choice.number ?? (i + 1) + "."} ${choice.text}`)));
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
  const header = title(bySubject(session.subject).name, '解答確認', unanswered.length
    ? '未解答を含めて提出できます。未解答は0点です。'
    : '全問に解答しました。提出すると採点が始まり、以後の解答変更はできません。');
  header.querySelector('h1').id = 'confirm-title';
  const card = element('section', undefined, 'card narrow');
  card.append(element('p', `解答済み ${session.questions.length - unanswered.length}問 / 全${session.questions.length}問`));
  const flagged = session.questions.flatMap((q,i) => session.flags.includes(q.questionId) ? [i] : []);
  for (const [label,indexes] of [['未解答',unanswered], ['見直し登録',flagged]]) {
    card.append(element('h2', `${label} ${indexes.length}問`));
    const row = element('div', undefined, 'actions');
    for (const i of indexes) row.append(button(`${i + 1}番`, () => apply({type:'jump', id:session.id, index:i}, {focus:'question-title'})));
    card.append(row);
  }
  card.append(actionRow(button('試験に戻る', () => apply({type:'jump', id:session.id, index:session.index}, {focus:'question-title'})),
    button('提出して採点', () => apply({ type:'submit', id:session.id }, {focus:'result-title'}), {className:'primary', id:'submit-exam'})));
  return [header, card];
}

function resultScreen(result) {
  const h = title(bySubject(result.subject).name,'採点結果', result.timedOut ? '制限時間に達したため自動提出されました。' : '模擬試験を提出しました。');
  h.querySelector('h1').id = 'result-title';
  const card = element('section', undefined, 'card result');
  const score = element('div', undefined, 'score');
  score.append(element('strong', String(result.score)), element('span',' / 100点'));
  card.append(score, element('p', `学習目標 ${result.targetScore}点 · ${result.score >= result.targetScore ? '到達' : '未到達'}`, 'target'),
    terms([...(result.creditedUnanswered ? [['未解答への公式加点', `${result.creditedUnanswered}問`]] : []), ['正解', `${result.correct}問`], ['不正解',`${result.incorrect}問`], ['未解答',`${result.unanswered}問`],
      ['正答率',percent(result.correct,result.questions.length)], ['解答時間',duration(result.elapsedSeconds)], ['終了日時',dateTime.format(result.endedAt)], ['問題バンク', result.format === 'CBT-610' ? result.bankVersion : `旧方式 ${result.bankVersion}`]]));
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

const resultLabels = { correct: '正解', incorrect: '不正解', unanswered: '未解答' };
const evidenceLabels = {
  VERIFIED: '根拠確認済み', PARTIAL: '部分確認 · 出典不明の記述あり', SOURCE_UNKNOWN: '出典不明 · 青本で解説を未確認',
  SOURCE_CONFLICT: '青本の記述と公式正答に相違あり'
};
const evidenceStatus = q => q.officialKey && q.explanation ? q.explanation.status ?? 'VERIFIED' : 'SOURCE_UNKNOWN';

function explanation(q, graded, number) {
  const card = element('article', undefined, 'card explanation');
  const choice = id => {
    const item = q.choices.find(item => item.id === id);
    return item ? (item.number ? `${item.number} ${item.text}` : item.text) : '未解答';
  };
  const accepted = acceptedChoiceIds(q);
  if (number) card.append(element('p', `第${number}問　${resultLabels[graded.status]}`, 'eyebrow'));
  card.append(element('h2',q.prompt), element('p', `分野　${q.topic} / ${q.subtopic}`, 'muted'));
  const drawing = figure(q);
  if (drawing) card.append(drawing);
  const fullCredit = q.officialKey?.policy === 'ALL_CANDIDATES_CREDIT' ? '全員に加点' : accepted.map(choice).join(' / ');
  card.append(terms([...(number ? [['あなたの解答', choice(graded.answer)], ['配点', points(graded.points)], ['獲得点', points(graded.earned)]] : []),
    [q.officialKey ? '公式正答' : '正答', fullCredit]]));
  if (q.tableCode === 'M1' && q.validation?.legalCheck) {
    const archived = q.validation.legalStatus === 'HISTORICAL_ONLY';
    const date = q.validation.legalReviewDate || q.validation.legalAsOf;
    const label = archived ? '復習専用の理由' : '現行法との照合';
    const note = element('section', undefined, 'law-review');
    note.append(element('h3', date ? label + ' · ' + date : label), element('p', q.validation.legalCheck));
    card.append(note);
  }
  const details = q.officialKey ? q.explanation : null;
  if (q.officialKey) card.append(element('p', evidenceLabels[evidenceStatus(q)], 'muted'));
  if (details || !q.officialKey) card.append(element('p', details?.summary ?? q.explanation, 'explain-text'));
  if (details?.sourceRevision && q.tableCode === 'M1') {
    card.append(element('p', '青本の解説は記載の版に基づきます。法令の照合は設問と公式正答を対象とし、解説全文は対象外です。', 'muted'));
  }
  const answers = element('ul', undefined, 'choice-notes');
  const truth = { TRUE: '記述は正しい', FALSE: '記述は誤り', CONDITIONAL: '条件による' };
  for (const c of q.choices) {
    const row = element('li'); row.dataset.correct = String(accepted.includes(c.id));
    const detail = details?.choices.find(item => item.choiceId === c.id);
    const reasoning = q.officialKey
      ? detail && [truth[detail.statementTruth], detail.reasoning].filter(Boolean).join(' · ')
      : q.choiceExplanations?.[c.id];
    row.append(formatChoice(element('strong', `${accepted.includes(c.id) ? '正答 · ' : ''}${choice(c.id)}`)));
    if (reasoning) row.append(element('p', reasoning));
    else if (details?.status === 'PARTIAL' && !details.statementExplanations?.length) row.append(element('p', '出典不明', 'muted'));
    answers.append(row);
  }
  card.append(answers);
  if (q.officialKey) {
    const key = q.officialKey;
    if (key.correctionNote) card.append(element('p', key.correctionNote));
    if (details?.calculation) card.append(element('h3', '計算過程'), element('p', details.calculation, 'explain-text'));
    for (const statement of details?.statementExplanations ?? []) {
      card.append(terms([[statement.originalStatementLabel, [truth[statement.truth] ?? statement.truth, statement.reasoning].filter(Boolean).join(' · ')]]));
    }
    card.append(terms([
      ['問題出典', `${q.examPeriodRaw}期 ${q.rawTableCode} 原本問${q.originalQuestionNumber} · ${q.questionSource} PDF p.${[...new Set(q.sourceSpans.map(span => span.pdfPage))].join(', ')}`],
      ['採点出典', `${q.answerSource} · ${key.sourceRevision} · PDF p.${key.answerPdfPage} ${key.answerTableCode}列 問${key.answerRowNumber}行`],
      ...(q.validation.legalAsOf ? [['法令の適用確認日', q.validation.legalAsOf]] : [])
    ]));
    const legalSources = Array.isArray(q.validation.legalSources) ? q.validation.legalSources : [];
    const links = [
      sourceLink('国土交通省の問題PDF', q.questionSourceUrl, q.sourceSpans[0]?.pdfPage),
      sourceLink('国土交通省の公式解答PDF', q.answerSourceUrl, key.answerPdfPage),
      ...legalSources.map(source => sourceLink(source?.title, source?.url))
    ].filter(Boolean);
    if (links.length > 1 && links[0].href === links[1].href) links.splice(1,1);
    if (links.length) {
      const list = element('ul', undefined, 'refs');
      for (const link of links) {
        const item = element('li');
        item.append(link);
        list.append(item);
      }
      card.append(list);
    }
    if (details) card.append(element('h3', '青本根拠'));
    for (const ref of q.references) {
      const locator = [ref.publisher,ref.edition ?? '版未確認', [ref.chapter,ref.section].filter(Boolean).join(' '),
        ref.printedPage === null ? '印刷ページ未確認' : '印刷 p.' + ref.printedPage, 'PDF p.' + ref.pdfPage,ref.figureOrTable]
        .filter(Boolean).join(' · ');
      card.append(terms([[ref.bookTitle, locator]]));
      if (ref.claim || ref.evidenceSummary) card.append(element('p', [ref.claim,ref.evidenceSummary].filter(Boolean).join(' · ')));
      if (ref.bookId && booksOnDevice.has(ref.bookId)) {
        card.append(button('青本を開く · PDF p.' + ref.pdfPage, () => openBlueBook(ref)));
      }
    }
    return card;
  }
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
  if (reviewSelection.id !== result.id) reviewSelection = { id: result.id, filter: 'all' };
  const panel = element('section', undefined, 'card');
  const label = element('label', '表示する問題');
  const filter = element('select'); filter.id = 'review-filter'; label.htmlFor = filter.id;
  for (const [value, caption] of [['all','全問'], ...Object.entries(resultLabels),
    ['verified','根拠確認済み'], ['unknown','出典不明']]) filter.add(new Option(caption, value));
  filter.value = reviewSelection.filter;
  filter.addEventListener('change', () => {
    reviewSelection.filter = filter.value;
    render();
    document.getElementById(filter.id).focus();
  });
  panel.append(label, filter);
  const rows = result.questions.map((q,i) => ({ q, number: i + 1, graded: answerResult(result,q) })).filter(row => {
    switch (reviewSelection.filter) {
      case 'all': return true;
      case 'verified': return evidenceStatus(row.q) === 'VERIFIED';
      case 'unknown': return ['SOURCE_UNKNOWN','PARTIAL'].includes(evidenceStatus(row.q));
      default: return row.graded.status === reviewSelection.filter;
    }
  });
  const count = element('p', `${rows.length}問を表示`, 'muted'); count.setAttribute('role', 'status'); panel.append(count);
  return [header, panel, ...rows.map(({q,graded,number}) => explanation(q,graded,number)),
    actionRow(button('採点結果に戻る', () => apply({type:'result',resultId:result.id}, {focus:'result-title'})),
      button('終了・科目選択へ', () => apply({type:'subjects'}, {focus:'subjects-title'}), {className:'primary', id:'finish-review'}))];
}

function statistics(subject) {
  const records = data.history.filter(result => result.subject === subject.id);
  const summary = summarize(records.filter(result => result.format === 'CBT-610'));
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
    card.append(details);
  }
  if (records.length) card.append(element('h2','受験履歴'));
  for (const record of summarize(records).recent) card.append(button(
    `${dateTime.format(record.endedAt)} · ${record.score}点 · ${record.format === 'CBT-610' ? record.bankVersion : '旧方式 ' + record.bankVersion}`, () => {
      statsSubject = null; apply({type:'result',resultId:record.id},{focus:'result-title'});
    }));
  return [header, card, actionRow(button('科目選択へ', () => { statsSubject=null; render(); document.getElementById('subjects-title').focus(); }))];
}

function practiceScreen(options) {
  const header = title(options.subject.name,'復習');
  const history = summarize(data.history.filter(item=>item.subject===options.subject.id && item.format === 'CBT-610'));
  const collection = new Map(listFor(options.subject).map(q => [q.questionId,q]));
  const categories = [['incorrect','不正解のみ'],['new','未出題'],['topic','分野別'],['flagged','見直し登録']];
  const historical = baseBank.historicalQuestions.filter(q => q.subject === options.subject.id);
  if (historical.length) categories.push(['historical','出題当時の法規']);
  const published = [...baseBank.questions.filter(q => q.subject === options.subject.id), ...historical];
  if (published.length) categories.push(['past','試験期別']);
  const byPeriod = options.mode === 'past' || options.mode === 'historical';
  const pool = options.mode === 'historical' ? historical : published;
  const matches = byPeriod ? pool.filter(q => !options.period || options.period === q.examPeriodISO)
    .sort((a,b) => a.examPeriodISO.localeCompare(b.examPeriodISO) || a.originalQuestionNumber - b.originalQuestionNumber)
    : [...collection.values()].filter(q => {
    const record = history.questions.get(q.questionId);
    return options.mode==='incorrect' ? record?.incorrect>0 : options.mode==='new' ? !record :
      options.mode==='flagged' ? record?.flagged : !options.topic || options.topic===q.topic;
  });
  const card = element('section', undefined, 'card');
  const controls = element('div',undefined,'actions');
  for (const [value,label] of categories) {
    const node = button(label, () => { Object.assign(options,{mode:value,index:0,show:false,answer:null,period:null}); render(); });
    node.setAttribute('aria-pressed',String(options.mode===value)); controls.append(node);
  }
  card.append(controls);
  if (byPeriod) {
    const periods = new Map(pool.map(q => [q.examPeriodISO, q.examPeriodRaw]));
    const periodPicker = element('select');
    periodPicker.setAttribute('aria-label', '試験期');
    periodPicker.add(new Option('すべての試験期',''));
    for (const key of [...periods.keys()].sort().reverse()) periodPicker.add(new Option(periods.get(key),key));
    periodPicker.value = options.period || '';
    const selectQuestion = (period, index) => {
      Object.assign(options, { period, index, show:false, answer:null });
      render();
    };
    periodPicker.addEventListener('change', () => selectQuestion(periodPicker.value, 0));
    const questionPicker = element('select');
    questionPicker.setAttribute('aria-label', '問題番号');
    matches.forEach((q,i) => questionPicker.add(new Option(`${q.examPeriodRaw} 問${q.originalQuestionNumber}`, String(i))));
    questionPicker.selectedIndex = options.index;
    questionPicker.addEventListener('change', () => selectQuestion(options.period, questionPicker.selectedIndex));
    const dateLabel = element('label','試験期 ');
    const questionLabel = element('label','問題番号 ');
    dateLabel.append(periodPicker);
    questionLabel.append(questionPicker);
    card.append(actionRow(dateLabel,questionLabel), element('p','選択肢をタップすると正答を確認できます。復習の結果は成績に含みません。','muted'));
  }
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
    if (q.validation?.legalStatus === 'HISTORICAL_ONLY') {
      card.append(element('p', `${q.examPeriodRaw} 問${q.originalQuestionNumber} · 出題当時の公式正答で復習します。模擬試験の対象外です。`));
    }
    if (byPeriod && options.answer) {
      const choice = q.choices.find(c => c.id === options.answer);
      const result = acceptedChoiceIds(q).includes(options.answer) ? '正解' : '不正解';
      card.append(element('p', `${result}　あなたの解答 ${choice.number}`, 'eyebrow'));
    }
    card.append(element('p',`${options.index+1} / ${matches.length}`,'eyebrow'));
    if (!options.show) {
      card.append(element('h2',q.prompt,'practice-prompt'));
      const drawing=figure(q);if (drawing) card.append(drawing);
      const list = element('ul', undefined, byPeriod ? 'practice-choices' : '');
      for (const c of q.choices) {
        const row = element('li');
        const label = `${c.number} ${c.text}`;
        row.append(formatChoice(byPeriod ? button(label, () => { options.answer = c.id; options.show = true; render(); }) : element('span', label)));
        list.append(row);
      }
      card.append(list);
    }
    const step = delta => { options.index+=delta; options.answer=null; options.show=false; render(); };
    card.append(actionRow(button('‹ 前',()=>step(-1),{disabled:options.index<=0}),
      button(q.explanation ? '解説を表示' : '公式正答を表示',()=>{options.show=true;render();},{className:'primary',disabled:options.show}),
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
  booksOnDevice = new Set(await storage.bookIds());
  if ('BroadcastChannel' in window) {
    broadcast = new BroadcastChannel('b737-training-cbt');
    broadcast.onmessage = refresh;
  }
  if (standalone && 'serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(()=>{});
  const next = await storage.apply({type:'tick'});
  await refreshBank(next);
  data = next;
  render();
  if (baseBank.explanationUnavailable) warn('解説台帳を読み込めませんでした。問題と公式正答は利用できます。');
  setInterval(updateClock, 250);
  relay('ready');
} catch (error) {
  main.replaceChildren(title('CBT EXAMINATION','学科試験を読み込めませんでした'),element('p',error.message),button('再読み込み',()=>location.reload()));
  main.setAttribute('aria-busy','false');
  relay('failed');
}
