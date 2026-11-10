// What the app says about a question or an answer, in the exam language.
import { pick } from './exam/parse';
import type { Answer, Exam, Question } from './exam/types';
import { strings } from './i18n';

export function choiceLabel(lang: string, index: number): string {
  return strings(lang).letters[index] ?? String(index + 1);
}

/** Speaks a number-pad entry: "-4.5" -> "minus 4.5"; a trailing point is said. */
export function numberSpeech(text: string, lang: string): string {
  const t = strings(lang);
  if (!text) return t.empty;
  let s = text.replace('-', `${t.minus} `);
  if (s.endsWith('.')) s = `${s.slice(0, -1)} ${t.point}`;
  if (s.startsWith('.')) s = `${t.point} ${s.slice(1)}`;
  return s;
}

/** The student's answer, as words: "B, Carbon dioxide" or "True" or "4.5 pascals". */
export function answerWords(q: Question, a: Answer | undefined, exam: Exam, lang: string): string | null {
  const t = strings(lang);
  if (!a) return null;
  if (q.type === 'mcq' && a.type === 'mcq') {
    const i = q.choices.findIndex((c) => c.id === a.choice);
    return i < 0 ? null : `${choiceLabel(lang, i)}, ${pick(q.choices[i].text, lang, exam.languages)}`;
  }
  if (a.type === 'truefalse') return a.value ? t.true : t.false;
  if (q.type === 'number' && a.type === 'number') {
    if (!a.text.trim()) return null;
    return `${numberSpeech(a.text, lang)} ${pick(q.unit, lang, exam.languages)}`.trim();
  }
  if (a.type === 'spoken') return t.recordedAnswer(Math.round(a.seconds));
  return null;
}

export function answerSentence(q: Question, a: Answer | undefined, exam: Exam, lang: string): string {
  const t = strings(lang);
  const w = answerWords(q, a, exam, lang);
  return w ? t.yourAnswer(w) : t.noAnswerYet;
}

/** Everything read out when a question opens: number, marks, the question, its choices, and the current answer. */
export function questionSpeech(exam: Exam, index: number, a: Answer | undefined, lang: string): string {
  const t = strings(lang);
  const q = exam.questions[index];
  const parts = [t.questionOf(index + 1, exam.questions.length, q.marks), pick(q.text, lang, exam.languages)];
  if (q.type === 'mcq') {
    parts.push(t.choices);
    q.choices.forEach((c, i) => parts.push(`${choiceLabel(lang, i)}. ${pick(c.text, lang, exam.languages)}.`));
  } else if (q.type === 'truefalse') parts.push(t.trueOrFalse);
  else if (q.type === 'number') {
    parts.push(t.numberHint);
    if (q.unit) parts.push(t.answerIn(pick(q.unit, lang, exam.languages)));
  }
  else if (q.type === 'spoken') parts.push(t.spokenHint(Math.max(1, Math.round(q.maxSeconds / 60))));
  parts.push(answerSentence(q, a, exam, lang));
  return parts.join(' ');
}

export function timeLeftText(ms: number, lang: string): string {
  const t = strings(lang);
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s < 60) return t.secondsLeft(s);
  // Round down: telling a student they have more time than they do is the worse mistake.
  return t.minutesLeft(Math.floor(s / 60));
}
