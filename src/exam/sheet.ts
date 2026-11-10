import { markExam, parseNumberAnswer } from './marking';
import { pick } from './parse';
import type { Answers, Exam, Question } from './types';

export interface SheetMeta {
  lang: string;
  rollNumber: string;
  startedAt: string; // ISO time
  submittedAt: string; // ISO time
  endedBy: 'student' | 'time';
  appVersion: string;
}

/** A recording embedded in the sheet so one file carries everything. */
export interface EmbeddedAudio {
  base64: string;
  mime: string;
}

/** The machine-readable answer sheet (saved beside the HTML one). Recordings are referenced by file name. */
export function buildSheetJson(exam: Exam, answers: Answers, meta: SheetMeta, recordingNames: Record<string, string>) {
  const result = markExam(exam, answers);
  return {
    format: 'scribe-free-exam-answers/1',
    examId: exam.id,
    examTitle: pick(exam.title, meta.lang, exam.languages),
    ...meta,
    autoAwarded: result.autoAwarded,
    autoMax: result.autoMax,
    teacherMax: result.teacherMax,
    totalMax: result.totalMax,
    answers: exam.questions.map((q) => {
      const a = answers[q.id];
      const m = result.marks[q.id];
      return {
        questionId: q.id,
        type: q.type,
        marks: q.marks,
        status: m.status,
        awarded: m.awarded,
        given:
          !a ? null
          : a.type === 'mcq' ? a.choice
          : a.type === 'truefalse' ? a.value
          : a.type === 'number' ? a.text
          : { recording: recordingNames[q.id] ?? null, seconds: a.seconds },
      };
    }),
  };
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function correctText(q: Question, lang: string, langs: string[]): string {
  switch (q.type) {
    case 'mcq': {
      const c = q.choices.find((x) => x.id === q.answer);
      return `${q.answer.toUpperCase()}. ${pick(c?.text, lang, langs)}`;
    }
    case 'truefalse':
      return q.answer ? 'True' : 'False';
    case 'number':
      return `${q.answer}${q.tolerance ? ` (± ${q.tolerance})` : ''} ${pick(q.unit, lang, langs)}`.trim();
    case 'spoken':
      return '';
  }
}

/**
 * The answer sheet a teacher opens in any web browser on a laptop: one self-contained HTML file with
 * the automatic marks, every answer, the recordings to play, and boxes for the teacher's marks.
 * Questions are shown in the student's language; nothing is loaded from the internet.
 */
export function buildSheetHtml(exam: Exam, answers: Answers, meta: SheetMeta, audio: Record<string, EmbeddedAudio>): string {
  const { lang } = meta;
  const L = exam.languages;
  const r = markExam(exam, answers);
  const title = pick(exam.title, lang, L);
  // The question also in the paper's other first language, for a teacher who does not read the student's.
  const other = L.find((l) => l.split('-')[0] !== lang.split('-')[0]);

  const rows = exam.questions
    .map((q, i) => {
      const a = answers[q.id];
      const m = r.marks[q.id];
      let given = '<em>No answer</em>';
      if (a?.type === 'mcq' && q.type === 'mcq') {
        const c = q.choices.find((x) => x.id === a.choice);
        given = `${esc(a.choice.toUpperCase())}. ${esc(pick(c?.text, lang, L))}`;
      } else if (a?.type === 'truefalse') given = a.value ? 'True' : 'False';
      else if (a?.type === 'number' && a.text.trim()) {
        const n = parseNumberAnswer(a.text);
        given = esc(a.text) + (n === null ? ' <em>(not a number)</em>' : '');
      } else if (a?.type === 'spoken') {
        const au = audio[q.id];
        given = au
          ? `<audio controls preload="none" src="data:${esc(au.mime)};base64,${au.base64}"></audio> <span class="s">${Math.round(a.seconds)} s</span>`
          : '<em>Recording missing</em>';
      }
      const choices =
        q.type === 'mcq'
          ? `<ol class="ch">${q.choices.map((c) => `<li>${esc(c.id.toUpperCase())}. ${esc(pick(c.text, lang, L))}</li>`).join('')}</ol>`
          : '';
      const markCell =
        m.status === 'teacher'
          ? `<input type="number" min="0" max="${q.marks}" step="0.5" class="tm" aria-label="Marks for question ${i + 1}, out of ${q.marks}"> / ${q.marks}`
          : `${m.awarded} / ${q.marks}`;
      const status = { correct: 'Correct', wrong: 'Wrong', unanswered: 'Not answered', teacher: 'Teacher to mark' }[m.status];
      return `<tr class="${m.status}">
  <td>${i + 1}</td>
  <td>${esc(pick(q.text, lang, L))}${other && q.text[other] ? `<div class="alt" lang="${esc(other)}">${esc(q.text[other])}</div>` : ''}${choices}${q.type !== 'spoken' ? `<div class="key">Key: ${esc(correctText(q, lang, L))}</div>` : ''}</td>
  <td>${given}</td>
  <td>${status}</td>
  <td class="m">${markCell}</td>
</tr>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}: answer sheet${meta.rollNumber ? ` (roll ${esc(meta.rollNumber)})` : ''}</title>
<style>
body{font-family:system-ui,"Noto Sans","Noto Sans Telugu","Noto Sans Devanagari",sans-serif;margin:24px;color:#111;background:#fff;line-height:1.5}
h1{font-size:1.5rem;margin:0 0 4px}
.meta{color:#444;margin-bottom:16px}
table{border-collapse:collapse;width:100%}
th,td{border:1px solid #bbb;padding:8px;vertical-align:top;text-align:left}
th{background:#f2f2f2}
tr.correct td:nth-child(4){color:#0a6b2d;font-weight:600}
tr.wrong td:nth-child(4){color:#a1160a;font-weight:600}
tr.unanswered td:nth-child(4){color:#555}
tr.teacher td:nth-child(4){color:#7a4b00;font-weight:600}
.key{color:#555;font-size:.9em;margin-top:4px}
.alt{color:#555;font-size:.9em;font-style:italic}
.ch{margin:6px 0 0;padding-left:0;list-style:none}
.m{white-space:nowrap}
.tm{width:4em;font-size:1rem}
.total{font-size:1.2rem;margin:16px 0}
.s{color:#555}
@media print{audio{display:none}}
</style>
</head>
<body>
<h1>${esc(title)}</h1>
<div class="meta">
Roll number: <strong>${esc(meta.rollNumber || 'not given')}</strong> ·
Language: ${esc(lang)} ·
Started ${esc(meta.startedAt)} · Submitted ${esc(meta.submittedAt)}${meta.endedBy === 'time' ? ' (time ran out)' : ''} ·
${r.answered} of ${exam.questions.length} answered
</div>
<p class="total">Marked by the app: <strong>${r.autoAwarded} / ${r.autoMax}</strong>.
${r.teacherMax ? `Spoken answers to mark: ${r.teacherMax} marks. Total so far: <strong id="total">${r.autoAwarded}</strong> / ${r.totalMax}.` : ''}</p>
<table>
<thead><tr><th>#</th><th>Question</th><th>Student's answer</th><th>Result</th><th>Marks</th></tr></thead>
<tbody>
${rows}
</tbody>
</table>
<p class="meta">Made by Scribe-free Exam ${esc(meta.appVersion)} on the student's phone, offline. Exam file: ${esc(exam.id)}.</p>
<script>
(function(){var auto=${r.autoAwarded};var t=document.getElementById('total');if(!t)return;
document.querySelectorAll('.tm').forEach(function(el){el.addEventListener('input',function(){var s=auto;
document.querySelectorAll('.tm').forEach(function(x){var v=parseFloat(x.value);if(!isNaN(v))s+=Math.min(v,parseFloat(x.max));});
t.textContent=String(s);});});})();
</script>
</body>
</html>
`;
}
