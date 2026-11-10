import type { Answer, Answers, Exam, Question } from './types';

export type Mark =
  | { status: 'correct'; awarded: number; max: number }
  | { status: 'wrong'; awarded: 0; max: number }
  | { status: 'unanswered'; awarded: 0; max: number }
  /** A spoken answer: the teacher listens and marks it. */
  | { status: 'teacher'; awarded: null; max: number };

/** Reads what the student typed on the number pad. Accepts "-", "." and "," as the decimal point. */
export function parseNumberAnswer(text: string): number | null {
  const t = text.trim().replace(',', '.').replace('−', '-');
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** True when the student gave something for this question. */
export function isAnswered(a: Answer | undefined): a is Answer {
  if (!a) return false;
  if (a.type === 'number') return a.text.trim() !== '';
  return true;
}

export function markQuestion(q: Question, a: Answer | undefined): Mark {
  const max = q.marks;
  if (q.type === 'spoken') {
    return isAnswered(a) ? { status: 'teacher', awarded: null, max } : { status: 'unanswered', awarded: 0, max };
  }
  if (!isAnswered(a)) return { status: 'unanswered', awarded: 0, max };
  let right = false;
  if (q.type === 'mcq' && a.type === 'mcq') right = a.choice === q.answer;
  else if (q.type === 'truefalse' && a.type === 'truefalse') right = a.value === q.answer;
  else if (q.type === 'number' && a.type === 'number') {
    const n = parseNumberAnswer(a.text);
    // A small epsilon so 0.1 + 0.2 style floating error never costs a mark.
    right = n !== null && Math.abs(n - q.answer) <= q.tolerance + 1e-9;
  }
  return right ? { status: 'correct', awarded: max, max } : { status: 'wrong', awarded: 0, max };
}

export interface ExamResult {
  marks: Record<string, Mark>;
  /** Marks awarded automatically (multiple choice, true/false, numbers). */
  autoAwarded: number;
  /** Most marks possible on the automatically marked questions. */
  autoMax: number;
  /** Marks still to be given by the teacher (spoken answers). */
  teacherMax: number;
  totalMax: number;
  answered: number;
  unanswered: string[];
}

export function markExam(exam: Exam, answers: Answers): ExamResult {
  const marks: Record<string, Mark> = {};
  let autoAwarded = 0;
  let autoMax = 0;
  let teacherMax = 0;
  let answered = 0;
  const unanswered: string[] = [];
  for (const q of exam.questions) {
    const m = markQuestion(q, answers[q.id]);
    marks[q.id] = m;
    if (q.type === 'spoken') teacherMax += q.marks;
    else {
      autoMax += q.marks;
      autoAwarded += m.awarded ?? 0;
    }
    if (m.status === 'unanswered') unanswered.push(q.id);
    else answered++;
  }
  return { marks, autoAwarded, autoMax, teacherMax, totalMax: autoMax + teacherMax, answered, unanswered };
}
