import { ExamFileError, parseExam, stripBom } from './parse';
import type { Exam } from './types';

/**
 * Splits CSV text into rows of cells (RFC 4180: quoted cells may hold commas, quotes as "" and new lines).
 * Accepts the UTF-8 byte-order mark that spreadsheet programs add, and \r\n or \n line ends.
 */
export function parseCsv(text: string): string[][] {
  const s = stripBom(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const FIXED = new Set(['row', 'id', 'marks', 'answer', 'tolerance', 'seconds']);

/**
 * Turns a teacher's spreadsheet (saved as CSV) into an exam. One row per line of the paper:
 *
 *   row,id,marks,answer,tolerance,seconds,en,te
 *   title,,,,,,Class 8 Science,...
 *   time,,,45
 *   mcq,q1,1,b,,,Which part of a plant ...?,...
 *   choice,a,,,,,Root,...
 *   truefalse,q2,1,true,,,Sound travels through water.,...
 *   number,q3,2,4,0,,How many ...?,...
 *   spoken,q4,3,,,120,Explain ...,...
 *
 * Every column whose header is a language code (en, te, hi, ...) holds that language's text. See docs/FORMAT.md.
 */
export function csvToExam(text: string, id = 'exam'): Exam {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new ExamFileError(['The spreadsheet needs a header row and at least one question row.']);
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name);
  if (col('row') < 0) throw new ExamFileError(['The first row must be the header, starting with the column "row".']);
  const langCols = header
    .map((h, i) => ({ h, i }))
    .filter(({ h }) => !FIXED.has(h) && /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/.test(h));
  if (langCols.length === 0) throw new ExamFileError(['Add at least one language column to the header, e.g. "en" or "te".']);

  const problems: string[] = [];
  const get = (r: string[], name: string) => {
    const i = col(name);
    return i >= 0 ? (r[i] ?? '').trim() : '';
  };
  const texts = (r: string[]) => {
    const t: Record<string, string> = {};
    for (const { h, i } of langCols) if ((r[i] ?? '').trim()) t[h] = (r[i] ?? '').trim();
    return t;
  };

  const exam: Record<string, unknown> = {
    format: 'scribe-free-exam/1',
    id,
    languages: langCols.map((c) => c.h),
    questions: [] as Record<string, unknown>[],
  };
  const questions = exam.questions as Record<string, unknown>[];

  rows.slice(1).forEach((r, k) => {
    const line = k + 2;
    const kind = get(r, 'row').toLowerCase();
    switch (kind) {
      case 'title':
        exam.title = texts(r);
        if (get(r, 'id')) exam.id = get(r, 'id');
        break;
      case 'instructions':
        exam.instructions = texts(r);
        break;
      case 'time':
        exam.timeLimitMinutes = get(r, 'answer');
        break;
      case 'announce':
        exam.announceAtMinutes = get(r, 'answer')
          .split(/[;\s]+/)
          .filter(Boolean);
        break;
      case 'mcq':
      case 'truefalse':
      case 'number':
      case 'spoken': {
        const q: Record<string, unknown> = { type: kind, text: texts(r) };
        if (get(r, 'id')) q.id = get(r, 'id');
        if (get(r, 'marks')) q.marks = get(r, 'marks');
        if (kind !== 'spoken') q.answer = get(r, 'answer');
        if (kind === 'mcq') q.choices = [];
        if (kind === 'number') {
          if (get(r, 'tolerance')) q.tolerance = get(r, 'tolerance');
        }
        if (kind === 'spoken' && get(r, 'seconds')) q.maxSeconds = get(r, 'seconds');
        questions.push(q);
        break;
      }
      case 'unit': {
        const last = questions[questions.length - 1];
        if (!last || last.type !== 'number') problems.push(`Line ${line}: a "unit" row must come right after a number question.`);
        else last.unit = texts(r);
        break;
      }
      case 'choice': {
        const last = questions[questions.length - 1];
        if (!last || last.type !== 'mcq') problems.push(`Line ${line}: a "choice" row must come after an mcq row.`);
        else (last.choices as unknown[]).push({ id: get(r, 'id'), text: texts(r) });
        break;
      }
      default:
        problems.push(
          `Line ${line}: the "row" column says "${kind}"; use title, instructions, time, announce, mcq, choice, truefalse, number, unit or spoken.`,
        );
    }
  });
  if (problems.length) throw new ExamFileError(problems);
  return parseExam(exam);
}

/** Opens either format: JSON if the text starts with "{", otherwise CSV. */
export function loadExamText(text: string, fileName = 'exam'): Exam {
  const t = stripBom(text).trimStart();
  if (t.startsWith('{')) return parseExam(t);
  const base = fileName.replace(/\.[^.]*$/, '').replace(/[^A-Za-z0-9_-]+/g, '-') || 'exam';
  return csvToExam(t, base);
}
