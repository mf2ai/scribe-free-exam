import type { Choice, Exam, LocalText, Question } from './types';

/** Thrown when an exam file cannot be used. `problems` is a list a teacher can read and fix. */
export class ExamFileError extends Error {
  constructor(public problems: string[]) {
    super(problems.join('\n'));
    this.name = 'ExamFileError';
  }
}

const LANG_RE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;

type Raw = Record<string, unknown>;

function isObj(v: unknown): v is Raw {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Reads an exam from JSON text (or an already-parsed object) and checks it.
 * Every problem found is reported at once, so a teacher can fix the file in one go.
 */
export function parseExam(input: string | unknown): Exam {
  let raw: unknown = input;
  if (typeof input === 'string') {
    try {
      raw = JSON.parse(stripBom(input));
    } catch (e) {
      throw new ExamFileError([`The file is not valid JSON: ${(e as Error).message}`]);
    }
  }
  const problems: string[] = [];
  if (!isObj(raw)) throw new ExamFileError(['The file must hold one exam object { ... }.']);

  if (raw.format !== undefined && raw.format !== 'scribe-free-exam/1') {
    problems.push(`Unknown format "${String(raw.format)}"; this app reads "scribe-free-exam/1".`);
  }

  const languages = Array.isArray(raw.languages) ? raw.languages.filter((l): l is string => typeof l === 'string') : [];
  if (languages.length === 0) problems.push('"languages" must list at least one language, e.g. ["en", "te"].');
  for (const l of languages) if (!LANG_RE.test(l)) problems.push(`"${l}" is not a language code (use e.g. en, te, hi).`);
  const first = languages[0] ?? 'en';

  const text = (v: unknown, where: string, required = true): LocalText | undefined => {
    if (v === undefined || v === null || v === '') {
      if (required) problems.push(`${where}: text is missing.`);
      return undefined;
    }
    if (typeof v === 'string') return { [first]: v };
    if (isObj(v)) {
      const out: LocalText = {};
      for (const [k, s] of Object.entries(v)) {
        if (typeof s !== 'string') problems.push(`${where}: the "${k}" text must be words in quotes.`);
        else if (s.trim() !== '') out[k] = s;
      }
      if (Object.keys(out).length === 0) {
        if (required) problems.push(`${where}: text is missing.`);
        return undefined;
      }
      const missing = languages.filter((l) => !(l in out));
      if (missing.length) problems.push(`${where}: no ${missing.join(', ')} text.`);
      return out;
    }
    problems.push(`${where}: text must be words, or one entry per language.`);
    return undefined;
  };

  const num = (v: unknown, where: string, dflt?: number): number => {
    if (v === undefined || v === null || v === '') {
      if (dflt !== undefined) return dflt;
      problems.push(`${where} is missing.`);
      return 0;
    }
    const n = typeof v === 'number' ? v : Number(String(v).trim());
    if (!Number.isFinite(n)) {
      problems.push(`${where} must be a number (found "${String(v)}").`);
      return dflt ?? 0;
    }
    return n;
  };

  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : 'exam';
  const title = text(raw.title, 'Title') ?? { [first]: 'Exam' };
  const instructions = text(raw.instructions, 'Instructions', false);
  const timeLimitMinutes = num(raw.timeLimitMinutes, '"timeLimitMinutes"');
  if (timeLimitMinutes <= 0) problems.push('"timeLimitMinutes" must be more than 0.');

  let announceAtMinutes: number[] = [];
  if (raw.announceAtMinutes === undefined) {
    announceAtMinutes = [30, 15, 10, 5, 1].filter((m) => m < timeLimitMinutes);
  } else if (Array.isArray(raw.announceAtMinutes)) {
    announceAtMinutes = raw.announceAtMinutes.map((m, i) => num(m, `"announceAtMinutes" item ${i + 1}`));
  } else {
    problems.push('"announceAtMinutes" must be a list of minutes, e.g. [15, 5, 1].');
  }
  announceAtMinutes = [...new Set(announceAtMinutes.filter((m) => m > 0))].sort((a, b) => b - a);

  const questions: Question[] = [];
  if (!Array.isArray(raw.questions) || raw.questions.length === 0) {
    problems.push('"questions" must list at least one question.');
  } else {
    const seen = new Set<string>();
    raw.questions.forEach((q, i) => {
      const where = `Question ${i + 1}`;
      if (!isObj(q)) {
        problems.push(`${where} must be an object { ... }.`);
        return;
      }
      const qid = q.id === undefined || q.id === '' ? `q${i + 1}` : String(q.id);
      if (seen.has(qid)) problems.push(`${where}: the id "${qid}" is used twice.`);
      seen.add(qid);
      const marks = num(q.marks, `${where}: "marks"`, 1);
      if (marks < 0) problems.push(`${where}: marks cannot be negative.`);
      const qtext = text(q.text, where) ?? {};
      const base = { id: qid, marks, text: qtext };

      switch (q.type) {
        case 'mcq': {
          const choices: Choice[] = [];
          if (!Array.isArray(q.choices) || q.choices.length < 2) {
            problems.push(`${where}: a multiple-choice question needs at least 2 choices.`);
          } else {
            q.choices.forEach((c, j) => {
              const cw = `${where}, choice ${j + 1}`;
              if (!isObj(c)) {
                problems.push(`${cw} must be an object { "id": ..., "text": ... }.`);
                return;
              }
              const cid = c.id === undefined || c.id === '' ? String.fromCharCode(97 + j) : String(c.id).trim().toLowerCase();
              if (choices.some((x) => x.id === cid)) problems.push(`${cw}: the id "${cid}" is used twice.`);
              choices.push({ id: cid, text: text(c.text, cw) ?? {} });
            });
            if (choices.length > 6) problems.push(`${where}: at most 6 choices (found ${choices.length}).`);
          }
          const answer = String(q.answer ?? '').trim().toLowerCase();
          if (!answer) problems.push(`${where}: "answer" (the id of the right choice) is missing.`);
          else if (choices.length && !choices.some((c) => c.id === answer)) {
            problems.push(`${where}: the answer "${answer}" is not one of the choices (${choices.map((c) => c.id).join(', ')}).`);
          }
          questions.push({ ...base, type: 'mcq', choices, answer });
          break;
        }
        case 'truefalse': {
          const a = typeof q.answer === 'string' ? q.answer.trim().toLowerCase() : q.answer;
          let answer = false;
          if (a === true || a === 'true' || a === 't' || a === 'yes') answer = true;
          else if (a === false || a === 'false' || a === 'f' || a === 'no') answer = false;
          else problems.push(`${where}: "answer" must be true or false.`);
          questions.push({ ...base, type: 'truefalse', answer });
          break;
        }
        case 'number': {
          const answer = num(q.answer, `${where}: "answer"`);
          const tolerance = num(q.tolerance, `${where}: "tolerance"`, 0);
          if (tolerance < 0) problems.push(`${where}: tolerance cannot be negative.`);
          const unit = text(q.unit, `${where}, unit`, false);
          questions.push({ ...base, type: 'number', answer, tolerance, ...(unit ? { unit } : {}) });
          break;
        }
        case 'spoken': {
          const maxSeconds = num(q.maxSeconds, `${where}: "maxSeconds"`, 180);
          if (maxSeconds < 5 || maxSeconds > 1800) problems.push(`${where}: "maxSeconds" must be between 5 and 1800.`);
          questions.push({ ...base, type: 'spoken', maxSeconds });
          break;
        }
        default:
          problems.push(`${where}: "type" must be mcq, truefalse, number or spoken (found "${String(q.type)}").`);
      }
    });
  }

  if (problems.length) throw new ExamFileError(problems);
  return {
    format: 'scribe-free-exam/1',
    id,
    title,
    ...(instructions ? { instructions } : {}),
    languages,
    timeLimitMinutes,
    announceAtMinutes,
    questions,
  };
}

export function stripBom(s: string): string {
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}

/** The text in `lang`, else the exam's first language that has one. */
export function pick(t: LocalText | undefined, lang: string, fallbacks: string[] = []): string {
  if (!t) return '';
  if (t[lang]) return t[lang];
  for (const l of fallbacks) if (t[l]) return t[l];
  const first = Object.values(t)[0];
  return first ?? '';
}

export function totalMarks(exam: Exam): number {
  return exam.questions.reduce((s, q) => s + q.marks, 0);
}
