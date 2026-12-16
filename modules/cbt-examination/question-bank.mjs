import { prepareExplanations, withExplanation } from './explanations.mjs';

export const schemaVersion = 2;
export const qualification = '一等航空整備士（飛行機）';
export const subjects = Object.freeze([
  { id: 'aviation-law', name: '航空法規', tableCode: 'M1', subjectCode: '04', count: 20, seconds: 2400, points: 5 },
  { id: 'airframe', name: '機体', tableCode: 'M3', subjectCode: '09', count: 25, seconds: 4800, points: 4 },
  { id: 'electrical-equipment', name: '電気装備品', tableCode: 'M30', subjectCode: '10', count: 25, seconds: 4800, points: 4 },
  { id: 'turbine-engine', name: 'タービン発動機', tableCode: 'M16', subjectCode: '17', count: 25, seconds: 4800, points: 4 }
]);
const root = new URL('../../data/cbt/', import.meta.url);
const explanationHolds = new Set(['HOLD_EVIDENCE_MISSING', 'HOLD_EXPLANATION_REVIEW', 'HOLD_EXPLANATION_CONFLICT']);
const byCode = new Map(subjects.map(subject => [subject.tableCode, subject]));
const text = value => typeof value === 'string' && value.trim().length > 0;
const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const month = value => typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
const within = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;
const normalized = value => value.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
export const normalizeTableCode = value => typeof value === 'string'
  ? value.normalize('NFKC').toUpperCase().replace(/\s+/g, '').replace(/^M0+(?=\d)/, 'M') : '';
export const questionId = (period, code, number) => `${period}:${code}:Q${String(number).padStart(3, '0')}`;

function index(rows, key) {
  if (!Array.isArray(rows)) throw new Error('公式過去問バンクの形式が無効です。');
  const result = new Map();
  for (const row of rows) {
    if (!row || !text(row[key]) || result.has(row[key])) throw new Error('台帳に欠落または重複があります。');
    result.set(row[key], row);
  }
  return result;
}

function permitted(record, context) {
  return (record?.publicationPermission === 'PUBLIC_LICENSED' && text(record.permissionRecord)) ||
    (context === 'local' && record?.publicationPermission === 'PRIVATE_ONLY' && text(record.permissionRecord));
}

function spansValid(spans, source, low = 1, high = source.pdfPages) {
  return Array.isArray(spans) && spans.length > 0 && spans.every(span =>
    span?.sourceId === source.sourceId && within(span.pdfPage, low, high) &&
    (span.printedPageLabel === null || text(span.printedPageLabel)) &&
    (span.bbox === undefined || (Array.isArray(span.bbox) && span.bbox.length === 4 &&
      span.bbox.every(n => Number.isFinite(n) && n >= 0) && span.bbox[2] > span.bbox[0] && span.bbox[3] > span.bbox[1])));
}

export function acceptedChoiceIds(q) {
  const key = q.officialKey;
  if (!key) return [q.correctChoiceId]; // Historical snapshots from v6.0.x
  if (key.policy === 'ALL_CHOICES_ACCEPTED') return q.choices.map(c => c.id);
  return key.acceptedChoiceIds;
}

function literalChoiceNumber(value) {
  const match = /^\(([0-9]+)\)$|^([0-9]+)\.?$/.exec(normalized(value));
  return match ? Number(match[1] ?? match[2]) : null;
}

export function validOfficialPolicy(key, choices) {
  if (!Array.isArray(choices) || choices.length < 2 || !choices.every(choice => text(choice?.id)) || !text(key?.rawCellText)) return false;
  const ids = choices.map(choice => choice.id);
  if (new Set(ids).size !== ids.length) return false;
  const accepted = key?.acceptedChoiceIds;
  if (!Array.isArray(accepted) || new Set(accepted).size !== accepted.length || !accepted.every(id => ids.includes(id))) return false;
  switch (key.policy) {
    case 'SINGLE': {
      if (accepted.length !== 1) return false;
      const cellNumber = literalChoiceNumber(key.rawCellText);
      const choice = choices.find(option => option.id === accepted[0]);
      const choiceNumber = literalChoiceNumber(choice.originalNumber ?? choice.number ?? '');
      return cellNumber === null || choiceNumber === null || cellNumber === choiceNumber || text(key.correctionNote);
    }
    case 'ANY_OF': return accepted.length >= 2;
    case 'ALL_CHOICES_ACCEPTED': return accepted.length === ids.length && typeof key.creditUnanswered === 'boolean' && text(key.correctionNote);
    case 'ALL_CANDIDATES_CREDIT': return accepted.length === 0 && text(key.correctionNote) && key.creditUnanswered === true;
    default: return false;
  }
}

function evidenceValid(entry, sources, context) {
  const file = sources.get(entry?.sourceId);
  return file?.kind === 'BLUEBOOK' && permitted(file, context) && entry.reviewStatus === 'VERIFIED' &&
    entry.bookTitle === file.bookTitle && entry.edition === file.edition && text(entry.bookTitle) && text(entry.edition) &&
    text(entry.chapter) && text(entry.section) && text(entry.claim) && text(entry.evidenceSummary) && text(entry.locator) &&
    within(entry.pdfPage, 1, file.pdfPages) && (entry.printedPage === null || text(entry.printedPage)) &&
    Array.isArray(file.reviewedPages) && file.reviewedPages.some(page =>
      page?.pdfPage === entry.pdfPage && page.printedPage === entry.printedPage);
}

function hasEvidence(ids, evidence) {
  return Array.isArray(ids) && ids.length > 0 && ids.every(id => evidence.has(id));
}

function checkQuestion(q, manifest, sources, context, historical) {
  const subject = byCode.get(q.tableCode);
  const file = sources.get(q.questionSourceId);
  const key = q.officialKey;
  const answer = sources.get(key?.answerSourceId);
  const approval = q.validation;
  if (!subject || q.subjectCode !== subject.subjectCode || normalizeTableCode(q.rawTableCode) !== q.tableCode ||
      q.qualification !== qualification || !month(q.examPeriodISO) || !text(q.examPeriodRaw) ||
      !within(q.originalQuestionNumber, 1, subject.count) ||
      q.id !== questionId(q.examPeriodISO, q.tableCode, q.originalQuestionNumber) ||
      !file || file.kind !== 'QUESTION_PDF' || file.examPeriodISO !== q.examPeriodISO || file.examPeriodRaw !== q.examPeriodRaw ||
      !permitted(file, context) || file.userSupplied !== true || !Array.isArray(file.sections)) return false;
  const section = file.sections.find(item => item?.rawTableCode === q.rawTableCode &&
    item.qualification === qualification && item.subjectCode === q.subjectCode &&
    within(item.startPage, 1, file.pdfPages) && within(item.endPage, item.startPage, file.pdfPages));
  if (!section || !spansValid(q.sourceSpans, file, section.startPage, section.endPage) ||
      !answer || answer.kind !== 'ANSWER_PDF' || answer.userSupplied !== true || !permitted(answer, context) ||
      answer.examPeriodISO !== q.examPeriodISO || answer.examPeriodRaw !== q.examPeriodRaw || key.sourceRevision !== answer.revisionLabel ||
      key.answerTableCode !== q.tableCode || key.answerRowNumber !== q.originalQuestionNumber || key.verified !== true ||
      !within(key.answerPdfPage, 1, answer.pdfPages) || !answer.answerTables?.some(table =>
        table?.pdfPage === key.answerPdfPage && Array.isArray(table.tableCodes) && table.tableCodes.includes(q.tableCode)) || !text(key.rawCellText)) return false;
  if (!approval || approval.reviewStatus !== 'APPROVED' || !Array.isArray(approval.holdReasons) ||
      approval.holdReasons.some(reason => !explanationHolds.has(reason)) ||
      !['qualificationVerified','originalVerified','answerVerified'].every(field => approval[field] === true) ||
      !text(approval.reviewer) || !Number.isFinite(Date.parse(approval.verifiedAt)) ||
      (historical ? subject.tableCode !== 'M1' || approval.legalStatus !== 'HISTORICAL_ONLY' || !text(approval.legalCheck) :
        subject.tableCode === 'M1' ? approval.legalStatus !== 'CURRENT_VERIFIED' || !text(approval.legalAsOf) :
        !['CURRENT_VERIFIED','NOT_APPLICABLE'].includes(approval.legalStatus)) ||
      (context === 'public' ? approval.authorizedForDistribution !== true : approval.authorizedForLocalUse !== true)) return false;
  if (!manifest.has(q.id) || !text(q.originalText) || !hash(q.originalTextHash) || !text(q.duplicateGroupId) ||
      !text(q.topic) || !text(q.subtopic) || !Array.isArray(q.originalChoices) || q.originalChoices.length < 2 ||
      !q.originalChoices.every(c => text(c?.id) && text(c.originalNumber) && text(c.originalText) &&
        spansValid(c.sourceSpans, file, section.startPage, section.endPage)) ||
      !Array.isArray(q.originalFigureRefs) || (q.originalFigureRefs.length > 0 &&
        !spansValid(q.originalFigureRefs, file, section.startPage, section.endPage))) return false;
  const ids = q.originalChoices.map(c => c.id);
  if (new Set(ids).size !== ids.length || new Set(q.originalChoices.map(c => normalized(c.originalNumber))).size !== ids.length ||
      !validOfficialPolicy(key, q.originalChoices)) return false;
  return Array.isArray(q.originalImages) && q.originalImages.length === q.originalFigureRefs.length &&
    q.originalImages.every((img, i) => text(img?.alt) && img.pdfPage === q.originalFigureRefs[i].pdfPage &&
      typeof img.src === 'string' && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(img.src));
}

function reviewedExplanation(q, evidence) {
  const { validation, explanation, officialKey } = q;
  if (validation.evidenceVerified !== true || validation.explanationVerified !== true ||
      validation.holdReasons.some(reason => explanationHolds.has(reason))) return null;
  const ids = q.originalChoices.map(choice => choice.id);
  if (!text(explanation?.summary) || !hasEvidence(explanation.evidenceIds, evidence) ||
      !Array.isArray(explanation.choices) || explanation.choices.length !== ids.length || !ids.every(id => explanation.choices.some(item =>
        item?.choiceId === id && text(item.reasoning) && hasEvidence(item.evidenceIds, evidence) &&
        ['TRUE','FALSE','CONDITIONAL','NOT_APPLICABLE'].includes(item.statementTruth) &&
        item.isOfficiallyAccepted === officialKey.acceptedChoiceIds.includes(id)))) return null;
  if (explanation.statementExplanations !== undefined && (!Array.isArray(explanation.statementExplanations) ||
      !explanation.statementExplanations.every(item => text(item?.originalStatementLabel) && text(item.truth) &&
        text(item.reasoning) && hasEvidence(item.evidenceIds, evidence)))) return null;
  return explanation;
}

function prepare(q, sources, evidence) {
  const explanation = reviewedExplanation(q, evidence);
  const evidenceIds = explanation ? new Set([
    ...explanation.evidenceIds, ...explanation.choices.flatMap(item => item.evidenceIds),
    ...(explanation.statementExplanations ?? []).flatMap(item => item.evidenceIds)
  ]) : [];
  const choices = q.originalChoices.map(choice => ({ id: choice.id, number: choice.originalNumber, text: choice.originalText }));
  const questionFile = sources.get(q.questionSourceId);
  const answerFile = sources.get(q.officialKey.answerSourceId);
  return {
    ...q, questionId: q.id, subject: byCode.get(q.tableCode).id, prompt: q.originalText, choices, explanation,
    duplicateFingerprint: normalized(q.originalText) + '\u0000' + choices.map(c => normalized(c.text)).sort().join('\u0000'),
    references: [...evidenceIds].map(id => evidence.get(id)),
    questionSource: questionFile.originalFilename, questionSourceUrl: questionFile.sourceUrl, questionSourceSha256: questionFile.sha256,
    answerSource: answerFile.originalFilename, answerSourceUrl: answerFile.sourceUrl
  };
}

export async function buildBank(bundle, context = 'public', baseline = null) {
  if (bundle?.schemaVersion !== schemaVersion || !text(bundle.version) || !Array.isArray(bundle.approvedManifest) ||
      !bundle.approvedManifest.every(text) || !Array.isArray(bundle.questions) || bundle.questions.length > 5000) {
    throw new Error('CBT-610の承認済み問題バンクJSONを指定してください。');
  }
  const manifest = new Set(bundle.approvedManifest);
  if (manifest.size !== bundle.approvedManifest.length) throw new Error('承認一覧に重複があります。');
  const sources = index(bundle.sources, 'sourceId');
  for (const [id, source] of sources) {
    const prior = baseline?.sources.get(id);
    if (!text(source.originalFilename) || !hash(source.sha256) || !within(source.pdfPages, 1, 100000) ||
        !text(source.revisionLabel) || (prior && (prior.sha256 !== source.sha256 || prior.kind !== source.kind))) {
      throw new Error(`出典台帳が無効です (${id})。`);
    }
  }
  const evidenceRows = bundle.evidence ?? [];
  const evidence = new Map([...index(evidenceRows, 'evidenceId')].filter(([, item]) => evidenceValid(item, sources, context)));
  const candidates = index(bundle.questions, 'id');
  if (context === 'public' && (candidates.size !== manifest.size || evidence.size !== evidenceRows.length ||
      [...sources.values()].some(source => !permitted(source, context)))) {
    throw new Error('公開バンクには承認済みの問題だけを収録できます。');
  }
  const archive = index(bundle.historicalQuestions ?? [], 'id');
  if (archive.size > 5000 || [...archive.keys()].some(id => candidates.has(id))) {
    throw new Error('復習専用の問題一覧が無効です。');
  }
  async function validate(id, q, allowed, historical) {
    if (!q || !checkQuestion(q, allowed, sources, context, historical)) throw new Error(`出題条件を確認できません (${id})。`);
    const raw = new TextEncoder().encode(JSON.stringify([q.originalText, q.originalChoices.map(c => [c.originalNumber, c.originalText])]));
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', raw));
    const digest = [...bytes].map(value => value.toString(16).padStart(2, '0')).join('');
    if (digest !== q.originalTextHash) throw new Error(`原文の照合値が一致しません (${id})。`);
    return prepare(q, sources, evidence);
  }
  const questions = await Promise.all([...manifest].map(id => validate(id, candidates.get(id), manifest, false)));
  // Archived law items can only be accessed from practice, never from an exam pool.
  const historicalQuestions = await Promise.all([...archive].map(([id, q]) => validate(id, q, archive, true)));
  return { version: bundle.version, questions, historicalQuestions, sources, evidence, candidateCounts: bundle.candidateCounts ?? {},
    blueprints: bundle.blueprints ?? {} };
}

export function distinctQuestions(questions) {
  const groups = new Map();
  const fingerprints = new Map();
  const parent = questions.map((_, i) => i);
  function rootOf(i) {
    while (parent[i] !== i) i = parent[i];
    return i;
  }
  questions.forEach((q, i) => {
    for (const [map, value] of [[groups, q.duplicateGroupId], [fingerprints, q.duplicateFingerprint]]) {
      if (map.has(value)) parent[rootOf(i)] = rootOf(map.get(value));
      else map.set(value, i);
    }
  });
  const result = new Map();
  questions.forEach((q, i) => {
    const group = rootOf(i);
    if (!result.has(group)) result.set(group, []);
    result.get(group).push(q);
  });
  return [...result.values()];
}

export async function importBank(base, json) {
  const local = await buildBank(json, 'local', base);
  const localIds = new Set(local.questions.map(q => q.id));
  return { ...base, version: `${base.version} + ${local.version}`,
    questions: [...base.questions.filter(q => !localIds.has(q.id)), ...local.questions.map(q => withExplanation(q, base.explanations))] };
}

export async function loadBank() {
  const response = await fetch(new URL('release.json', root));
  if (!response.ok) throw new Error(`問題バンクを取得できません (${response.status})。`);
  const bundle = await response.json();
  if (bundle.version !== '6.3.7') throw new Error('画面と問題バンクの版が一致しません。');
  const bank = await buildBank(bundle);
  try {
    const response = await fetch(new URL('explanations.json', root));
    if (!response.ok) throw new Error('解説台帳を取得できません。');
    const explanations = prepareExplanations(await response.json());
    const attach = q => withExplanation(q, explanations);
    return { ...bank, explanations, questions: bank.questions.map(attach),
      historicalQuestions: bank.historicalQuestions.map(attach) };
  } catch {
    return { ...bank, explanationUnavailable: true };
  }
}
