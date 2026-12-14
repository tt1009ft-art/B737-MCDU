const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const read = name => JSON.parse(fs.readFileSync(path.join(__dirname,'../data/examination',name+'.json'),'utf8'));
const start = 1_800_000_000_000;
const scripts = Promise.all([import('../modules/cbt-examination/question-bank.mjs'), import('../modules/cbt-examination/exam-engine.mjs')]);

async function fixture() {
  const [rules,engine]=await scripts;
  const questions=rules.subjects.flatMap(s=>read(s.id).questions);
  const args={...read('manifest'),questions,sources:read('source-registry').sources,blueprints:read('topic-blueprints')};
  return {...rules,...engine,bank:rules.buildBank(args),args};
}
const choose=(q,choiceId)=>({type:'answer',id:'one',questionId:q.questionId,choiceId});

function seeded(initial) {
  let state=initial;
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/0x100000000;};
}

test('CBT publishes only unique, source-linked questions with separate subject settings and figure files',async()=>{
  const x=await fixture();
  assert.deepEqual(x.subjects.map(s=>[s.count,s.seconds,s.targetBank]),[[20,2400,400],[25,4800,600],[25,4800,600],[25,4800,600]]);
  assert.deepEqual(x.subjects.map(s=>x.bank.questions.filter(q=>q.subject===s.id&&x.eligible(q,x.bank)).length),[27,27,27,28]);
  assert.ok(x.bank.questions.every(q=>q.questionType!=='OFFICIAL_PAST_QUESTION'&&q.officialExamDate===null));
  for(const drawing of x.bank.figures.values())assert.ok(fs.existsSync(new URL(drawing.src)),drawing.src);
  assert.throws(()=>x.buildBank({...x.args,questions:[x.args.questions[0],{...x.args.questions[0],questionId:'duplicate'}]}),/重複/);
  const invalid={...x.args.questions[0],correctChoiceId:'other'};
  assert.throws(()=>x.buildBank({...x.args,questions:[invalid]}),/書式/);
});

test('CBT sample respects subject size, unique IDs, approval, applicable law, stable IDs and new membership',async()=>{
  const x=await fixture();
  const changed=x.args.questions.map((q,i)=>i===0?{...q,verificationStatus:'DRAFT'}:i===1?{...q,currentLawVerified:false}:i===2?{...q,shuffleAllowed:false}:q);
  const bank=x.buildBank({...x.args,questions:changed});
  for (const subject of x.subjects) {
    const a=x.makeExam(bank,subject,null,start,'one',seeded(27));
    const b=x.makeExam(bank,subject,a,start+500,'two',seeded(27));
    assert.equal(a.deadline-start,subject.seconds*1000);
    assert.equal(a.questions.length,subject.count);
    assert.equal(new Set(a.questions.map(q=>q.questionId)).size,subject.count);
    assert.ok(a.questions.every(q=>q.subject===subject.id&&q.verificationStatus==='APPROVED'));
    assert.notDeepEqual(a.questions.map(q=>q.questionId).sort(),b.questions.map(q=>q.questionId).sort());
    assert.ok(a.questions.every(q=>!['law-001','law-002'].includes(q.questionId)));
    for (const q of a.questions) {
      const original=bank.byId.get(q.questionId);
      assert.equal(original.correctChoiceId,q.correctChoiceId);
      if(!q.shuffleAllowed)assert.deepEqual(q.choices,original.choices);
    }
  }
});

test('CBT refuses incomplete submission and accepts every answer edit until one atomic completion',async()=>{
  const x=await fixture();
  const data=x.emptyExamData();
  const exam=x.makeExam(x.bank,x.subjects[0],null,start,'one',seeded(5));
  assert.equal(x.updateExam(data,{type:'start',session:exam},start),true);
  assert.equal(x.updateExam(data,{type:'confirm',id:'one'},start+1),true);
  assert.equal(x.updateExam(data,{type:'submit',id:'one'},start+2),false);
  x.updateExam(data,choose(exam.questions[0],'b'),start+3);
  x.updateExam(data,{type:'flag',id:'one',questionId:exam.questions[0].questionId},start+4);
  x.updateExam(data,{type:'jump',id:'one',index:1},start+4);
  assert.deepEqual(x.missing(data.active),Array.from({length:19},(_,i)=>i+1));
  const restored=structuredClone(data);
  assert.equal(restored.active.answers[exam.questions[0].questionId],'b');
  assert.deepEqual(restored.active.flags,[exam.questions[0].questionId]);
  assert.deepEqual(restored.active.questions,exam.questions);
  exam.questions.forEach((q,index)=>x.updateExam(restored,choose(q,index<18?q.correctChoiceId:'b'),start+7));
  x.updateExam(restored,{type:'confirm',id:'one'},start+8000);
  assert.equal(x.updateExam(restored,{type:'submit',id:'one'},start+9000),true);
  assert.deepEqual([restored.history[0].score,restored.history[0].correct,restored.history[0].incorrect,restored.history[0].unanswered],[90,18,2,0]);
  assert.equal(restored.history[0].elapsedSeconds,9);
  assert.equal(x.updateExam(restored,{type:'submit',id:'one'},start+9001),false);
  assert.equal(x.updateExam(restored,choose(exam.questions[0],'b'),start+9001),false);
  assert.equal(restored.history.length,1);
  assert.equal(x.updateExam(restored,{type:'review',resultId:'one'},start+9002),true);
  assert.equal(x.updateExam(restored,{type:'subjects'},start+9003),true);
});

test('CBT wall-clock expiration wins over the final answer and preserves exam-duration scoring after suspend',async()=>{
  const x=await fixture();
  const exam=x.makeExam(x.bank,x.subjects[2],null,start,'one',seeded(7)), data=x.emptyExamData();
  x.updateExam(data,{type:'start',session:exam},start);
  x.updateExam(data,choose(exam.questions[0],exam.questions[0].correctChoiceId),exam.deadline-1);
  assert.equal(x.remainingSeconds(exam,exam.deadline-1),1);
  assert.equal(x.remainingSeconds(exam,exam.deadline+120000),0);
  x.updateExam(data,choose(exam.questions[1],exam.questions[1].correctChoiceId),exam.deadline+120000);
  assert.equal(data.active,null);
  const [result]=data.history;
  assert.deepEqual([result.score,result.correct,result.incorrect,result.unanswered,result.timedOut],[4,1,0,24,true]);
  assert.equal(result.endedAt,exam.deadline);
  assert.equal(result.elapsedSeconds,4800);
});

test('CBT private import checks duplicates and sources and history retains independent snapshots',async()=>{
  const x=await fixture();
  const snapshot=x.makeExam(x.bank,x.subjects[1],null,start,'one',seeded(2));
  const ref={id:'training-notes',title:'Private source',publisher:'Test fixture',kind:'TECHNICAL',url:null};
  const q={...snapshot.questions[0],questionId:'private-new',prompt:'Private verified question',publicationPermission:'PRIVATE_ONLY',sourceReferences:[{sourceId:ref.id,locator:'Fixture'}]};
  const pack={version:'private-test',sources:[ref],questions:[q]};
  const additional=x.importBank(x.bank,pack);
  assert.equal(additional.byId.size,x.bank.byId.size+1);
  assert.ok(x.eligible(q,additional));
  assert.throws(()=>x.importBank(x.bank,{...pack,questions:[{...q,prompt:snapshot.questions[0].prompt}]}),/重複/);
  assert.throws(()=>x.importBank(x.bank,{...pack,sources:[{...ref,url:'javascript:alert(1)'}]}),/HTTPS/);
  assert.throws(()=>x.buildBank({...x.args,questions:[q],sources:[ref]}),/公開区分/);
  const scored=x.scoreExam(snapshot,start+2000,false);
  const refreshed=x.makeExam(additional,x.subjects[1],snapshot,start+3000,'two',seeded(2));
  assert.equal(scored.bankVersion,x.bank.version);
  assert.notEqual(refreshed.bankVersion,scored.bankVersion);
  const summary=x.summarize([scored]);
  assert.equal(summary.answered,0);
  assert.equal(summary.five,0);
  assert.equal(summary.questions.size,25);
  assert.equal(x.summarize([]).five,null);
});

test('CBT numeric solutions independently match all bundled calculation questions',async()=>{
  const x=await fixture();
  const expected={
    'af-006':720/3.6/320,'af-014':5e6*12e-4/1000,'af-017':900*15/45,'af-024':(250*2+150*6)/400,
    'el-001':28/14,'el-002':1/(1/6+1/3),'el-003':10*.12,'el-004':24*4,'el-005':5+2,'el-006':150*240/120,
    'el-008':1/(2.5/1000),'el-009':141.4/Math.SQRT2,'el-010':115*40/200,'el-019':4*3,
    'te-003':350/70,'te-004':1440/80,'te-005':60*(450-220)/1000
  };
  const calculations=x.bank.questions.filter(q=>q.calculation);
  assert.equal(calculations.length,Object.keys(expected).length);
  for(const q of calculations){
    const value=Number(q.choices.find(c=>c.id===q.correctChoiceId).text.match(/\d+(?:\.\d+)?/)[0]);
    assert.ok(Math.abs(value-expected[q.questionId])<.03,q.questionId);
    assert.ok(q.calculation.intermediate&&q.calculation.conversion);
  }
});

test('CBT archive index separates checked keys from current-law approval and tracks the official correction',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../docs/examination/PAST_EXAM_INDEX.csv'),'utf8');
  const rows=source.trim().split(/\r?\n/).slice(1);
  assert.equal(rows.length,190);
  assert.equal(rows.filter(row=>row.includes('NOT_RECONCILED')).length,35);
  assert.equal(rows.filter(row=>row.includes('CURRENT_SAME')).length,5);
  const corrected=rows.filter(row=>row.includes('OFFICIAL_KEY_CORRECTED'));
  assert.equal(corrected.length,1);
  assert.match(corrected[0],/^2023-07,T1AX102370,M30,23,.*?,3,https:\/\//);
});
