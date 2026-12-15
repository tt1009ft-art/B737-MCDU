const assert = require('node:assert/strict');
const test = require('node:test');
const release = require('../data/cbt/release.json');
const receivedExplanations = require('../data/cbt/explanations.json');
const { officialFixture } = require('./helpers/cbt-610-fixture.cjs');
const start = 1_800_000_000_000;
const scripts = Promise.all([import('../modules/cbt-examination/question-bank.mjs'), import('../modules/cbt-examination/exam-engine.mjs')]);
const explanations = import('../modules/cbt-examination/explanations.mjs');
const choose = (q, choiceId) => ({ type: 'answer', id: 'one', questionId: q.id, choiceId });

function seeded(initial) {
  let state = initial;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 0x100000000; };
}

test('CBT-610 public release excludes all legacy and unapproved items', async () => {
  const [rules, engine] = await scripts;
  const bank = await rules.buildBank(release);
  assert.deepEqual(rules.subjects.map(s => [s.count,s.seconds,s.points]), [[20,2400,5],[25,4800,4],[25,4800,4],[25,4800,4]]);
  assert.equal(bank.questions.length, 1662);
  assert.deepEqual(rules.subjects.map(subject => bank.questions.filter(q => q.subject === subject.id).length), [334,475,431,422]);
  const mlit = /^https:\/\/(?:web\.archive\.org\/web\/\d+id_\/https:\/\/)?www\.mlit\.go\.jp\//;
  for (const q of [...bank.questions, ...bank.historicalQuestions]) {
    assert.match(q.questionSourceUrl, mlit);
    assert.match(q.answerSourceUrl, mlit);
  }
  for (const subject of rules.subjects) {
    const session = engine.makeExam(bank, subject, null, start, 'one', seeded(1));
    assert.equal(session.questions.length, subject.count);
    assert.ok(session.questions.every(q => q.validation.reviewStatus === 'APPROVED' &&
      q.validation.legalStatus !== 'HISTORICAL_ONLY'));
  }
  assert.deepEqual(rules.acceptedChoiceIds(bank.questions.find(q => q.id === '2023-07:M30:Q023')), ['3']);
  const legacy = require('../data/examination/aviation-law.json');
  await assert.rejects(rules.importBank(bank, legacy), /CBT-610/);
  assert.equal(rules.normalizeTableCode('Ｍ０１'), 'M1');
  assert.equal(rules.normalizeTableCode('M2'), 'M2');
  assert.equal(rules.questionId('2017-11', 'M1', 10), '2017-11:M1:Q010');
});

test('CBT-610 gate verifies the source period, qualification, answer row, law and permissions', async () => {
  const [rules] = await scripts;
  const make = () => officialFixture({ choicesCount: 6 });
  const base = make();
  assert.equal((await rules.buildBank(base, 'local')).questions[0].choices.length, 6);
  await assert.rejects(rules.buildBank(base), /承認済み|出題条件/);
  assert.equal((await rules.buildBank(officialFixture({ publicUse: true }))).questions.length, 99);
  for (const change of [
    p => p.questions[0].qualification = 'other',
    p => p.questions[0].tableCode = 'M2',
    p => p.questions[0].subjectCode = '09',
    p => p.questions[0].officialKey.answerRowNumber = 2,
    p => p.questions[0].officialKey.answerSourceId = '2017-11:answer',
    p => p.questions[0].officialKey.sourceRevision = 'previous',
    p => p.questions[0].officialKey.policy = 'UNRESOLVED',
    p => p.questions[0].officialKey.acceptedChoiceIds = ['c'],
    p => p.questions[0].officialKey.verified = false,
    p => p.questions[0].validation.authorizedForLocalUse = false,
    p => p.questions[0].validation.legalStatus = 'HISTORICAL_ONLY',
    p => p.questions[0].validation.holdReasons = ['HOLD_ORIGINAL_REVIEW'],
    p => p.questions[0].validation.holdReasons = ['HOLD_ANSWER_CONFLICT'],
    p => p.questions[0].validation.reviewStatus = 'HOLD',
    p => p.questions[0].validation.originalVerified = false,
    p => p.questions[0].sourceSpans = [{ sourceId: p.questions[0].questionSourceId, pdfPage: 99 }],
    p => p.questions[0].originalText += 'changed'
  ]) {
    const candidate = make();
    change(candidate);
    await assert.rejects(rules.buildBank(candidate, 'local'), /出題条件|原文の照合値/);
  }
  const missing = make();
  missing.approvedManifest.shift();
  assert.equal((await rules.buildBank(missing, 'local')).questions.length, 98);
});

test('CBT-610 uses a confirmed answer when an explanation is missing, unreviewed or unsupported', async () => {
  const [rules, engine] = await scripts;
  const make = () => officialFixture({ choicesCount: 6 });
  const verified = await rules.buildBank(make(), 'local');
  assert.equal(verified.questions[0].references.length, 1);
  assert.equal(verified.questions[0].explanation.choices.length, 6);
  for (const change of [
    p => { p.questions[0].explanation = null; delete p.questions[0].validation.evidenceVerified; },
    p => { delete p.questions[0].explanation; },
    p => p.questions[0].validation.evidenceVerified = false,
    p => p.questions[0].validation.explanationVerified = false,
    p => p.questions[0].validation.holdReasons = ['HOLD_EVIDENCE_MISSING', 'HOLD_EXPLANATION_REVIEW'],
    p => p.questions[0].validation.holdReasons = ['HOLD_EXPLANATION_CONFLICT'],
    p => p.questions[0].explanation.choices.pop(),
    p => p.questions[0].explanation.choices[0].isOfficiallyAccepted = false,
    p => p.questions[0].explanation.evidenceIds = ['missing'],
    p => p.evidence[0].printedPage = '12',
    p => p.evidence[0].pdfPage = 3,
    p => p.evidence[0].reviewStatus = 'IMPORTED',
    p => p.sources.at(-1).kind = 'GENERAL'
  ]) {
    const candidate = make();
    change(candidate);
    const bank = await rules.buildBank(candidate, 'local');
    const question = bank.questions[0];
    assert.equal(question.explanation, null);
    assert.deepEqual(question.references, []);
    assert.deepEqual(rules.acceptedChoiceIds(question), ['a']);
    assert.equal(engine.earnsCredit(question, 'a'), true);
    assert.equal(engine.earnsCredit(question, 'c'), false);
  }
});

test('CBT-610 approved answer-only releases can fill an exam and preserve the official answer after reload', async () => {
  const [rules, engine] = await scripts;
  const fixture = officialFixture({ publicUse: true });
  delete fixture.evidence;
  fixture.sources = fixture.sources.filter(source => source.kind !== 'BLUEBOOK');
  for (const q of fixture.questions) {
    delete q.explanation;
    q.validation.evidenceVerified = false;
    q.validation.explanationVerified = false;
  }
  const bank = await rules.buildBank(fixture);
  const session = engine.makeExam(bank, rules.subjects[1], null, start, 'one');
  assert.equal(session.questions.length, 25);
  assert.ok(session.questions.every(q => q.explanation === null && q.references.length === 0));
  const restored = structuredClone(session);
  restored.answers[restored.questions[0].id] = 'a';
  assert.equal(engine.scoreExam(restored, start + 1, false).score, 4);
  fixture.questions[0].officialKey.acceptedChoiceIds = ['c'];
  await assert.rejects(rules.buildBank(fixture), /出題条件/);
  fixture.questions[0].officialKey.correctionNote = 'TEST official correction from 1 to 3';
  assert.deepEqual(rules.acceptedChoiceIds((await rules.buildBank(fixture)).questions[0]), ['c']);
});

test('CBT-610 samples distinct original IDs and groups with fixed choices and can change membership', async () => {
  const [rules, engine] = await scripts;
  const fixture = officialFixture({ choicesCount: 6 });
  fixture.questions.at(-1).duplicateGroupId = fixture.questions.find(q => q.tableCode === 'M30').id;
  const bank = await rules.buildBank(fixture, 'local');
  for (const subject of rules.subjects) {
    const a = engine.makeExam(bank, subject, null, start, 'one', seeded(27));
    const b = engine.makeExam(bank, subject, a, start + 500, 'two', seeded(27));
    assert.equal(a.deadline - start, subject.seconds * 1000);
    assert.equal(a.questions.length, subject.count);
    assert.equal(new Set(a.questions.map(q => q.duplicateGroupId)).size, subject.count);
    assert.ok(a.questions.every(q => q.subject === subject.id));
    assert.notDeepEqual(a.questions.map(q => q.id).sort(), b.questions.map(q => q.id).sort());
    for (const q of a.questions) assert.deepEqual(q.choices.map(c => c.number), ['（1）','（2）','（3）','（4）','（5）','（6）']);
  }
  const subject = rules.subjects[0];
  const fixed = { ...bank, questions: bank.questions.filter(q => q.examPeriodISO === '2017-07') };
  const only = engine.makeExam(fixed, subject, null, start, 'one');
  assert.equal(engine.makeExam(fixed, subject, only, start, 'two').repeatedSet, true);
  fixed.questions.find(q => q.subject === subject.id).duplicateGroupId = fixed.questions.findLast(q => q.subject === subject.id).duplicateGroupId;
  assert.throws(() => engine.makeExam(fixed, subject, null, start, 'one'), /不足/);
});

test('CBT-610 official policies and historic points at the passing boundary', async () => {
  const [rules, engine] = await scripts;
  const bank = await rules.buildBank(officialFixture(), 'local');
  for (const subject of rules.subjects) {
    const exam = engine.makeExam(bank, subject, null, start, 'one');
    for (const q of exam.questions.slice(0, subject.count === 20 ? 14 : 17)) exam.answers[q.id] = 'a';
    assert.equal(engine.scoreExam(exam, start + 1, false).score, subject.count === 20 ? 70 : 68);
    if (subject.count === 25) {
      exam.answers[exam.questions[17].id] = 'a';
      assert.equal(engine.scoreExam(exam, start + 1, false).score, 72);
    }
  }
  const question = structuredClone(bank.questions[0]);
  question.officialKey = { policy: 'ANY_OF', acceptedChoiceIds: ['a','b'] };
  assert.deepEqual(['a','b','c',undefined].map(answer => engine.earnsCredit(question, answer) === true), [true,true,false,false]);
  question.officialKey = { policy: 'ALL_CHOICES_ACCEPTED', acceptedChoiceIds: ['a','b','c','d'], creditUnanswered: false };
  assert.deepEqual(['c',undefined].map(answer => engine.earnsCredit(question, answer)), [true,false]);
  question.officialKey = { policy: 'ALL_CANDIDATES_CREDIT', acceptedChoiceIds: [], creditUnanswered: true };
  assert.deepEqual(['c',undefined].map(answer => engine.earnsCredit(question, answer)), [true,true]);
});

test('CBT-610 deadlines and finalization retain the answer revision and historical snapshots', async () => {
  const [rules, engine] = await scripts;
  const bank = await rules.buildBank(officialFixture(), 'local');
  const exam = engine.makeExam(bank, rules.subjects[0], null, start, 'one', seeded(5));
  const data = engine.emptyExamData();
  assert.equal(engine.updateExam(data, {type:'start',session:exam}, start), true);
  assert.equal(engine.updateExam(data, {type:'confirm',id:'one'}, start + 1), true);
  assert.equal(engine.updateExam(data, {type:'jump',id:'one',index:0}, start + 2), true);
  engine.updateExam(data, choose(exam.questions[0], 'a'), start + 3);
  const restored = structuredClone(data);
  assert.equal(engine.remainingSeconds(restored.active, exam.deadline - 1), 1);
  assert.equal(engine.updateExam(restored, choose(exam.questions[1], 'a'), exam.deadline), true);
  assert.equal(restored.active, null);
  const [result] = restored.history;
  assert.deepEqual([result.score,result.correct,result.unanswered,result.endedAt], [5,1,19,exam.deadline]);
  assert.equal(result.questions[0].officialKey.sourceRevision, 'fixture-correction');
  assert.equal(engine.updateExam(restored, {type:'submit',id:'one'}, exam.deadline + 1), false);
  assert.equal(engine.updateExam(restored, choose(exam.questions[0], 'b'), exam.deadline + 2), false);
  const legacy = require('../data/examination/aviation-law.json').questions[0];
  assert.equal(engine.earnsCredit(legacy, legacy.correctChoiceId), true);
  restored.privateBank = { version: 'legacy', questions: [legacy] };
  assert.equal(engine.updateExam(restored, { type:'import', bundle:officialFixture(), revision:1 }, exam.deadline), false);
  assert.equal(engine.updateExam(restored, { type:'import', bundle:officialFixture(), revision:0 }, exam.deadline), true);
  assert.equal(restored.legacyPrivateBank.version, 'legacy');
  assert.equal(engine.updateExam(restored, { type:'import', bundle:officialFixture(), revision:1 }, exam.deadline), false);
  assert.equal(restored.history[0].questions[0].officialKey.sourceRevision, 'fixture-correction');
});

test('No.12-8 scores blank answers against the entire exam and locks the submitted snapshot', async () => {
  const [rules,engine] = await scripts;
  const bank = await rules.buildBank(officialFixture(), 'local');
  for (const [subjectIndex, correct, wrong, blank, score] of [[1,18,2,5,72],[0,14,0,6,70],[0,0,0,20,0],[0,0,20,0,0]]) {
    const subject = rules.subjects[subjectIndex];
    const session = engine.makeExam(bank, subject, null, start, 'one', seeded(12));
    const data = engine.emptyExamData();
    engine.updateExam(data, {type:'start',session}, start);
    session.questions.slice(0,correct + wrong).forEach((q,i) => {
      engine.updateExam(data, choose(q, i < correct ? 'a' : 'b'), start + 1);
    });
    engine.updateExam(data, {type:'confirm',id:'one'}, start + 2);
    assert.equal(engine.updateExam(data, {type:'submit',id:'one'}, start + 3), true);
    const result = data.history[0];
    assert.deepEqual([result.correct,result.incorrect,result.unanswered,result.score], [correct,wrong,blank,score]);
    if (blank) assert.deepEqual(engine.answerResult(result, result.questions.at(-1)),
      { answer:undefined, status:'unanswered', points:subject.points, earned:0 });
    assert.equal(engine.updateExam(data, {type:'submit',id:'one'}, start + 4), false);
    assert.equal(engine.updateExam(data, choose(session.questions[0], 'b'), start + 4), false);
    assert.equal(data.history.length, 1);
  }
  const altered = engine.makeExam(bank,rules.subjects[1],null,start,'one',seeded(12));
  altered.answers[altered.questions[0].id] = 'invalid';
  assert.throws(() => engine.scoreExam(altered,start + 1,false), /選択値/);
  altered.answers = {};
  delete altered.questions[0].officialKey;
  assert.throws(() => engine.scoreExam(altered,start + 1,false), /公式正答/);
  altered.questions.pop();
  assert.throws(() => engine.scoreExam(altered,start + 1,false), /出題数/);
});

test('No.12-8 overlay keeps the original choices and official key untouched', async () => {
  const [rules] = await scripts;
  const {prepareExplanations,withExplanation} = await explanations;
  const bank = await rules.buildBank(release);
  const overlay = prepareExplanations(receivedExplanations);
  const applied = bank.questions.map(q => withExplanation(q,overlay));
  const counts = status => rules.subjects.map(s => applied.filter(q => q.subject === s.id && q.explanation?.status === status).length);
  assert.equal(overlay.revision,5);
  assert.equal(overlay.records.size,1695);
  assert.deepEqual(counts('VERIFIED'), [319,442,406,394]);
  assert.deepEqual(counts('PARTIAL'), [15,31,25,25]);
  assert.deepEqual(applied.filter(q => !q.explanation).map(q => q.id).sort(), [
    '2023-07:M16:Q012',
    '2023-07:M3:Q013',
    '2023-07:M3:Q025',
    '2023-09:M16:Q019'
  ]);
  for (const [i,q] of applied.entries()) {
    assert.equal(q.prompt, bank.questions[i].prompt);
    assert.deepEqual(q.choices, bank.questions[i].choices);
    assert.deepEqual(q.officialKey, bank.questions[i].officialKey);
  }
  const partial = applied.find(q => q.id === '2023-09:M30:Q021');
  assert.match(partial.explanation.statementExplanations[0].reasoning,/出典不明/);
  assert.ok(partial.references.length > 1);
  assert.equal(partial.references[0].publisher,'公益社団法人 日本航空技術協会');
  const acPower = applied.find(q => q.id === '2023-09:M30:Q018');
  assert.equal(acPower.explanation.status,'PARTIAL');
  assert.match(acPower.explanation.statementExplanations.find(item => item.originalStatementLabel === 'C').reasoning,/出典不明/);
  const tcas = applied.find(q => q.id === '2023-09:M30:Q020');
  assert.equal(tcas.explanation.status,'PARTIAL');
  assert.match(tcas.explanation.choices.find(choice => choice.choiceId === '2').reasoning,/出典不明/);
  assert.deepEqual(rules.acceptedChoiceIds(tcas),['2']);
  const staticThrust = applied.find(q => q.id === '2023-09:M16:Q005');
  assert.match(staticThrust.explanation.calculation,/13726\.71 lb/);
  assert.equal(staticThrust.explanation.sourceRevision,5);
  const [july, september] = ['2023-07:M16:Q024','2023-09:M16:Q025'].map(id => applied.find(q => q.id === id));
  assert.equal(july.duplicateGroupId,september.duplicateGroupId);
  assert.match(july.explanation.calculation,/360\/500×100=72%/);
  assert.match(september.explanation.calculation,/360÷450×100=80%/);
  assert.deepEqual(rules.acceptedChoiceIds(july),['3']);
  assert.deepEqual(rules.acceptedChoiceIds(september),['4']);
  const units = applied.find(q => q.id === '2023-07:M30:Q008');
  assert.equal(units.explanation.statementExplanations.at(-1).originalStatementLabel,'E');
  const corrected = applied.find(q => q.id === '2023-07:M30:Q023');
  assert.match(corrected.explanation.summary,/ストラップ・ダウン/);
  assert.deepEqual(rules.acceptedChoiceIds(corrected),['3']);
  const pressure = applied.find(q => q.id === '2023-09:M30:Q004');
  assert.equal(pressure.explanation.status,'PARTIAL');
  assert.match(pressure.explanation.choices[0].reasoning,/出典不明/);
  const matched = bank.questions.find(q => q.id === '2023-09:M1:Q001');
  for (const change of [
    record => record.questionHash = 'different',
    record => record.sourceSha256 = 'different',
    record => record.answerRevision = 'previous',
    record => record.acceptedChoiceIds = ['3'],
    record => record.references[0].pdfPage = 100000,
    record => record.status = 'SOURCE_UNKNOWN'
  ]) {
    const copy = structuredClone(receivedExplanations);
    change(copy.records.find(row => row.questionId === matched.id));
    assert.equal(withExplanation(matched,prepareExplanations(copy)), matched);
  }
  const prior = {...matched, explanation:{ summary:'既存の確認済み解説' }};
  assert.equal(withExplanation(prior,overlay),prior);
});

test('No.12-8 Blue Book verification matches bytes and rejects another edition', async () => {
  const {verifyBlueBook} = await explanations;
  const {createHash} = require('node:crypto');
  const bytes = '%PDF-1.4\n%%EOF';
  const book = { bookId: 'TEST', sha256:createHash('sha256').update(bytes).digest('hex') };
  const registry = new Map([[book.bookId,book]]);
  assert.equal(await verifyBlueBook(new Blob([bytes]),registry),book);
  await assert.rejects(verifyBlueBook(new Blob([bytes+'\n']),registry),/版と一致/);
  await assert.rejects(verifyBlueBook(new Blob(['plain']),registry),/PDF/);
});

test('CBT public review keeps historical law questions separate and checks all diagrams and explanations', async () => {
  const [rules] = await scripts;
  const { prepareExplanations, withExplanation } = await explanations;
  const bank = await rules.buildBank(release);
  const overlay = prepareExplanations(receivedExplanations);
  assert.equal(bank.historicalQuestions.length, 37);
  assert.equal(bank.questions.filter(q => q.originalImages.length).length, 74);
  for (const q of bank.historicalQuestions) {
    assert.ok(!release.approvedManifest.includes(q.id));
    assert.equal(q.validation.legalStatus, 'HISTORICAL_ONLY');
    assert.ok(withExplanation(q, overlay).explanation);
  }
  const all = [...bank.questions, ...bank.historicalQuestions];
  assert.equal(new Set(all.map(q => q.id)).size, 1699);
  assert.equal(all.filter(q => withExplanation(q, overlay).explanation).length, overlay.records.size);
  assert.deepEqual(all.map(q => withExplanation(q, overlay)).filter(q => q.explanation?.status === 'SOURCE_CONFLICT')
    .map(q => q.id), ['2019-11:M16:Q021']);
  for (const q of all) {
    if (/下図|下記交流回路図/.test(q.prompt)) assert.ok(q.originalImages.length, q.id);
    for (const img of q.originalImages) {
      const png = Buffer.from(img.src.split(',')[1], 'base64');
      assert.ok(png.readUInt32BE(16) > 150 && png.readUInt32BE(20) > 100);
    }
  }
  const [old] = release.historicalQuestions;
  const onlyOld = { ...release, questions: [old], approvedManifest: [old.id], historicalQuestions: [] };
  await assert.rejects(rules.buildBank(onlyOld), /出題条件/);
  await assert.rejects(rules.buildBank({...release,historicalQuestions:[release.questions[0]]}), /復習専用/);
  const invalid = structuredClone(old);
  invalid.originalText += '改変';
  await assert.rejects(rules.buildBank({...release,historicalQuestions:[invalid]}), /照合値/);
});

test('CBT every public exam ID can be sampled, including rare topics and duplicate variants', async () => {
  const [rules, engine] = await scripts;
  const bank = await rules.buildBank(release);
  const random = seeded(2017);
  for (const subject of rules.subjects) {
    const unseen = new Set(bank.questions.filter(q => q.subject === subject.id).map(q => q.id));
    for (let i = 0; i < 500 && unseen.size; i++) {
      const session = engine.makeExam(bank, subject, null, start, 'sample', random);
      assert.equal(rules.distinctQuestions(session.questions).length, subject.count);
      for (const q of session.questions) unseen.delete(q.id);
    }
    assert.deepEqual([...unseen], []);
  }
});

test('CBT 6.3.7 law review accounts for 266 official keys and keeps unresolved items out of the exam', async () => {
  const [rules] = await scripts;
  const bank = await rules.buildBank(release);
  const reviewed = [...bank.questions,...bank.historicalQuestions].filter(q => q.validation.legalReviewDate === '2026-12-15');
  const manifest = new Set(release.approvedManifest);
  assert.equal(reviewed.length,266);
  assert.equal(reviewed.filter(q => manifest.has(q.id)).length,229);
  const records = new Map(receivedExplanations.records.map(r => [r.questionId,r]));
  for (const q of reviewed) {
    const v = q.validation;
    const current = manifest.has(q.id);
    assert.equal(q.tableCode,'M1');
    assert.equal(v.legalStatus,current ? 'CURRENT_VERIFIED' : 'HISTORICAL_ONLY');
    assert.equal(v.legalAsOf,current ? v.legalReviewDate : undefined);
    assert.ok(v.legalCheck && !v.legalCheck.includes('未確認です。'),q.id);
    assert.ok(v.legalSources.length > 0);
    for (const source of v.legalSources) {
      const url = new URL(source.url);
      assert.equal(url.origin,'https://laws.e-gov.go.jp');
      assert.equal(url.searchParams.get('asof'),v.legalReviewDate);
      assert.match(source.title,/第\d+条/);
    }
    const record = records.get(q.id);
    assert.deepEqual(q.officialKey.acceptedChoiceIds, record.acceptedChoiceIds);
    assert.equal(q.originalTextHash,record.questionHash);
  }
  assert.ok(manifest.has('2017-07:M1:Q016'));
  for (const id of ['2017-07:M1:Q008','2018-11:M1:Q010','2018-11:M1:Q012','2023-03:M1:Q019']) {
    assert.ok(bank.historicalQuestions.some(q => q.id === id),id);
  }
});

test('CBT original fractions, powers and wording match the four PDF transcriptions and retain their keys', () => {
  const items = new Map(release.questions.map(q => [q.id,q]));
  const gear = items.get('2017-07:M16:Q014');
  const input = '入力歯車の歯数', fixed = '固定歯車の歯数', sum = input + ' ＋ ' + fixed;
  assert.deepEqual(gear.originalChoices.map(c => c.originalText),
    [[input,sum],[fixed,sum],[sum,input],[sum,fixed]].map(([n,d]) => '('+n+')／('+d+')'));
  for (const [id, factor] of [['2019-03:M30:Q009','1.8×10⁻⁸'],['2021-11:M30:Q009','1.8 x 10⁻⁸']]) {
    const wire = items.get(id);
    assert.ok(wire.originalText.includes(factor));
    assert.ok(wire.originalChoices.every(c => c.originalText.endsWith('10⁻⁴')));
  }
  assert.match(items.get('2020-07:M3:Q015').originalChoices[1].originalText,/欠陥を検出ができる。$/);
  for (const [id,key] of [[gear.id,'3'],['2019-03:M30:Q009','2'],['2021-11:M30:Q009','2'],['2020-07:M3:Q015','2']]) {
    const q = items.get(id);
    assert.deepEqual(q.officialKey.acceptedChoiceIds,[key]);
    assert.equal(q.originalTextHash,receivedExplanations.records.find(r=>r.questionId===id).questionHash);
  }
});
