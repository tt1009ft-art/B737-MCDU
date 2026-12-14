export const subjects = Object.freeze([
  { id: 'aviation-law', name: '航空法規', count: 20, seconds: 2400, targetBank: 400 },
  { id: 'airframe', name: '機体', count: 25, seconds: 4800, targetBank: 600 },
  { id: 'electrical-equipment', name: '電気装備品', count: 25, seconds: 4800, targetBank: 600 },
  { id: 'turbine-engine', name: 'タービン発動機', count: 25, seconds: 4800, targetBank: 600 }
]);
const statuses = ['DRAFT', 'SOURCE_CHECKED', 'ANSWER_VERIFIED', 'APPROVED'];
const types = ['OFFICIAL_PAST_QUESTION', 'ORIGINAL_PRACTICE', 'CALCULATION_VARIANT'];
const permissions = ['PUBLIC_ORIGINAL', 'PUBLIC_LICENSED', 'PRIVATE_ONLY', 'UNVERIFIED'];
const calculationFields = ['given', 'required', 'formula', 'conversion', 'substitution', 'intermediate', 'answer'];
const contentRoot = new URL('../../data/examination/', import.meta.url);
const maxPrivateQuestions = 5000;
const id = value => typeof value === 'string' && /^[a-z0-9][a-z0-9._-]{0,79}$/i.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 16000;
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const examDate = value => date(value) || (typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value));
const key = item => item.prompt.normalize('NFKC').replace(/\s+/g, '').toLowerCase();

function isSafeSourceUrl(value) {
  if (!text(value) || !value.startsWith('https://')) return false;
  try { return Boolean(new URL(value).hostname); } catch { return false; }
}

function sourceMap(list) {
  const sources = new Map();
  for (const ref of list) {
    if (!id(ref.id) || sources.has(ref.id) || !text(ref.title) || !text(ref.publisher) || !['TECHNICAL','LAW','OFFICIAL_EXAM','OTHER'].includes(ref.kind)) {
      throw new Error('出典台帳に無効な行があります。');
    }
    if (ref.url !== null && !isSafeSourceUrl(ref.url)) {
      throw new Error('出典リンクはHTTPSで指定してください。');
    }
    sources.set(ref.id, ref);
  }
  return sources;
}

function checkQuestion(q, sources, figures) {
  if (!q || !id(q.questionId) || !subjects.some(s => s.id === q.subject) || !text(q.topic) || !text(q.subtopic) ||
      !['BASIC','STANDARD','ADVANCED'].includes(q.difficulty) || !types.includes(q.questionType) || !text(q.prompt) ||
      !statuses.includes(q.verificationStatus) || !permissions.includes(q.publicationPermission) || typeof q.shuffleAllowed !== 'boolean' ||
      !Array.isArray(q.choices) || q.choices.length < 2 || q.choices.length > 8 ||
      !q.choices.every(c => c && id(c.id) && text(c.text)) || new Set(q.choices.map(c => c.id)).size !== q.choices.length ||
      new Set(q.choices.map(c => c.text.normalize('NFKC').trim())).size !== q.choices.length ||
      !q.choices.some(c => c.id === q.correctChoiceId) || !text(q.explanation) ||
      !q.choiceExplanations || !q.choices.every(c => Object.hasOwn(q.choiceExplanations, c.id) && text(q.choiceExplanations[c.id])) ||
      !Array.isArray(q.sourceReferences) || !q.sourceReferences.length ||
      !q.sourceReferences.every(r => r && sources.has(r.sourceId) && text(r.locator)) ||
      (q.figureId !== null && !figures.has(q.figureId))) throw new Error(`問題書式が無効です (${q?.questionId ?? 'IDなし'})。`);
  const official = q.questionType === 'OFFICIAL_PAST_QUESTION';
  if (official ? !(examDate(q.officialExamDate) && id(q.examinationCode) && Number.isInteger(q.originalQuestionNumber) &&
      q.originalQuestionNumber > 0 && q.sourceReferences.some(r => sources.get(r.sourceId).kind === 'OFFICIAL_EXAM')) :
      (q.officialExamDate !== null || q.examinationCode !== null || q.originalQuestionNumber !== null)) {
    throw new Error(`公式過去問の識別情報を確認してください (${q.questionId})。`);
  }
  if (q.calculation !== null && !calculationFields.every(field => text(q.calculation[field]))) {
    throw new Error(`計算過程が不足しています (${q.questionId})。`);
  }
  if ((q.questionType === 'CALCULATION_VARIANT' && q.calculation === null) ||
      (q.legalRevisionDate !== null && !date(q.legalRevisionDate)) ||
      (q.officialChoiceId != null && !q.choices.some(c => c.id === q.officialChoiceId))) {
    throw new Error(`計算または法令の情報を確認してください (${q.questionId})。`);
  }
}

export function buildBank({ version, questions, sources, figures = [], blueprints = {}, privateBank = false }) {
  if (!id(version) || !Array.isArray(questions) || !Array.isArray(sources) || !Array.isArray(figures) ||
      (privateBank && (questions.length > maxPrivateQuestions || figures.length))) throw new Error('問題バンクの書式が無効です。');
  const registry = sourceMap(sources);
  const drawings = new Map(figures.map(f => {
    if (!id(f.id) || !/^figures\/[a-z0-9-]+\.svg$/.test(f.path) || !text(f.alt)) throw new Error('図の登録が無効です。');
    return [f.id, { src: new URL(f.path, contentRoot).href, alt: f.alt }];
  }));
  const byId = new Map(), prompts = new Set();
  for (const q of questions) {
    checkQuestion(q, registry, drawings);
    if (byId.has(q.questionId) || prompts.has(key(q))) throw new Error(`重複問題があります (${q.questionId})。`);
    if (!privateBank && !['PUBLIC_ORIGINAL','PUBLIC_LICENSED'].includes(q.publicationPermission)) {
      throw new Error(`同梱できる公開区分ではありません (${q.questionId})。`);
    }
    byId.set(q.questionId, q);
    prompts.add(key(q));
  }
  return { version, questions, sources: registry, figures: drawings, blueprints, byId };
}

export function eligible(question, bank) {
  if (question.verificationStatus !== 'APPROVED' || question.publicationPermission === 'UNVERIFIED') return false;
  if (question.subject !== 'aviation-law') return true;
  return question.currentLawVerified === true && date(question.legalRevisionDate) &&
    question.sourceReferences.some(r => bank.sources.get(r.sourceId)?.kind === 'LAW');
}

export function snapshotQuestion(q, bank) {
  return structuredClone({ ...q, references: q.sourceReferences.map(ref => ({ ...bank.sources.get(ref.sourceId), locator: ref.locator })),
    figure: bank.figures.get(q.figureId) ?? null });
}

export function importBank(base, json) {
  const local = buildBank({ ...json, figures: [], blueprints: {}, privateBank: true });
  const sources = new Map(base.sources);
  const byId = new Map(base.byId);
  const prompts = new Set(base.questions.map(key));
  for (const [sourceId, data] of local.sources) {
    if (sources.has(sourceId)) throw new Error(`出典IDが同梱バンクと重複しています (${sourceId})。`);
    sources.set(sourceId, data);
  }
  for (const q of local.questions) {
    if (byId.has(q.questionId) || prompts.has(key(q))) throw new Error(`同梱バンクと問題が重複しています (${q.questionId})。`);
    byId.set(q.questionId, q);
    prompts.add(key(q));
  }
  return { ...base, version: `${base.version} + ${local.version}`, sources, byId, questions: [...byId.values()] };
}

async function get(name) {
  const response = await fetch(new URL(name, contentRoot));
  if (!response.ok) throw new Error(`問題バンクを取得できません (${response.status})。`);
  return response.json();
}

export async function loadBank() {
  const [manifest, registry, blueprints, ...packs] = await Promise.all([
    get('manifest.json'), get('source-registry.json'), get('topic-blueprints.json'), ...subjects.map(subject => get(subject.id + '.json'))
  ]);
  const questions = packs.flatMap((pack, index) => {
    if (pack.version !== manifest.version || !Array.isArray(pack.questions) || pack.questions.some(q => q?.subject !== subjects[index].id)) {
      throw new Error('科目データと問題バンクの版が一致しません。');
    }
    return pack.questions;
  });
  return buildBank({ version: manifest.version, questions, sources: registry.sources, figures: manifest.figures, blueprints });
}
