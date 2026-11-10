// The exam file format, version 1. Documented in docs/FORMAT.md.
// A teacher writes it as a spreadsheet (CSV) or as JSON; both load into these types.

/** A language code such as "en", "te" or "hi" (BCP-47; the first part picks the voice). */
export type Lang = string;

/** Text in one or more languages: { "en": "...", "te": "..." }. A plain string means the exam's first language. */
export type LocalText = Record<Lang, string>;

export type QuestionType = 'mcq' | 'truefalse' | 'number' | 'spoken';

export interface Choice {
  /** Short id the answer key uses, e.g. "a". */
  id: string;
  text: LocalText;
}

interface QuestionBase {
  id: string;
  type: QuestionType;
  marks: number;
  text: LocalText;
}

export interface McqQuestion extends QuestionBase {
  type: 'mcq';
  choices: Choice[];
  /** The id of the correct choice. */
  answer: string;
}

export interface TrueFalseQuestion extends QuestionBase {
  type: 'truefalse';
  answer: boolean;
}

export interface NumberQuestion extends QuestionBase {
  type: 'number';
  answer: number;
  /** Accept answers within this distance of `answer`. Default 0. */
  tolerance: number;
  /** Optional unit read after the question, e.g. { en: "centimetres" }. */
  unit?: LocalText;
}

export interface SpokenQuestion extends QuestionBase {
  type: 'spoken';
  /** Longest recording allowed, in seconds. Default 180. */
  maxSeconds: number;
}

export type Question = McqQuestion | TrueFalseQuestion | NumberQuestion | SpokenQuestion;

export interface Exam {
  format: 'scribe-free-exam/1';
  id: string;
  title: LocalText;
  instructions?: LocalText;
  /** Languages the paper is written in, in order of preference. */
  languages: Lang[];
  timeLimitMinutes: number;
  /** Minutes remaining at which the time is spoken without asking, e.g. [30, 15, 5, 1]. */
  announceAtMinutes: number[];
  questions: Question[];
}

/** What the student has given for one question. */
export type Answer =
  | { type: 'mcq'; choice: string }
  | { type: 'truefalse'; value: boolean }
  | { type: 'number'; text: string }
  | { type: 'spoken'; recordingUri: string; seconds: number };

export type Answers = Record<string, Answer | undefined>;
