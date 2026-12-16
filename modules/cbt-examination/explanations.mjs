const statuses = new Set(['VERIFIED', 'PARTIAL', 'SOURCE_CONFLICT']);
const text = value => typeof value === 'string' && value.trim() !== '';
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const pageNumber = value => Number.isInteger(value) && value > 0;

function uniqueIndex(rows, id) {
  if (!Array.isArray(rows)) throw new Error('解説台帳の形式が無効です。');
  const map = new Map();
  for (const row of rows) {
    if (!text(row?.[id]) || map.has(row[id])) throw new Error('解説台帳のIDに欠落または重複があります。');
    map.set(row[id], row);
  }
  return map;
}

export function prepareExplanations(bundle) {
  if (bundle?.schemaVersion !== 1 || !pageNumber(bundle.revision)) throw new Error('解説台帳の版が無効です。');
  const books = uniqueIndex(bundle.books, 'bookId');
  for (const book of books.values()) {
    if (![book.title, book.publisher, book.filename].every(text) || !digest(book.sha256) || !pageNumber(book.pdfPages) ||
        !(book.edition === null || text(book.edition))) throw new Error('青本の出典台帳が無効です。');
  }
  return { revision: bundle.revision, books, records: uniqueIndex(bundle.records, 'questionId') };
}

export function withExplanation(question, overlay) {
  const record = overlay?.records.get(question.id);
  const key = question.officialKey;
  if (question.explanation || !record || !key?.verified || !statuses.has(record.status) || !text(record.summary) ||
      record.questionHash !== question.originalTextHash || record.sourceSha256 !== question.questionSourceSha256 ||
      record.answerRevision !== key.sourceRevision || !Array.isArray(record.acceptedChoiceIds) ||
      record.acceptedChoiceIds.length !== key.acceptedChoiceIds.length ||
      key.acceptedChoiceIds.some(id => !record.acceptedChoiceIds.includes(id))) return question;

  const choiceIds = new Set(question.choices.map(choice => choice.id));
  const choices = Object.entries(record.choiceNotes ?? {});
  const statements = Object.entries(record.statementNotes ?? {});
  if (!choices.every(([id, note]) => choiceIds.has(id) && text(note)) ||
      !statements.every(([id, note]) => /^[A-Z]$/.test(id) && text(note)) ||
      (record.status === 'VERIFIED' && choices.length !== choiceIds.size && statements.length === 0) ||
      !Array.isArray(record.references) || !record.references.length) return question;

  const references = [];
  for (const ref of record.references) {
    const book = overlay.books.get(ref?.bookId);
    if (!book || !text(ref.section) || !pageNumber(ref.pdfPage) || ref.pdfPage > book.pdfPages ||
        !(ref.printedPage === null || pageNumber(ref.printedPage) || text(ref.printedPage))) return question;
    references.push({ ...ref, bookTitle: book.title, publisher: book.publisher, edition: book.edition });
  }
  return { ...question, references, explanation: {
    status: record.status, summary: record.summary, calculation: record.calculation, sourceRevision: overlay.revision,
    choices: choices.map(([choiceId, reasoning]) => ({ choiceId, reasoning })),
    statementExplanations: statements.map(([originalStatementLabel, reasoning]) => ({ originalStatementLabel, reasoning }))
  } };
}

export async function verifyBlueBook(file, books) {
  const bytes = await file.arrayBuffer();
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== '%PDF-') throw new Error('青本のPDFを指定してください。');
  const checksum = await crypto.subtle.digest('SHA-256', bytes);
  const hash = Array.from(new Uint8Array(checksum), byte => byte.toString(16).padStart(2, '0')).join('');
  const book = [...books.values()].find(item => item.sha256 === hash);
  if (!book) throw new Error('指定したPDFは出典台帳の版と一致しません。');
  return book;
}
