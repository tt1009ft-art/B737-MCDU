import { acceptedChoiceIds, distinctQuestions, subjects, validOfficialPolicy } from './question-bank.mjs';

export const targetScore = 70;
export const remainingSeconds = (session, now) => Math.max(0, Math.ceil((session.deadline - now) / 1000));
export const emptyExamData = () => ({ schema: 1, active: null, history: [], privateBank: null, privateRevision: 0, screen: { name: 'subjects' } });

export function shuffled(items, random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function stratified(groups, count, blueprint, random) {
  const available = shuffled(groups, random).map(group => shuffled(group, random));
  if (!blueprint?.topicWeights) {
    // Systematic sampling with a random start gives even a one-question topic a chance.
    // Choose a representative before sorting so duplicates cannot inflate a topic's quota.
    const pool = available.map(([q]) => q).sort((a, b) => a.topic < b.topic ? -1 : a.topic > b.topic ? 1 : 0);
    const offset = random();
    return Array.from({ length: count }, (_, i) => pool[Math.floor((offset + i) * pool.length / count)]);
  }
  const frequencies = new Map();
  for (const [q] of available) frequencies.set(q.topic, (frequencies.get(q.topic) ?? 0) + 1);
  const served = new Map();
  const selected = [];
  for (let i = 0; i < count; i++) {
    let best = -Infinity, chosen = null, groupIndex = 0;
    available.forEach((group, index) => {
      for (const q of group) {
        const weight = blueprint?.topicWeights?.[q.topic] ?? (frequencies.get(q.topic) ?? 0) / groups.length;
        const priority = weight * (i + 1) - (served.get(q.topic) ?? 0);
        if (priority > best) { best = priority; chosen = q; groupIndex = index; }
      }
    });
    selected.push(chosen);
    served.set(chosen.topic, (served.get(chosen.topic) ?? 0) + 1);
    available.splice(groupIndex, 1);
  }
  return selected;
}

export function makeExam(bank, subject, previous, now, examId, random = Math.random) {
  const groups = distinctQuestions(bank.questions.filter(q => q.subject === subject.id));
  if (groups.length < subject.count) throw new Error('出題可能な承認済み問題が不足しています。');
  const blueprint = bank.blueprints[subject.id];
  const sample = stratified(groups, subject.count, blueprint, random);
  const used = new Set(previous?.questions.map(q => q.questionId) ?? []);
  if (sample.every(q => used.has(q.questionId))) {
    const indexes = new Map(sample.map((q, index) => [q.id, index]));
    const replaceable = shuffled(groups.filter(group => group.some(q => !used.has(q.id))), random);
    if (replaceable.length) {
      const group = replaceable[0];
      const next = shuffled(group.filter(q => !used.has(q.id)), random)[0];
      const current = group.find(q => indexes.has(q.id));
      const sameTopic = sample.findIndex(q => q.topic === next.topic);
      const index = current ? indexes.get(current.id) : Math.max(0, sameTopic);
      sample[index] = next;
    }
  }
  return { id: examId, subject: subject.id, bankVersion: bank.version, format: 'CBT-610', scoringVersion: 2, pointsPerQuestion: subject.points,
    repeatedSet: sample.every(q => used.has(q.questionId)), startedAt: now, deadline: now + subject.seconds * 1000,
    questions: structuredClone(shuffled(sample, random)), answers: {}, flags: [], index: 0 };
}

export function earnsCredit(question, answer) {
  const key = question.officialKey;
  if (key?.policy === 'ALL_CANDIDATES_CREDIT') return key.creditUnanswered === true;
  if (answer === undefined) return key?.policy === 'ALL_CHOICES_ACCEPTED' && key.creditUnanswered === true;
  return acceptedChoiceIds(question).includes(answer);
}

export function answerResult(session, question) {
  const answer = Object.hasOwn(session.answers, question.questionId) ? session.answers[question.questionId] : undefined;
  const blank = answer === undefined;
  const correct = !blank && earnsCredit(question, answer);
  const credited = correct || (blank && session.scoringVersion !== 2 && earnsCredit(question, answer));
  const points = session.pointsPerQuestion ?? 100 / session.questions.length;
  return { answer, status: blank ? 'unanswered' : correct ? 'correct' : 'incorrect', points, earned: credited ? points : 0 };
}

export function scoreExam(session, now, timedOut) {
  const topics = new Map();
  const subject = subjects.find(s => s.id === session.subject);
  const ids = new Set(session.questions.map(q => q.questionId));
  if (session.scoringVersion === 2 && (!subject || ids.size !== subject.count ||
      session.questions.length !== subject.count || session.pointsPerQuestion !== subject.points ||
      Object.keys(session.answers).some(id => !ids.has(id)))) throw new Error('試験の出題数または解答記録が一致しません。');
  let correct = 0, incorrect = 0, unanswered = 0, credited = 0;
  for (const q of session.questions) {
    if (session.scoringVersion === 2 && (!q.officialKey?.verified || !validOfficialPolicy(q.officialKey, q.choices) ||
        (Object.hasOwn(session.answers, q.questionId) && !q.choices.some(choice => choice.id === session.answers[q.questionId])))) {
      throw new Error(`採点用の公式正答または選択値が無効です (${q.questionId})。`);
    }
    const topic = topics.get(q.topic) ?? { name: q.topic, count: 0, correct: 0 };
    topic.count++;
    const detail = answerResult(session, q);
    if (detail.status === 'unanswered') unanswered++;
    else if (detail.status === 'correct') { correct++; topic.correct++; }
    else incorrect++;
    if (detail.earned > 0) credited++;
    topics.set(q.topic, topic);
  }
  const endedAt = timedOut ? session.deadline : now;
  const score = Math.round(credited * (session.pointsPerQuestion ?? 100 / session.questions.length));
  return { ...session, score, correct, incorrect, unanswered, creditedUnanswered: credited - correct,
    topics: [...topics.values()], targetScore, endedAt,
    elapsedSeconds: Math.max(0, Math.floor((endedAt - session.startedAt) / 1000)), timedOut };
}

export const missing = session => session.questions.flatMap((q, index) => Object.hasOwn(session.answers, q.questionId) ? [] : [index]);

function finish(data, session, now, timedOut) {
  const result = scoreExam(session, now, timedOut);
  data.history.push(result);
  data.active = null;
  data.screen = { name: 'result', resultId: result.id };
  return true;
}

export function updateExam(data, command, now) {
  const active = data.active;
  // The IndexedDB write transaction applies expiration before any input or manual submission.
  if (active && now >= active.deadline) return finish(data, active, now, true);
  switch (command.type) {
    case 'start':
      if (active || (command.revision !== undefined && command.revision !== data.privateRevision) || data.history.some(result => result.id === command.session.id)) return false;
      data.active = command.session;
      data.screen = { name: 'exam' };
      return true;
    case 'answer': {
      if (!active || active.id !== command.id) return false;
      const question = active.questions.find(q => q.questionId === command.questionId);
      if (!question?.choices.some(c => c.id === command.choiceId)) return false;
      active.answers[question.questionId] = command.choiceId;
      return true;
    }
    case 'flag':
      if (!active || active.id !== command.id || !active.questions.some(q => q.questionId === command.questionId)) return false;
      active.flags = active.flags.includes(command.questionId) ? active.flags.filter(id => id !== command.questionId) : [...active.flags, command.questionId];
      return true;
    case 'jump':
      if (!active || active.id !== command.id || !Number.isInteger(command.index) || !active.questions[command.index]) return false;
      active.index = command.index;
      data.screen = { name: 'exam' };
      return true;
    case 'confirm':
      if (!active || active.id !== command.id) return false;
      data.screen = { name: 'confirm' };
      return true;
    case 'submit':
      if (!active || data.screen.name !== 'confirm' || active.id !== command.id) return false;
      return finish(data, active, now, false);
    case 'subjects':
      if (active) return false;
      data.screen = { name: 'subjects' };
      return true;
    case 'review':
      if (active || !data.history.some(result => result.id === command.resultId)) return false;
      data.screen = { name: 'review', resultId: command.resultId };
      return true;
    case 'result':
      if (active || !data.history.some(result => result.id === command.resultId)) return false;
      data.screen = { name: 'result', resultId: command.resultId };
      return true;
    case 'import':
      if (active || command.revision !== (data.privateRevision ?? 0)) return false;
      if (data.privateBank && data.privateBank.schemaVersion !== 2) data.legacyPrivateBank = data.privateBank;
      if (command.bundle && data.privateBank?.version === command.bundle.version &&
          JSON.stringify(command.bundle) === JSON.stringify(data.privateBank)) return false;
      data.privateBank = command.bundle;
      data.privateRevision = (data.privateRevision ?? 0) + 1;
      return true;
    default: return false;
  }
}

export function summarize(history) {
  const recent = [...history].sort((a, b) => b.endedAt - a.endedAt);
  const topics = new Map(), questions = new Map();
  for (const exam of recent) {
    for (const q of exam.questions) {
      const answer = exam.answers[q.questionId];
      for (const [bucket, id] of [[topics, q.topic], [questions, q.questionId]]) {
        const counts = bucket.get(id) ?? { served: 0, answered: 0, correct: 0, incorrect: 0, flagged: false };
        counts.served++;
        if (answer !== undefined) counts.answered++;
        if (answer !== undefined && earnsCredit(q, answer)) counts.correct++;
        else if (answer !== undefined) counts.incorrect++;
        counts.flagged ||= exam.flags.includes(q.questionId);
        bucket.set(id, counts);
      }
    }
  }
  const average = (items, field) => items.length ? items.reduce((sum, item) => sum + item[field], 0) / items.length : null;
  return { recent, topics, questions, last: recent[0]?.score ?? null, best: recent.length ? Math.max(...recent.map(x => x.score)) : null,
    five: average(recent.slice(0, 5), 'score'), average: average(recent, 'score'), elapsed: average(recent, 'elapsedSeconds'),
    answered: recent.reduce((n, x) => n + x.correct + x.incorrect, 0), correct: recent.reduce((n, x) => n + x.correct, 0),
    incorrect: recent.reduce((n, x) => n + x.incorrect, 0) };
}
