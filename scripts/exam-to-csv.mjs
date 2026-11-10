#!/usr/bin/env node
// Writes an exam JSON file out as the spreadsheet (CSV) layout described in docs/FORMAT.md,
// so a teacher can start from an existing paper in Excel, LibreOffice or Google Sheets.
// Usage: node scripts/exam-to-csv.mjs exams/class8-science-sample.json > exams/class8-science-sample.csv
import { readFileSync } from 'node:fs';

const path = process.argv[2];
if (!path) {
  console.error('Usage: node scripts/exam-to-csv.mjs <exam.json>');
  process.exit(1);
}
const exam = JSON.parse(readFileSync(path, 'utf8'));
const langs = exam.languages;
const header = ['row', 'id', 'marks', 'answer', 'tolerance', 'seconds', ...langs];

const cell = (v) => {
  const s = v === undefined || v === null ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const row = (kind, fields, text) =>
  [kind, fields.id, fields.marks, fields.answer, fields.tolerance, fields.seconds, ...langs.map((l) => (text ? text[l] : ''))]
    .map(cell)
    .join(',');

const lines = [header.join(',')];
lines.push(row('title', { id: exam.id }, exam.title));
if (exam.instructions) lines.push(row('instructions', {}, exam.instructions));
lines.push(row('time', { answer: exam.timeLimitMinutes }));
if (exam.announceAtMinutes) lines.push(row('announce', { answer: exam.announceAtMinutes.join(';') }));
for (const q of exam.questions) {
  const f = { id: q.id, marks: q.marks };
  if (q.type === 'spoken') f.seconds = q.maxSeconds;
  else f.answer = q.answer;
  if (q.type === 'number') f.tolerance = q.tolerance;
  lines.push(row(q.type, f, q.text));
  if (q.type === 'mcq') for (const c of q.choices) lines.push(row('choice', { id: c.id }, c.text));
  if (q.type === 'number' && q.unit) lines.push(row('unit', {}, q.unit));
}
// The byte-order mark makes Excel open the file as UTF-8, so Telugu and Hindi show correctly.
process.stdout.write('﻿' + lines.join('\r\n') + '\r\n');
