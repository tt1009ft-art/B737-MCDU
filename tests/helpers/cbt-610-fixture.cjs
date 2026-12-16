const { createHash } = require('node:crypto');

const qualification = '一等航空整備士（飛行機）';
const sha = value => createHash('sha256').update(value).digest('hex');
const testImage = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==';

function officialFixture({ publicUse = false, withImage = false, choicesCount = 4 } = {}) {
  const permission = { publicationPermission: publicUse ? 'PUBLIC_LICENSED' : 'PRIVATE_ONLY', permissionRecord: 'TEST ONLY' };
  const sources = [], questions = [];
  for (const period of ['2017-07', '2017-11']) {
    const sectionCodes = { M1: '04', M3: '09', M16: '17', M30: '10' };
    const id = type => period + ':' + type;
    const info = { examPeriodISO: period, examPeriodRaw: period, pdfPages: 20, userSupplied: true, ...permission };
    const questionFile = { ...info, kind: 'QUESTION_PDF', sourceId: id('question'), originalFilename: 'TEST-question.pdf',
      sha256: sha(id('question')), revisionLabel: 'fixture-a', sections: Object.entries(sectionCodes).map(([code, subjectCode]) => ({
        rawTableCode: code === 'M1' ? 'Ｍ０１' : code, subjectCode, qualification, startPage: 1, endPage: 20
      })) };
    const answer = { ...info, kind: 'ANSWER_PDF', sourceId: id('answer'), originalFilename: 'TEST-answer.pdf',
      sha256: sha(id('answer')), revisionLabel: 'fixture-correction', answerTables: [{ pdfPage: 2, tableCodes: Object.keys(sectionCodes) }] };
    sources.push(questionFile, answer);
    for (const [tableCode, subjectCode] of Object.entries(sectionCodes)) {
      for (let n = 1; n <= (period === '2017-11' ? 1 : tableCode === 'M1' ? 20 : 25); n++) {
        const questionId = `${period}:${tableCode}:Q${String(n).padStart(3, '0')}`;
        const spans = [{ sourceId: questionFile.sourceId, pdfPage: 2, printedPageLabel: '- 2/20 -' }];
        const originalText = 'TEST-ONLY ' + questionId;
        const originalChoices = Array.from({ length: choicesCount }, (_, i) => ({
          id: 'abcdef'[i], originalNumber: `（${i + 1}）`, originalText: 'TEST-CHOICE ' + i, sourceSpans: spans
        }));
        questions.push({ id: questionId, examPeriodISO: period, examPeriodRaw: period, tableCode,
          rawTableCode: tableCode === 'M1' ? 'Ｍ０１' : tableCode, subjectCode, qualification, originalQuestionNumber: n,
          questionSourceId: questionFile.sourceId, sourceSpans: spans, originalText, originalChoices,
          originalTextHash: sha(JSON.stringify([originalText, originalChoices.map(c => [c.originalNumber, c.originalText])])),
          originalFigureRefs: withImage ? spans : [], originalImages: withImage ? [{ src: testImage, alt: 'TEST image', pdfPage: 2 }] : [],
          duplicateGroupId: questionId, topic: n % 2 ? 'TEST TOPIC A' : 'TEST TOPIC B', subtopic: 'TEST SUBTOPIC',
          officialKey: { answerSourceId: answer.sourceId, answerPdfPage: 2, answerTableCode: tableCode, answerRowNumber: n,
            acceptedChoiceIds: ['a'], rawCellText: '1', policy: 'SINGLE', sourceRevision: answer.revisionLabel, verified: true },
          explanation: { summary: 'TEST explanation', evidenceIds: ['test-page'],
            choices: originalChoices.map(c => ({ choiceId: c.id, statementTruth: c.id === 'a' ? 'TRUE' : 'FALSE',
              isOfficiallyAccepted: c.id === 'a', reasoning: 'TEST reasoning', evidenceIds: ['test-page'] })) },
          validation: { qualificationVerified: true, originalVerified: true, answerVerified: true, evidenceVerified: true,
            explanationVerified: true, reviewStatus: 'APPROVED', holdReasons: [],
            legalStatus: tableCode === 'M1' ? 'CURRENT_VERIFIED' : 'NOT_APPLICABLE', legalAsOf: '2026-12-14',
            authorizedForDistribution: publicUse, authorizedForLocalUse: true, verifiedAt: '2026-12-14', reviewer: 'TEST reviewer' }
        });
      }
    }
  }
  sources.push({ kind: 'BLUEBOOK', sourceId: 'test-bluebook', originalFilename: 'TEST-evidence.pdf', sha256: sha('test-book'),
    pdfPages: 9, revisionLabel: 'TEST', bookTitle: 'TEST BOOK', edition: 'TEST edition',
    reviewedPages: [{ pdfPage: 5, printedPage: '2' }], ...permission });
  const evidence = [{ evidenceId: 'test-page', sourceId: 'test-bluebook', bookTitle: 'TEST BOOK', edition: 'TEST edition',
    chapter: 'TEST chapter', section: 'TEST section', printedPage: '2', pdfPage: 5, figureOrTable: null,
    claim: 'TEST claim', evidenceSummary: 'TEST evidence', locator: 'TEST locator', reviewStatus: 'VERIFIED' }];
  return { schemaVersion: 2, version: 'test-fixture', sources, evidence, questions, approvedManifest: questions.map(q => q.id) };
}

module.exports = { officialFixture };
