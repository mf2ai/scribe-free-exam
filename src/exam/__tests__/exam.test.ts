import { describe, expect, it } from '@jest/globals';

declare const __dirname: string;
import { spellUnits, words } from '../akshara';
import { csvToExam, loadExamText, parseCsv } from '../csv';
import { isAnswered, markExam, markQuestion, parseNumberAnswer } from '../marking';
import { ExamFileError, parseExam, pick, totalMarks } from '../parse';
import { buildSheetHtml, buildSheetJson } from '../sheet';
import type { Answers } from '../types';

// The sample paper shipped with the app must always load.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const sample = require('../../../exams/class8-science-sample.json');

const minimal = {
  format: 'scribe-free-exam/1',
  id: 't',
  title: { en: 'Test', te: 'పరీక్ష' },
  languages: ['en', 'te'],
  timeLimitMinutes: 20,
  questions: [
    {
      id: 'q1',
      type: 'mcq',
      marks: 1,
      text: { en: 'Pick B', te: 'బి ఎంచుకోండి' },
      choices: [
        { id: 'a', text: { en: 'A', te: 'ఎ' } },
        { id: 'b', text: { en: 'B', te: 'బి' } },
      ],
      answer: 'b',
    },
    { id: 'q2', type: 'truefalse', marks: 1, text: { en: 'True?', te: 'నిజమా?' }, answer: true },
    { id: 'q3', type: 'number', marks: 2, text: { en: 'Half of 9?', te: '9 లో సగం?' }, answer: 4.5, tolerance: 0 },
    { id: 'q4', type: 'spoken', marks: 3, text: { en: 'Explain.', te: 'వివరించండి.' } },
  ],
};

describe('parseExam', () => {
  it('loads the shipped sample paper (15 questions, English and Telugu)', () => {
    const exam = parseExam(sample);
    expect(exam.questions).toHaveLength(15);
    expect(exam.languages).toEqual(['en', 'te']);
    for (const q of exam.questions) {
      expect(q.text.en).toBeTruthy();
      expect(q.text.te).toBeTruthy();
    }
  });

  it('fills defaults: announce points under the time limit, spoken maxSeconds', () => {
    const exam = parseExam(JSON.stringify(minimal));
    expect(exam.announceAtMinutes).toEqual([15, 10, 5, 1]);
    const q4 = exam.questions[3];
    expect(q4.type === 'spoken' && q4.maxSeconds).toBe(180);
    expect(totalMarks(exam)).toBe(7);
  });

  it('reports every problem at once, in words a teacher can act on', () => {
    const bad = {
      languages: ['en'],
      timeLimitMinutes: 'soon',
      questions: [
        { type: 'mcq', text: 'Q', choices: [{ text: 'x' }, { text: 'y' }], answer: 'c' },
        { type: 'essay', text: 'Q' },
        { type: 'truefalse', text: 'Q', answer: 'maybe' },
      ],
    };
    try {
      parseExam(bad);
      throw new Error('should have failed');
    } catch (e) {
      expect(e).toBeInstanceOf(ExamFileError);
      const p = (e as ExamFileError).problems.join('\n');
      expect(p).toMatch(/Title: text is missing/);
      expect(p).toMatch(/timeLimitMinutes" must be a number/);
      expect(p).toMatch(/answer "c" is not one of the choices \(a, b\)/);
      expect(p).toMatch(/Question 2: "type" must be/);
      expect(p).toMatch(/Question 3: "answer" must be true or false/);
    }
  });

  it('flags a language listed but missing from a question', () => {
    const m = JSON.parse(JSON.stringify(minimal));
    delete m.questions[1].text.te;
    expect(() => parseExam(m)).toThrow(/Question 2: no te text/);
  });

  it('rejects text that is not JSON', () => {
    expect(() => parseExam('{ not json')).toThrow(ExamFileError);
  });

  it('pick falls back to another language', () => {
    expect(pick({ en: 'Hello' }, 'te', ['en'])).toBe('Hello');
    expect(pick({ en: 'Hello', te: 'నమస్తే' }, 'te')).toBe('నమస్తే');
  });
});

describe('CSV', () => {
  const csv =
    '﻿row,id,marks,answer,tolerance,seconds,en,te\r\n' +
    'title,sci8,,,,,"Science, Class 8",సైన్స్\r\n' +
    'time,,,30,,,,\r\n' +
    'announce,,,10;5;1,,,,\r\n' +
    'mcq,q1,1,B,,,"Which is a ""gas""?",ఏది వాయువు?\r\n' +
    'choice,a,,,,,Ice,మంచు\r\n' +
    'choice,b,,,,,Steam,ఆవిరి\r\n' +
    'truefalse,q2,1,FALSE,,,The Sun is a planet.,సూర్యుడు ఒక గ్రహం.\r\n' +
    'number,q3,2,100,0.5,,Water boils at how many degrees?,నీరు ఎన్ని డిగ్రీల వద్ద మరుగుతుంది?\r\n' +
    'unit,,,,,,degrees Celsius,డిగ్రీల సెల్సియస్\r\n' +
    'spoken,q4,3,,,90,Explain evaporation.,బాష్పీభవనాన్ని వివరించండి.\r\n';

  it('splits quoted cells with commas and doubled quotes', () => {
    const rows = parseCsv(csv);
    expect(rows[1][6]).toBe('Science, Class 8');
    expect(rows[4][6]).toBe('Which is a "gas"?');
  });

  it('turns a teacher spreadsheet into the same exam structure', () => {
    const exam = csvToExam(csv);
    expect(exam.id).toBe('sci8');
    expect(exam.timeLimitMinutes).toBe(30);
    expect(exam.announceAtMinutes).toEqual([10, 5, 1]);
    expect(exam.questions.map((q) => q.type)).toEqual(['mcq', 'truefalse', 'number', 'spoken']);
    const [q1, q2, q3, q4] = exam.questions;
    expect(q1.type === 'mcq' && q1.answer).toBe('b');
    expect(q1.type === 'mcq' && q1.choices[1].text.te).toBe('ఆవిరి');
    expect(q2.type === 'truefalse' && q2.answer).toBe(false);
    expect(q3.type === 'number' && [q3.answer, q3.tolerance, q3.unit?.en]).toEqual([100, 0.5, 'degrees Celsius']);
    expect(q4.type === 'spoken' && q4.maxSeconds).toBe(90);
  });

  it('names the line of a stray choice row', () => {
    const bad = 'row,id,en\ntitle,,T\ntime,,\nchoice,a,Orphan\n';
    expect(() => csvToExam(bad)).toThrow(/Line 4: a "choice" row must come after an mcq row/);
  });

  it('the CSV copy of the sample paper loads to exactly the same exam as the JSON', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { readFileSync } = require('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { join } = require('path');
    const text = readFileSync(join(__dirname, '../../../exams/class8-science-sample.csv'), 'utf8');
    expect(csvToExam(text)).toEqual(parseExam(sample));
  });

  it('loadExamText picks JSON or CSV by content', () => {
    expect(loadExamText(JSON.stringify(minimal)).id).toBe('t');
    expect(loadExamText(csv, 'my paper.csv').id).toBe('sci8');
  });
});

describe('marking', () => {
  const exam = parseExam(minimal);
  const [q1, q2, q3, q4] = exam.questions;

  it('reads the number pad text', () => {
    expect(parseNumberAnswer('4.5')).toBe(4.5);
    expect(parseNumberAnswer('4,5')).toBe(4.5);
    expect(parseNumberAnswer('-3')).toBe(-3);
    expect(parseNumberAnswer('.5')).toBe(0.5);
    expect(parseNumberAnswer('4.')).toBe(4);
    expect(parseNumberAnswer('')).toBeNull();
    expect(parseNumberAnswer('4..5')).toBeNull();
    expect(parseNumberAnswer('-')).toBeNull();
  });

  it('marks each kind of question', () => {
    expect(markQuestion(q1, { type: 'mcq', choice: 'b' }).status).toBe('correct');
    expect(markQuestion(q1, { type: 'mcq', choice: 'a' }).status).toBe('wrong');
    expect(markQuestion(q2, { type: 'truefalse', value: true }).awarded).toBe(1);
    expect(markQuestion(q3, { type: 'number', text: '4.5' }).awarded).toBe(2);
    expect(markQuestion(q3, { type: 'number', text: '4.50' }).awarded).toBe(2);
    expect(markQuestion(q3, { type: 'number', text: '4' }).status).toBe('wrong');
    expect(markQuestion(q3, { type: 'number', text: '' }).status).toBe('unanswered');
    expect(markQuestion(q4, { type: 'spoken', recordingUri: 'x', seconds: 3 }).status).toBe('teacher');
    expect(markQuestion(q4, undefined).status).toBe('unanswered');
  });

  it('applies the number tolerance', () => {
    const q = { ...q3, tolerance: 0.5 } as typeof q3;
    expect(markQuestion(q, { type: 'number', text: '5' }).status).toBe('correct');
    expect(markQuestion(q, { type: 'number', text: '5.01' }).status).toBe('wrong');
  });

  it('totals the paper and leaves spoken marks to the teacher', () => {
    const answers: Answers = {
      q1: { type: 'mcq', choice: 'b' },
      q2: { type: 'truefalse', value: false },
      q3: { type: 'number', text: '4.5' },
      q4: { type: 'spoken', recordingUri: 'file:///q4.m4a', seconds: 12 },
    };
    const r = markExam(exam, answers);
    expect([r.autoAwarded, r.autoMax, r.teacherMax, r.totalMax, r.answered]).toEqual([3, 4, 3, 7, 4]);
    expect(isAnswered({ type: 'number', text: ' ' })).toBe(false);
    expect(markExam(exam, {}).unanswered).toEqual(['q1', 'q2', 'q3', 'q4']);
  });
});

describe('answer sheet', () => {
  const exam = parseExam(minimal);
  const answers: Answers = {
    q1: { type: 'mcq', choice: 'a' },
    q4: { type: 'spoken', recordingUri: 'file:///q4.m4a', seconds: 12 },
  };
  const meta = {
    lang: 'te',
    rollNumber: '<12>',
    startedAt: '2026-11-10T10:00:00Z',
    submittedAt: '2026-11-10T10:20:00Z',
    endedBy: 'time' as const,
    appVersion: '0.1.0',
  };

  it('writes a self-contained page in the student language, with recordings and escaped text', () => {
    const html = buildSheetHtml(exam, answers, meta, { q4: { base64: 'AAAA', mime: 'audio/mp4' } });
    expect(html).toContain('బి ఎంచుకోండి');
    expect(html).toContain('<div class="alt" lang="en">Pick B</div>');
    expect(html).toContain('data:audio/mp4;base64,AAAA');
    expect(html).toContain('&lt;12&gt;');
    expect(html).not.toContain('<12>');
    expect(html).toContain('time ran out');
    expect(html).not.toMatch(/https?:\/\//);
  });

  it('writes the machine-readable sheet', () => {
    const j = buildSheetJson(exam, answers, meta, { q4: 'q4.m4a' });
    expect(j.autoAwarded).toBe(0);
    expect(j.answers[0]).toMatchObject({ questionId: 'q1', status: 'wrong', given: 'a' });
    expect(j.answers[3].given).toEqual({ recording: 'q4.m4a', seconds: 12 });
  });
});

describe('spelling', () => {
  it('spells English letter by letter', () => {
    expect(spellUnits('cell')).toEqual(['c', 'e', 'l', 'l']);
  });
  it('keeps Telugu aksharas whole (vowel signs and conjuncts)', () => {
    // కిరణజన్యసంయోగక్రియ: ki ra Na ja nya sam yO ga kri ya
    expect(spellUnits('కిరణజన్యసంయోగక్రియ')).toEqual(['కి', 'ర', 'ణ', 'జ', 'న్య', 'సం', 'యో', 'గ', 'క్రి', 'య']);
  });
  it('keeps Hindi aksharas whole', () => {
    expect(spellUnits('प्रकाश')).toEqual(['प्र', 'का', 'श']);
  });
  it('splits a sentence into words without punctuation', () => {
    expect(words('Which gas do plants give out?')).toEqual(['Which', 'gas', 'do', 'plants', 'give', 'out']);
    expect(words('మొక్కలు ఏ వాయువును విడుదల చేస్తాయి?')).toEqual(['మొక్కలు', 'ఏ', 'వాయువును', 'విడుదల', 'చేస్తాయి']);
  });
});
