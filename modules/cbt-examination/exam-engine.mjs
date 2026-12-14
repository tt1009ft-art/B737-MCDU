import { eligible, snapshotQuestion } from './question-bank.mjs';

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

function stratified(pool, count, blueprint, random) {
  const groups = new Map();
  for (const q of shuffled(pool, random)) {
    if (!groups.has(q.topic)) groups.set(q.topic, []);
    groups.get(q.topic).push(q);
  }
  const desired = new Map(Object.entries(blueprint?.topicWeights ?? {}));
  const density = new Map([...groups].map(([topic, questions]) => [topic, desired.get(topic) ?? questions.length / pool.length]));
  const difficultyWeights = blueprint?.difficultyWeights ?? { BASIC: .3, STANDARD: .55, ADVANCED: .15 };
  const difficultyCounts = new Map(), topicCounts = new Map();
  const selected = [];
  while (selected.length < count) {
    let choice = null;
    let best = -Infinity;
    for (const [topic, candidates] of groups) {
      const priority = (density.get(topic) * (selected.length + 1) - (topicCounts.get(topic) ?? 0));
      for (const q of candidates) {
        const difficulty = (difficultyWeights[q.difficulty] ?? 0) * (selected.length + 1) - (difficultyCounts.get(q.difficulty) ?? 0);
        const weight = priority + difficulty * .35;
        if (weight > best) { best = weight; choice = q; }
      }
    }
    selected.push(choice);
    const candidates = groups.get(choice.topic);
    candidates.splice(candidates.indexOf(choice), 1);
    topicCounts.set(choice.topic, (topicCounts.get(choice.topic) ?? 0) + 1);
    difficultyCounts.set(choice.difficulty, (difficultyCounts.get(choice.difficulty) ?? 0) + 1);
  }
  return selected;
}

export function makeExam(bank, subject, previous, now, examId, random = Math.random) {
  const pool = bank.questions.filter(q => q.subject === subject.id && eligible(q, bank));
  if (pool.length < subject.count) throw new Error('出題可能な承認済み問題が不足しています。');
  const blueprint = bank.blueprints[subject.id];
  let sample = stratified(pool, subject.count, blueprint, random);
  const used = new Set(previous?.questions.map(q => q.questionId) ?? []);
  if (sample.every(q => used.has(q.questionId)) && pool.length > subject.count) {
    const alternatives = shuffled(pool.filter(q => !used.has(q.questionId)), random);
    const candidate = alternatives.find(q => sample.some(item => item.topic === q.topic && item.difficulty === q.difficulty)) ?? alternatives[0];
    let index = sample.findIndex(q => q.topic === candidate.topic && q.difficulty === candidate.difficulty);
    if (index < 0) index = sample.findIndex(q => q.topic === candidate.topic);
    if (index < 0) index = sample.length - 1;
    sample[index] = candidate;
  }
  const questions = shuffled(sample, random).map(q => {
    const stored = snapshotQuestion(q, bank);
    if (q.shuffleAllowed) stored.choices = shuffled(stored.choices, random);
    return stored;
  });
  return { id: examId, subject: subject.id, bankVersion: bank.version, startedAt: now,
    deadline: now + subject.seconds * 1000, questions, answers: {}, flags: [], index: 0 };
}

export function scoreExam(session, now, timedOut) {
  const topics = new Map();
  let correct = 0, incorrect = 0, unanswered = 0;
  for (const q of session.questions) {
    const topic = topics.get(q.topic) ?? { name: q.topic, count: 0, correct: 0 };
    topic.count++;
    const answer = session.answers[q.questionId];
    if (answer === q.correctChoiceId) { correct++; topic.correct++; }
    else if (answer === undefined) unanswered++;
    else incorrect++;
    topics.set(q.topic, topic);
  }
  const endedAt = timedOut ? session.deadline : now;
  const score = Math.round(correct * 100 / session.questions.length);
  return { ...session, score, correct, incorrect, unanswered, topics: [...topics.values()], targetScore,
    endedAt, elapsedSeconds: Math.max(0, Math.floor((endedAt - session.startedAt) / 1000)), timedOut };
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
      if (active || data.history.some(result => result.id === command.session.id)) return false;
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
      if (!active || data.screen.name !== 'confirm' || active.id !== command.id || missing(active).length) return false;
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
      if (active) return false;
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
        if (answer === q.correctChoiceId) counts.correct++;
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
